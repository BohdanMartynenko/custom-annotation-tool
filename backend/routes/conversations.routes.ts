import { Hono } from 'hono';
import { logger } from '../infrastructure/logger/logger.service.js';
import { getLangSmithClient } from '../services/langsmith.service.js';
import { ConversationNavigationService } from '../services/conversation-navigation.service.js';
import { LANGSMITH_PROJECT_NAME } from '../config/constants.js';
import { parseMessagesFromInputs, extractAIResponse } from '../utils/message-parser.js';
import type { ConversationData } from '../config/types.js';
import { ThreadDatasetService } from '../services/thread-dataset.service.js';

const ERROR_THREAD_ID_REQUIRED = 'threadId required';
const ERROR_FAILED_TO_CREATE_DATASET = 'Failed to create dataset';
const DEFAULT_CONVERSATION_LIMIT = 20;
const DEFAULT_DAYS_BACK = 7;

const app = new Hono();

let navServiceInstance: ConversationNavigationService | null = null;

function getNavService() {
  if (!navServiceInstance) {
    const lsClient = getLangSmithClient();
    navServiceInstance = new ConversationNavigationService(lsClient, LANGSMITH_PROJECT_NAME);
  }
  return navServiceInstance;
}

function buildConversationFromTurn(inputs: any, outputs: any, turnNumber: number): ConversationData {
  const messages = parseMessagesFromInputs(inputs || {});
  const aiResponse = extractAIResponse(outputs);

  logger.debug({
    message: 'buildConversationFromTurn',
    turnNumber,
    hasInputs: !!inputs,
    hasOutputs: !!outputs,
    parsedMessages: messages.length,
    aiResponse: aiResponse ? aiResponse.substring(0, 50) + '...' : 'NULL',
    inputsKeys: Object.keys(inputs || {}),
    outputsKeys: Object.keys(outputs || {})
  });

  const humanMessages = messages.filter(m => m.role === 'human');
  const lastHuman = humanMessages[humanMessages.length - 1];

  const humanContent = lastHuman?.content?.trim() || null;

  return {
    latestTurn: {
      human: humanContent,
      ai: aiResponse ?? '',
      turnNumber
    },
    previousHistory: messages.filter(m => m.turnNumber && m.turnNumber < turnNumber),
    totalTurns: Math.max(...messages.map(m => m.turnNumber || 0), turnNumber),
    allMessages: messages
  };
}

app.get('/', async (c) => {
  try {
    const limit = parseInt(c.req.query('limit') || String(DEFAULT_CONVERSATION_LIMIT));
    const daysBack = parseInt(c.req.query('daysBack') || String(DEFAULT_DAYS_BACK));
    const navService = getNavService();

    const conversations = await navService.getConversationsListUltraFast(limit, daysBack);

    c.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    c.header('Pragma', 'no-cache');
    c.header('Expires', '0');

    return c.json({
      groups: conversations,
      count: conversations.length,
      total: conversations.length,
      daysBack,
      limit
    });
  } catch (error) {
    logger.error({ message: 'Failed to load conversations', error });
    return c.json({
      error: 'Failed to load conversations',
      message: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

app.get('/:threadId/turns/all', async (c) => {
  try {
    const threadId = c.req.param('threadId');

    if (!threadId) {
      return c.json({ error: ERROR_THREAD_ID_REQUIRED }, 400);
    }

    const navService = getNavService();
    const turns = await navService.loadAllConversationTurns(threadId);

    if (turns.length === 0) {
      logger.warn({
        message: 'No turns found when loading all turns',
        threadId
      });
    }

    const turnsChronological = [...turns].reverse();
    const allTurnData = turnsChronological.map((turn, chronoIndex) => {
      const turnNumber = chronoIndex + 1; // Turn numbers start at 1

      if (!turn) {
        logger.warn({ message: 'Skipping null turn', chronoIndex });
        return null;
      }

      const conversation = buildConversationFromTurn(turn.inputs, turn.outputs, turnNumber);

      const humanMessages = (conversation.allMessages || []).map(msg => ({
        ...msg,
        turnNumber: turnNumber
      }));

      const messages = [...humanMessages];

      if (conversation.latestTurn.ai) {
        messages.push({
          role: 'ai',
          content: conversation.latestTurn.ai,
          turnNumber: turnNumber
        });
      }

      return {
        turn,
        turnNumber,
        conversation,
        messages
      };
    }).filter((turnData): turnData is NonNullable<typeof turnData> => turnData !== null);

    const formattedTurns = turns.map((turn, index) => {
      const turnNumber = turns.length - index; // Chronological turn number (1=oldest, N=newest)
      const turnData = allTurnData.find(t => t && t.turn.runId === turn.runId);

      if (!turnData || !turnData.turn) {
        logger.warn({
          message: 'Turn data not found, creating minimal turn data',
          runId: turn.runId,
          index
        });
        return {
          runId: turn.runId,
          turnNumber,
          timestamp: turn.startTime?.toISOString() || new Date().toISOString(),
          status: turn.status || 'unknown',
          conversation: {
            latestTurn: { human: null, ai: null },
            allMessages: []
          },
          messages: []
        };
      }

      const previousHistory = allTurnData
        .filter((t): t is NonNullable<typeof t> => t !== null && t.turnNumber < turnNumber)
        .flatMap(t => t.messages)
        .filter((msg, idx, arr) => {
          return arr.findIndex(m =>
            m.role === msg.role &&
            m.content === msg.content &&
            m.turnNumber === msg.turnNumber
          ) === idx;
        });

      return {
        run: {
          id: turn.runId,
          name: turn.name,
          inputs: turn.inputs,
          outputs: turn.outputs,
          start_time: turn.startTime.toISOString(),
          end_time: turn.endTime?.toISOString() || null,
          status: turn.status,
          metadata: {
            thread_id: threadId
          },
          conversation: {
            latestTurn: {
              ...turnData.conversation.latestTurn,
              turnNumber: turnNumber
            },
            previousHistory,
            totalTurns: turns.length,
            allMessages: turnData.messages
          }
        },
        runId: turn.runId,
        turnIndex: index,
        turnNumber: turnNumber,
        isAnnotated: false
      };
    });

    return c.json({
      threadId,
      turns: formattedTurns,
      totalTurns: formattedTurns.length
    });
  } catch (error) {
    logger.error({ message: 'Failed to load all turns', error });
    return c.json({
      error: 'Failed to load all turns',
      message: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

app.post('/turn/:runId/dataset', async (c) => {
  try {
    const runId = c.req.param('runId');
    const body = await c.req.json<{
      includeSystemPrompts?: boolean;
      datasetName?: string;
    }>();

    if (!runId) {
      return c.json({ error: 'Run ID is required' }, 400);
    }

    const datasetService = new ThreadDatasetService();
    const result = await datasetService.createDatasetFromSingleTurn(runId, {
      includeSystemPrompts: body.includeSystemPrompts ?? false,
      customDatasetName: body.datasetName
    });

    return c.json({
      success: true,
      datasetName: result.datasetName,
      exampleCount: result.exampleCount
    });
  } catch (error) {
    logger.error({ message: 'Failed to create dataset from single turn', error });
    return c.json({
      error: ERROR_FAILED_TO_CREATE_DATASET,
      message: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

app.post('/:threadId/dataset', async (c) => {
  try {
    const threadId = c.req.param('threadId');
    const body = await c.req.json<{
      includeSystemPrompts?: boolean;
      datasetName?: string;
    }>();

    if (!threadId) {
      return c.json({ error: ERROR_THREAD_ID_REQUIRED }, 400);
    }

    const datasetService = new ThreadDatasetService();
    const result = await datasetService.createDatasetFromThread(threadId, {
      includeSystemPrompts: body.includeSystemPrompts ?? false,
      includeGreetings: false,
      includeEmptyAdvances: false,
      deduplicateByMessages: true,
      customDatasetName: body.datasetName
    });

    return c.json({
      success: true,
      datasetName: result.datasetName,
      exampleCount: result.exampleCount
    });
  } catch (error) {
    logger.error({ message: ERROR_FAILED_TO_CREATE_DATASET, error });
    return c.json({
      error: ERROR_FAILED_TO_CREATE_DATASET,
      message: error instanceof Error ? error.message : String(error)
    }, 500);
  }
});

export default app;
