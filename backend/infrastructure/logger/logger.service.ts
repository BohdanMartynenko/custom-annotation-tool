type LogLevel = 'info' | 'warn' | 'error' | 'debug';

interface LogPayload {
  message: string;
  [key: string]: any;
}

class Logger {
  private formatMessage(level: LogLevel, payload: LogPayload | string): string {
    const timestamp = new Date().toISOString();
    const msg = typeof payload === 'string' ? payload : payload.message;
    const data = typeof payload === 'object' && payload !== null ? { ...payload } : {};
    if ('message' in data) {
      delete data.message;
    }

    const dataStr = Object.keys(data).length > 0 ? ` ${JSON.stringify(data)}` : '';
    return `[${timestamp}] [${level.toUpperCase()}] ${msg}${dataStr}`;
  }

  info(payload: LogPayload | string): void {
    console.log(this.formatMessage('info', payload));
  }

  warn(payload: LogPayload | string): void {
    console.warn(this.formatMessage('warn', payload));
  }

  error(payload: LogPayload | string): void {
    console.error(this.formatMessage('error', payload));
  }

  debug(payload: LogPayload | string): void {
    if (process.env['NODE_ENV'] === 'development') {
      console.debug(this.formatMessage('debug', payload));
    }
  }
}

export const logger = new Logger();
