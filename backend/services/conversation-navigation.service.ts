import { Client } from 'langsmith';
import { buildThreadChatFilter } from '../config/langsmith-filters.js';
import { logger } from '../infrastructure/logger/logger.service.js';
import { THREAD_LIST_PAGE_SIZE } from '../config/constants.js';

interface ConversationSummary {
  threadId: string;
  traceCount: number;
  createdAt: Date;
  lastActiveAt: Date;
  totalTokens: number;
  totalCost: number | null;
  latencyP50?: number;
  latencyP99?: number;
  firstInputs: string;
  lastOutputs: string;
  lastError: string | null;
  feedbackStats?: any;
}

interface Turn {
  runId: string;
  name: string;
  inputs: any;
  outputs: any;
  startTime: Date;
  endTime: Date | null;
  status: string;
  sequenceNumber: number;
}

export class ConversationNavigationService {
  private readonly lsClient: Client;
  private readonly projectName: string;
  private readonly turnCountCache: Map<string, { count: number; timestamp: number }> = new Map();
  private static projectIdCache: string | null = null;

  constructor(lsClient: Client, projectName: string) {
    this.lsClient = lsClient;
    this.projectName = projectName;
  }

  private async getProjectId(): Promise<string> {
    if (ConversationNavigationService.projectIdCache) {
      return ConversationNavigationService.projectIdCache;
    }

    try {
      const project = await this.lsClient.readProject({ projectName: this.projectName });
      ConversationNavigationService.projectIdCache = project.id;
      logger.debug({
        message: 'Resolved project ID from name',
        projectName: this.projectName,
        projectId: project.id
      });
      return project.id;
    } catch (error) {
      logger.error({
        message: 'Failed to resolve project ID',
        projectName: this.projectName,
        error
      });
      throw new Error(`Could not find project: ${this.projectName}`);
    }
  }

  async loadAllConversationTurns(threadId: string, maxTurns?: number): Promise<Turn[]> {
    try {
      logger.info({ message: 'Loading all turns for thread', threadId, maxTurns });

      const turns: Turn[] = [];
      const combinedFilter = buildThreadChatFilter(threadId);

      for await (const run of this.lsClient.listRuns({
        projectName: this.projectName,
        order: 'desc',
        filter: combinedFilter,
        select: ['id', 'name', 'inputs', 'outputs', 'start_time', 'end_time', 'status', 'run_type']
      })) {
        if (run.name === 'ChatOpenAI' && run.start_time) {
          turns.push({
            runId: run.id,
            name: run.name,
            inputs: run.inputs || {},
            outputs: run.outputs || {},
            startTime: new Date(run.start_time),
            endTime: run.end_time ? new Date(run.end_time) : null,
            status: run.status || 'success',
            sequenceNumber: turns.length + 1
          });

          // Optional max limit check
          if (maxTurns && turns.length >= maxTurns) {
            logger.warn({
              message: 'Reached user-specified max turn limit',
              threadId,
              maxTurns,
              actualCount: turns.length
            });
            break;
          }

          // Log progress every 100 turns
          if (turns.length % 100 === 0) {
            logger.info({
              message: 'Loading turns progress',
              threadId,
              loadedCount: turns.length
            });
          }
        }
      }

      if (turns.length > 0) {
        this.turnCountCache.set(threadId, {
          count: turns.length,
          timestamp: Date.now()
        });
        logger.debug({
          message: 'Cached turn count',
          threadId: threadId.substring(0, 8),
          count: turns.length
        });
      }

      if (turns.length === 0) {
        logger.error({
          message: 'No runs found when loading all turns',
          threadId,
          filter: combinedFilter
        });
      }

      return turns;
    } catch (error) {
      logger.error({ message: 'Failed to load all turns', threadId, error });
      return [];
    }
  }

  async getConversationsListUltraFast(pageSize = THREAD_LIST_PAGE_SIZE, daysBack = 7): Promise<ConversationSummary[]> {
    logger.info({
      message: 'Loading conversations with OPTIMIZED LangSmith API usage',
      pageSize,
      daysBack,
      optimizations: 'listGroupRuns with filter, static cache, minimal payload'
    });

    const conversations: ConversationSummary[] = [];
    try {
      const projectId = await this.getProjectId();
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysBack);

      const parseDate = (dateStr: string): Date => {
        const parsed = new Date(dateStr);
        return isNaN(parsed.getTime()) ? new Date(0) : parsed;
      };

      for await (const thread of this.lsClient.listGroupRuns({
        projectId,
        groupBy: 'conversation',
        limit: Math.min(pageSize * 2, 100),
        offset: 0,
        startTime: cutoffDate
      })) {
        const threadId = thread.group_key;

        if (!threadId || threadId === 'null' || threadId === 'undefined') {
          continue;
        }

        const minStartTime = parseDate(thread.min_start_time);
        const traceCount = thread.count || 0;
        if (traceCount > 0) {
          this.turnCountCache.set(threadId, { count: traceCount, timestamp: Date.now() });
        }

        // Fix timezone: LangSmith timestamps don't have 'Z' suffix, so add it for UTC parsing
        const maxStartTimeStr = thread.max_start_time;
        const maxStartTimeFixed = maxStartTimeStr && !maxStartTimeStr.endsWith('Z')
          ? maxStartTimeStr + 'Z'
          : maxStartTimeStr;
        const lastActiveTime = parseDate(maxStartTimeFixed);

        conversations.push({
          threadId,
          traceCount,
          createdAt: minStartTime,
          lastActiveAt: lastActiveTime,
          totalTokens: thread.total_tokens || 0,
          totalCost: thread.total_cost,
          latencyP50: thread.latency_p50,
          latencyP99: thread.latency_p99,
          firstInputs: thread.first_inputs || '{}',
          lastOutputs: thread.last_outputs || '{}',
          lastError: thread.last_error,
          feedbackStats: thread.feedback_stats
        });

        if (conversations.length >= pageSize) {
          break;
        }
      }

      return conversations;
    } catch (error) {
      logger.error({ message: 'Load failed', error });
      throw error;
    }
  }
}
