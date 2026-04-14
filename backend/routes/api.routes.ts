import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { apiRateLimiter } from '../middleware/rate-limit.middleware.js';
import conversationsRoutes from './conversations.routes.js';
import feedbackRoutes from './feedback.routes.js';

const app = new Hono();

app.use(compress());
app.use('*', apiRateLimiter.middleware());
app.route('/groups', conversationsRoutes);
app.route('/feedback', feedbackRoutes);

export const LlmRunAnnotatorController = app;
