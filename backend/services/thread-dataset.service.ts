import { Client } from 'langsmith';
import type { Run } from 'langsmith/schemas';
import { LangSmithClientService } from './langsmith.service.js';
import { logger } from '../infrastructure/logger/logger.service.js';
import { buildThreadFilter } from '../config/langsmith-filters.js';

const DATASET_NAME_PREFIX = 'thread';

interface ConversationTurn {
  messages: Array<{ role: string; content: string }>;
  aiResponse: Record<string, unknown>;
  runId: string;
  systemPrompts: string[];
}

interface DatasetOptions {
  includeGreetings?: boolean;
  includeEmptyAdvances?: boolean;
  deduplicateByMessages?: boolean;
  includeSystemPrompts?: boolean;
  customDatasetName?: string;
}

const DEFAULT_DATASET_OPTIONS: DatasetOptions = {
  includeEmptyAdvances: false,
  deduplicateByMessages: true,
  includeSystemPrompts: false,
};

export class ThreadDatasetService {
  private readonly client: Client;
  private readonly projectName: string;

  constructor() {
    this.client = LangSmithClientService.getClient();
    this.projectName = process.env['LANGSMITH_PROJECT_NAME'] || 'default';
  }

  private isEmptyAdvance(aiResponse: Record<string, unknown>): boolean {
    return aiResponse['text'] === '' && aiResponse['advance'] === true;
  }

  private isInternalSystemMessage(aiResponse: Record<string, unknown>): boolean {
    if (aiResponse['business_idea_summary'] !== undefined) {
      return true;
    }

    if (typeof aiResponse['text'] === 'string') {
      const trimmed = aiResponse['text'].trim();

      if (trimmed.includes('"business_idea_summary":')) {
        return true;
      }

      try {
        const parsed = JSON.parse(aiResponse['text']);
        if (parsed['business_idea_summary'] !== undefined) {
          return true;
        }
      } catch {
      }
    }

    return false;
  }

  private isGreetingMessage(turn: ConversationTurn): boolean {
    const hasUserMessages = turn.messages.some(
      (msg) => msg.role === 'human' && msg.content.trim().length > 0,
    );
    return !hasUserMessages && !!turn.aiResponse['text'];
  }

  private deduplicateTurns(turns: ConversationTurn[]): ConversationTurn[] {
    const seen = new Set<string>();
    return turns.filter((turn) => {
      const messagesKey = JSON.stringify(turn.messages);
      if (seen.has(messagesKey)) {
        return false;
      }
      seen.add(messagesKey);
      return true;
    });
  }

  private async fetchConversationTurns(threadId: string): Promise<ConversationTurn[]> {
    const llmRuns: Run[] = [];

    logger.info(`Fetching LLM runs for thread: ${threadId}`);

    for await (const run of this.client.listRuns({
      projectName: this.projectName,
      filter: buildThreadFilter(threadId),
    })) {
      llmRuns.push(run);
    }

    logger.info(`Found ${llmRuns.length} LLM runs for thread ${threadId}`);

    if (llmRuns.length === 0) {
      logger.warn({ message: 'No runs found for thread', threadId });
      return [];
    }

    llmRuns.sort((a, b) => {
      const timeA = a.start_time ? new Date(a.start_time).getTime() : 0;
      const timeB = b.start_time ? new Date(b.start_time).getTime() : 0;
      return timeA - timeB;
    });

    return llmRuns
      .map((run) => this.extractTurnFromRun(run))
      .filter((turn): turn is ConversationTurn => turn !== null);
  }

  private extractTurnFromRun(run: Run): ConversationTurn | null {
    const aiResponse = this.extractAIResponse(run);
    if (!aiResponse) {
      return null;
    }

    const extracted = this.extractMessages(run);

    return {
      messages: extracted?.conversationMessages || [],
      aiResponse,
      runId: run.id,
      systemPrompts: extracted?.systemPrompts || []
    };
  }

  private parseMessageType(msg: Record<string, unknown>): { type: string; content: string } {
    const msgTyped = msg as {
      id?: string[];
      lc_id?: string[];
      kwargs?: { content?: string };
      lc_kwargs?: { content?: string };
    };
    return {
      type: msgTyped?.id?.[2] || msgTyped?.lc_id?.[2] || '',
      content: msgTyped?.kwargs?.content || msgTyped?.lc_kwargs?.content || '',
    };
  }

  private extractMessages(run: Run): {
    conversationMessages: Array<{ role: string; content: string }>;
    systemPrompts: string[];
  } | null {
    const messages = run.inputs?.['messages']?.[0];
    if (!Array.isArray(messages)) {
      return null;
    }

    const conversationMessages: Array<{ role: string; content: string }> = [];
    const systemPrompts: string[] = [];

    for (const msg of messages) {
      const { type, content } = this.parseMessageType(msg);

      if (type === 'SystemMessage') {
        if (content && content.trim().length > 0) {
          systemPrompts.push(content);
        }
        continue;
      }

      const formatted = this.formatMessage(msg);
      if (formatted) {
        conversationMessages.push(formatted);
      }
    }

    return { conversationMessages, systemPrompts };
  }

  private formatMessage(msg: Record<string, unknown>): { role: string; content: string } | null {
    const { type, content } = this.parseMessageType(msg);

    if (!content || content.trim().length === 0) {
      return null;
    }

    if (type === 'HumanMessage') {
      return { role: 'human', content };
    }

    if (type === 'AIMessage') {
      try {
        const parsed = JSON.parse(content);
        if (parsed.business_idea_summary !== undefined) {
          return null;
        }
      } catch {
      }
      return { role: 'ai', content };
    }

    return null;
  }

  private extractAIResponse(run: Run): Record<string, unknown> | null {
    if (!run.outputs) {
      return null;
    }

    const generations = run.outputs['generations'];
    if (!generations || !Array.isArray(generations) || generations.length === 0) {
      return null;
    }

    if (!Array.isArray(generations[0]) || generations[0].length === 0) {
      return null;
    }

    const gen = generations[0][0] as { text?: string; message?: { content?: string } };
    const text = gen?.text || gen?.message?.content || '';

    if (!text || text.trim().length === 0) {
      return null;
    }

    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;

      if (Object.keys(parsed).length === 0) {
        return null;
      }

      if (
        parsed['text'] &&
        typeof parsed['text'] === 'string' &&
        parsed['text'].trim().length === 0 &&
        Object.keys(parsed).length === 1
      ) {
        return null;
      }

      return parsed;
    } catch {
      return text.trim().length > 0 ? { text } : null;
    }
  }

  async createDatasetFromThread(
    threadId: string,
    options: DatasetOptions = DEFAULT_DATASET_OPTIONS,
  ): Promise<{
    datasetName: string;
    exampleCount: number;
  }> {
    if (!threadId || threadId.length < 8) {
      throw new Error('Invalid thread ID format');
    }

    const date = new Date().toISOString().split('T')[0];
    const datasetName = options.customDatasetName?.trim() ||
      `${DATASET_NAME_PREFIX}-${threadId.slice(0, 8)}-${date}`;

    logger.info(`Creating dataset: ${datasetName} from thread: ${threadId}`);

    const existingDataset = await this.getFirstDataset(datasetName);
    if (existingDataset) {
      logger.info(`Dataset ${datasetName} already exists with ${existingDataset.example_count} examples`);
      return { datasetName, exampleCount: existingDataset.example_count || 0 };
    }

    let turns = await this.fetchConversationTurns(threadId);

    turns = turns
      .filter((turn) => !this.isInternalSystemMessage(turn.aiResponse))
      .filter((turn) => options.includeGreetings || !this.isGreetingMessage(turn))
      .filter((turn) => options.includeEmptyAdvances || !this.isEmptyAdvance(turn.aiResponse));

    if (options.deduplicateByMessages !== false) {
      turns = this.deduplicateTurns(turns);
    }

    if (turns.length === 0) {
      throw new Error(`No conversation turns found for thread ${threadId}`);
    }

    logger.info(`Creating dataset with ${turns.length} examples`);

    const dataset = await this.client.createDataset(datasetName, {
      description: `Dataset for thread ${threadId}`,
      dataType: 'kv',
    });

    const inputs: Array<Record<string, unknown>> = [];
    const outputs: Array<Record<string, unknown>> = [];
    const metadata: Array<Record<string, unknown>> = [];

    for (let index = 0; index < turns.length; index++) {
      const turn = turns[index];
      let messages = turn.messages;

      if (options.includeSystemPrompts === true && turn.systemPrompts.length > 0) {
        const systemMessages = turn.systemPrompts.map((prompt) => ({
          role: 'system',
          content: prompt,
        }));
        messages = [...systemMessages, ...messages];
      }

      inputs.push({ messages });
      outputs.push(turn.aiResponse);
      const turnMetadata: Record<string, unknown> = {
        thread_id: threadId,
        source_run_id: turn.runId,
        sequence_number: index + 1,
        total_turns: turns.length,
      };

      metadata.push(turnMetadata);
    }

    for (let i = 0; i < inputs.length; i++) {
      await this.client.createExample({
        inputs: inputs[i],
        outputs: outputs[i],
        dataset_id: dataset.id,
        metadata: metadata[i],
      });
    }

    // Log sample metadata to verify structure
    if (metadata.length > 0) {
      logger.debug({
        message: 'Sample example metadata',
        sampleMetadata: metadata[0]
      });
    }

    logger.info(`Dataset ${datasetName} created successfully with ${turns.length} examples`);

    return {
      datasetName,
      exampleCount: turns.length,
    };
  }

  async createDatasetFromSingleTurn(
    runId: string,
    options: DatasetOptions = DEFAULT_DATASET_OPTIONS,
  ): Promise<{
    datasetName: string;
    exampleCount: number;
  }> {
    if (!runId) {
      throw new Error('Run ID is required');
    }

    const date = new Date().toISOString().split('T')[0];
    const datasetName = options.customDatasetName?.trim() ||
      `single-turn-${runId.slice(0, 8)}-${date}`;

    const existingDataset = await this.getFirstDataset(datasetName);
    if (existingDataset) {
      logger.info(`Dataset ${datasetName} already exists with ${existingDataset.example_count} examples`);
      return { datasetName, exampleCount: existingDataset.example_count || 0 };
    }

    // Fetch the specific run
    let run;
    try {
      run = await this.client.readRun(runId);
    } catch (error) {
      logger.error({ message: 'Failed to read run from LangSmith', runId, error });
      throw new Error(`Run ${runId} not found: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (!run) {
      throw new Error(`Run ${runId} not found`);
    }

    const turn = this.extractTurnFromRun(run);
    if (!turn) {
      throw new Error(`Could not extract turn data from run ${runId}`);
    }

    const dataset = await this.client.createDataset(datasetName, {
      description: `Dataset from single turn ${runId}`,
      dataType: 'kv',
    });

    let messages = turn.messages;

    if (options.includeSystemPrompts === true && turn.systemPrompts.length > 0) {
      const systemMessages = turn.systemPrompts.map((prompt) => ({
        role: 'system',
        content: prompt,
      }));
      messages = [...systemMessages, ...messages];
    }

    const metadata: Record<string, unknown> = {
      source_run_id: turn.runId,
      created_from: 'single_turn',
    };

    await this.client.createExample({
      inputs: { messages },
      outputs: turn.aiResponse,
      dataset_id: dataset.id,
      metadata,
    });

    return {
      datasetName,
      exampleCount: 1,
    };
  }

  private async getFirstDataset(datasetName: string) {
    try {
      return await this.client.readDataset({ datasetName });
    } catch (error) {
      logger.error({ message: 'Failed to read dataset', error });
      return null;
    }
  }
}
