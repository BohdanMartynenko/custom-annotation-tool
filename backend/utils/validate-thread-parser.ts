import { Client } from 'langsmith';
import type { Run } from 'langsmith/schemas';
import { LangSmithClientService } from '../services/langsmith.service.js';
import { buildThreadFilter } from '../config/langsmith-filters.js';
import { parseMessagesFromInputs, extractAIResponse } from './message-parser.js';
import { logger } from '../infrastructure/logger/logger.service.js';

interface ValidationResult {
  threadId: string;
  totalRuns: number;
  successful: number;
  failed: number;
  issues: ValidationIssue[];
  runDetails: RunValidation[];
}

interface ValidationIssue {
  severity: 'error' | 'warning' | 'info';
  runId: string;
  message: string;
  details?: unknown;
}

interface RunValidation {
  runId: string;
  runName: string;
  startTime: string;
  duration?: number;
  status: string;
  inputsPresent: boolean;
  outputsPresent: boolean;
  parsedMessages: {
    count: number;
    messages: Array<{ role: string; content: string; turnNumber: number }>;
  };
  aiResponse: {
    present: boolean;
    content: string | null;
    contentLength: number;
    type: string;
  };
  issues: string[];
}

export class ThreadParserValidator {
  private readonly client: Client;
  private readonly projectName: string;

  constructor(projectName?: string) {
    this.client = LangSmithClientService.getClient();
    this.projectName = projectName || process.env['LANGSMITH_PROJECT_NAME'] || 'default';
  }

  /**
   * Validates thread parsing and returns detailed analysis
   */
  async validateThread(threadId: string): Promise<ValidationResult> {
    logger.info(`Starting validation for thread: ${threadId}`);

    const result: ValidationResult = {
      threadId,
      totalRuns: 0,
      successful: 0,
      failed: 0,
      issues: [],
      runDetails: [],
    };

    try {
      // Fetch all runs for the thread
      const runs: Run[] = [];
      for await (const run of this.client.listRuns({
        projectName: this.projectName,
        filter: buildThreadFilter(threadId),
      })) {
        runs.push(run);
      }

      result.totalRuns = runs.length;

      if (runs.length === 0) {
        result.issues.push({
          severity: 'error',
          runId: 'N/A',
          message: `No runs found for thread ID: ${threadId}`,
        });
        return result;
      }

      logger.info(`Found ${runs.length} runs for thread ${threadId}`);

      // Sort runs by start_time (oldest first)
      runs.sort((a, b) => {
        const timeA = a.start_time ? new Date(a.start_time).getTime() : 0;
        const timeB = b.start_time ? new Date(b.start_time).getTime() : 0;
        return timeA - timeB;
      });

      // Validate each run
      for (const run of runs) {
        const validation = await this.validateRun(run);
        result.runDetails.push(validation);

        if (validation.issues.length === 0) {
          result.successful++;
        } else {
          result.failed++;
          validation.issues.forEach((issue) => {
            result.issues.push({
              severity: 'error',
              runId: run.id,
              message: issue,
            });
          });
        }
      }

      // Cross-run validation
      this.validateCrossRunConsistency(result);

      logger.info(
        `Validation complete: ${result.successful} successful, ${result.failed} failed, ${result.issues.length} total issues`,
      );
    } catch (error) {
      result.issues.push({
        severity: 'error',
        runId: 'N/A',
        message: `Validation error: ${error instanceof Error ? error.message : String(error)}`,
        details: error,
      });
    }

    return result;
  }

  /**
   * Validates a single run
   */
  private async validateRun(run: Run): Promise<RunValidation> {
    const validation: RunValidation = {
      runId: run.id,
      runName: run.name || 'unnamed',
      startTime: run.start_time ? String(run.start_time) : '',
      duration: run.end_time && run.start_time
        ? new Date(run.end_time).getTime() - new Date(run.start_time).getTime()
        : undefined,
      status: run.status || 'unknown',
      inputsPresent: !!run.inputs,
      outputsPresent: !!run.outputs,
      parsedMessages: {
        count: 0,
        messages: [],
      },
      aiResponse: {
        present: false,
        content: null,
        contentLength: 0,
        type: 'unknown',
      },
      issues: [],
    };

    // Validate inputs
    if (!run.inputs) {
      validation.issues.push('No inputs found');
    } else {
      this.validateInputs(run.inputs, validation);
    }

    // Validate outputs
    if (!run.outputs) {
      validation.issues.push('No outputs found');
    } else {
      this.validateOutputs(run.outputs, validation);
    }

    // Validate run status
    if (run.status === 'error') {
      validation.issues.push(`Run status is error: ${run.error || 'no error message'}`);
    }

    return validation;
  }

  private validateInputs(inputs: Record<string, unknown>, validation: RunValidation): void {
    try {
      const messages = parseMessagesFromInputs(inputs);
      const validMessages = messages.filter(msg => msg.turnNumber !== undefined) as Array<{ role: string; content: string; turnNumber: number }>;

      validation.parsedMessages.count = messages.length;
      validation.parsedMessages.messages = validMessages;

      if (messages.length === 0) {
        validation.issues.push('Parser returned 0 messages from inputs');
      }

      // Validate message structure
      messages.forEach((msg, idx) => {
        if (!msg.role) {
          validation.issues.push(`Message ${idx} missing role`);
        }
        if (msg.content === null || msg.content === undefined) {
          validation.issues.push(`Message ${idx} has null/undefined content`);
        }
        if (msg.turnNumber === undefined) {
          validation.issues.push(`Message ${idx} missing turnNumber`);
        }
      });
    } catch (error) {
      validation.issues.push(
        `Error parsing messages: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private validateOutputs(outputs: Record<string, unknown>, validation: RunValidation): void {
    try {
      const aiResponse = extractAIResponse(outputs);
      validation.aiResponse.present = aiResponse !== null;
      validation.aiResponse.content = aiResponse;
      validation.aiResponse.contentLength = aiResponse ? aiResponse.length : 0;

      if (aiResponse === null) {
        validation.issues.push('Failed to extract AI response from outputs');
      } else {
        this.validateAIResponseType(aiResponse, validation);
      }
    } catch (error) {
      validation.issues.push(
        `Error extracting AI response: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private validateAIResponseType(aiResponse: string, validation: RunValidation): void {
    if (aiResponse.startsWith('{') && aiResponse.endsWith('}')) {
      validation.aiResponse.type = 'json';
      try {
        JSON.parse(aiResponse);
      } catch {
        validation.issues.push('AI response looks like JSON but is invalid');
      }
    } else {
      validation.aiResponse.type = 'text';
    }
  }

  /**
   * Validates consistency across runs
   */
  private validateCrossRunConsistency(result: ValidationResult): void {
    // Check for turn number progression
    const turnNumbers = result.runDetails
      .flatMap((run) => run.parsedMessages.messages)
      .map((msg) => msg.turnNumber)
      .filter((num) => num !== undefined);

    if (turnNumbers.length > 0) {
      const uniqueTurns = new Set(turnNumbers);
      if (uniqueTurns.size !== turnNumbers.length) {
        result.issues.push({
          severity: 'warning',
          runId: 'cross-run',
          message: `Duplicate turn numbers detected across runs`,
        });
      }
    }

    // Check for missing runs in sequence
    const runCount = result.runDetails.length;
    if (runCount > 1) {
      for (let i = 1; i < runCount; i++) {
        const prevRun = result.runDetails[i - 1];
        const currentRun = result.runDetails[i];

        const prevTime = new Date(prevRun.startTime).getTime();
        const currentTime = new Date(currentRun.startTime).getTime();

        if (currentTime < prevTime) {
          result.issues.push({
            severity: 'warning',
            runId: currentRun.runId,
            message: `Run ${i} has earlier timestamp than previous run`,
          });
        }
      }
    }
  }

  /**
   * Generates a human-readable report
   */
  generateReport(result: ValidationResult): string {
    const lines: string[] = [];

    lines.push('='.repeat(80));
    lines.push(`THREAD VALIDATION REPORT`);
    lines.push(`Thread ID: ${result.threadId}`);
    lines.push(`Generated: ${new Date().toISOString()}`);
    lines.push('='.repeat(80));
    lines.push('');

    // Summary
    lines.push('SUMMARY');
    lines.push('-'.repeat(80));
    lines.push(`Total Runs: ${result.totalRuns}`);
    lines.push(`Successful: ${result.successful}`);
    lines.push(`Failed: ${result.failed}`);
    lines.push(`Total Issues: ${result.issues.length}`);
    lines.push('');

    // Issues by severity
    const errors = result.issues.filter((i) => i.severity === 'error');
    const warnings = result.issues.filter((i) => i.severity === 'warning');
    const infos = result.issues.filter((i) => i.severity === 'info');

    if (errors.length > 0) {
      lines.push('ERRORS');
      lines.push('-'.repeat(80));
      errors.forEach((issue) => {
        lines.push(`[${issue.runId}] ${issue.message}`);
      });
      lines.push('');
    }

    if (warnings.length > 0) {
      lines.push('WARNINGS');
      lines.push('-'.repeat(80));
      warnings.forEach((issue) => {
        lines.push(`[${issue.runId}] ${issue.message}`);
      });
      lines.push('');
    }

    if (infos.length > 0) {
      lines.push('INFO');
      lines.push('-'.repeat(80));
      infos.forEach((issue) => {
        lines.push(`[${issue.runId}] ${issue.message}`);
      });
      lines.push('');
    }

    // Run details
    lines.push('RUN DETAILS');
    lines.push('-'.repeat(80));

    result.runDetails.forEach((run, idx) => {
      lines.push(`\nRun #${idx + 1}: ${run.runName}`);
      lines.push(`  Run ID: ${run.runId}`);
      lines.push(`  Status: ${run.status}`);
      lines.push(`  Start Time: ${run.startTime}`);
      const durationText = run.duration ? `${run.duration}ms` : 'N/A';
      lines.push(`  Duration: ${durationText}`);
      lines.push(`  Inputs Present: ${run.inputsPresent ? '✓' : '✗'}`);
      lines.push(`  Outputs Present: ${run.outputsPresent ? '✓' : '✗'}`);
      lines.push(`  Parsed Messages: ${run.parsedMessages.count}`);

      if (run.parsedMessages.messages.length > 0) {
        run.parsedMessages.messages.forEach((msg, msgIdx) => {
          const contentPreview =
            msg.content.length > 100 ? msg.content.substring(0, 100) + '...' : msg.content;
          lines.push(
            `    ${msgIdx + 1}. [Turn ${msg.turnNumber}] ${msg.role}: ${contentPreview}`,
          );
        });
      }

      lines.push(`  AI Response Present: ${run.aiResponse.present ? '✓' : '✗'}`);
      if (run.aiResponse.present) {
        lines.push(`  AI Response Type: ${run.aiResponse.type}`);
        lines.push(`  AI Response Length: ${run.aiResponse.contentLength} chars`);
        const responsePreview =
          run.aiResponse.content && run.aiResponse.content.length > 150
            ? run.aiResponse.content.substring(0, 150) + '...'
            : run.aiResponse.content;
        lines.push(`  AI Response Preview: ${responsePreview}`);
      }

      if (run.issues.length > 0) {
        lines.push(`  Issues (${run.issues.length}):`);
        run.issues.forEach((issue) => {
          lines.push(`    - ${issue}`);
        });
      }
    });

    lines.push('');
    lines.push('='.repeat(80));
    lines.push('END OF REPORT');
    lines.push('='.repeat(80));

    return lines.join('\n');
  }

  /**
   * Validates and saves report to file
   */
  async validateAndSaveReport(threadId: string, outputPath?: string): Promise<string> {
    const result = await this.validateThread(threadId);
    const report = this.generateReport(result);

    if (outputPath) {
      const fs = await import('fs/promises');
      await fs.writeFile(outputPath, report, 'utf-8');
      logger.info(`Report saved to: ${outputPath}`);
    }

    return report;
  }
}
