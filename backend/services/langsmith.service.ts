import { Client } from 'langsmith';
import { nonNullishValue } from '../utils/helpers.js';
import { logger } from '../infrastructure/logger/logger.service.js';

export class LangSmithClientService {
  private static instance: Client | null = null;
  private static lastInitTime = 0;
  private static readonly REINIT_THRESHOLD_MS = 30 * 60 * 1000;

  static getClient(): Client {
    const now = Date.now();

    if (this.instance && (now - this.lastInitTime) > this.REINIT_THRESHOLD_MS) {
      this.resetClient();
    }

    if (!this.instance) {
      try {
        const apiKey = nonNullishValue(process.env['LANGSMITH_API_KEY']);
        const apiUrl = nonNullishValue(process.env['LANGSMITH_ENDPOINT']);

        this.instance = new Client({
          apiKey,
          apiUrl,
          timeout_ms: 30000,
          autoBatchTracing: true,
          batchSizeBytesLimit: 20 * 1024 * 1024,
          batchSizeLimit: 100,
          traceBatchConcurrency: 5,
          manualFlushMode: false,
          tracingSamplingRate: 1.0,
          blockOnRootRunFinalization: false,
          debug: process.env['LANGSMITH_DEBUG'] === 'true',
          fetchOptions: {
          }
        });

        this.lastInitTime = now;
        logger.info({ message: 'LangSmith client initialized with performance settings' });
      } catch (error) {
        throw new Error(`Failed to initialize LangSmith client: ${error}`);
      }
    }

    return this.instance;
  }

  static resetClient(): void {
    this.instance = null;
    this.lastInitTime = 0;
  }
}

export const getLangSmithClient = () => LangSmithClientService.getClient();
