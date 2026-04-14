import { getLangSmithClient } from './langsmith.service.js';
import { logger } from '../infrastructure/logger/logger.service.js';

export interface FeedbackSubmission {
  runId: string;
  quality: 'good' | 'bad';
  comment?: string;
}

export interface FeedbackResponse {
  success: boolean;
  feedbackId?: string;
  message: string;
  data?: {
    score: number;
    comment: string;
    createdAt: string;
  };
}

/**
 * Service for managing LangSmith feedback operations
 */
export class LangSmithFeedbackService {
  private readonly feedbackKey = 'quality';

  /**
   * Submit feedback for a run (Good/Bad binary rating)
   * @param submission - Feedback submission data
   */
  async submitFeedback(submission: FeedbackSubmission): Promise<FeedbackResponse> {
    const { runId, quality, comment } = submission;

    try {
      // Convert "good"/"bad" to binary score (1/0)
      const score = quality === 'good' ? 1 : 0;

      const client = getLangSmithClient();

      // Create feedback in LangSmith
      const feedback = await client.createFeedback(
        runId,
        this.feedbackKey,
        {
          score,
          comment: comment || ''
        }
      );

      const response: FeedbackResponse = {
        success: true,
        feedbackId: feedback.id,
        message: `Marked as ${quality}`,
        data: {
          score,
          comment: comment || '',
          createdAt: new Date().toISOString()
        }
      };

      logger.info({
        message: 'Feedback submitted successfully',
        runId,
        quality,
        feedbackId: feedback.id
      });

      return response;
    } catch (error) {
      logger.error({
        message: 'Failed to submit feedback',
        runId,
        quality,
        error
      });

      throw new Error(`Failed to submit feedback: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

export const langSmithFeedbackService = new LangSmithFeedbackService();
