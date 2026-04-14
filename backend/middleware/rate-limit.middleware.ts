import { Context, Next } from 'hono';
import { logger } from '../infrastructure/logger/logger.service.js';

interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

interface ClientRecord {
  count: number;
  resetTime: number;
}

export class RateLimiter {
  private readonly clients: Map<string, ClientRecord> = new Map();
  private readonly config: RateLimitConfig;

  constructor(config: RateLimitConfig = { windowMs: 60000, maxRequests: 100 }) {
    this.config = config;

    setInterval(() => this.cleanup(), 60000);
  }

  middleware() {
    return async (c: Context, next: Next) => {
      const clientId = this.getClientId(c);
      const now = Date.now();

      let client = this.clients.get(clientId);

      if (!client || now > client.resetTime) {
        client = {
          count: 0,
          resetTime: now + this.config.windowMs,
        };
        this.clients.set(clientId, client);
      }

      client.count++;

      if (client.count > this.config.maxRequests) {
        const retryAfter = Math.ceil((client.resetTime - now) / 1000);

        logger.warn({
          message: 'Rate limit exceeded',
          clientId,
          count: client.count,
          limit: this.config.maxRequests,
        });

        c.header('Retry-After', retryAfter.toString());
        c.header('X-RateLimit-Limit', this.config.maxRequests.toString());
        c.header('X-RateLimit-Remaining', '0');
        c.header('X-RateLimit-Reset', client.resetTime.toString());

        return c.json(
          {
            error: 'Too Many Requests',
            message: `Rate limit exceeded. Try again in ${retryAfter} seconds.`,
            retryAfter,
          },
          429
        );
      }

      // Add rate limit headers
      const remaining = this.config.maxRequests - client.count;
      c.header('X-RateLimit-Limit', this.config.maxRequests.toString());
      c.header('X-RateLimit-Remaining', remaining.toString());
      c.header('X-RateLimit-Reset', client.resetTime.toString());

      return next();
    };
  }

  private getClientId(c: Context): string {
    // Try to get real IP from headers (if behind proxy)
    const forwarded = c.req.header('x-forwarded-for');
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }

    const realIp = c.req.header('x-real-ip');
    if (realIp) {
      return realIp;
    }

    return 'unknown-client';
  }

  private cleanup(): void {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [clientId, record] of this.clients.entries()) {
      if (now > record.resetTime) {
        this.clients.delete(clientId);
        cleanedCount++;
      }
    }

    if (cleanedCount > 0) {
      logger.debug({
        message: 'Rate limiter cleanup completed',
        cleanedClients: cleanedCount,
        activeClients: this.clients.size,
      });
    }
  }
}

export const apiRateLimiter = new RateLimiter({
  windowMs: 60000,
  maxRequests: 100,
});
