import { Hono } from 'hono';
import { getLangSmithClient } from '../services/langsmith.service.js';
import { logger } from '../infrastructure/logger/logger.service.js';

const app = new Hono();

/**
 * POST /api/llm-run-annotator/feedback
 * Submit feedback to LangSmith - THAT'S IT
 */
app.post('/', async (c) => {
  try {
    const { runId, quality, comment } = await c.req.json();

    // Validate
    if (!runId || !['good', 'bad'].includes(quality)) {
      return c.json({ error: 'Invalid input: runId and quality (good/bad) required' }, 400);
    }

    // Convert good/bad to 1/0
    const score = quality === 'good' ? 1 : 0;

    // Send directly to LangSmith
    const client = getLangSmithClient();
    const feedback = await client.createFeedback(
      runId,
      'human_score',  // Standard name for human evaluation
      {
        score,
        comment: comment || ''
      }
    );

    logger.info({
      message: 'Feedback sent to LangSmith',
      runId,
      quality,
      feedbackId: feedback.id
    });

    return c.json({
      success: true,
      feedbackId: feedback.id
    });
  } catch (error) {
    logger.error({
      message: 'Failed to send feedback to LangSmith',
      error
    });
    return c.json({ error: String(error) }, 500);
  }
});

export default app;
