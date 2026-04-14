import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { cors } from 'hono/cors';
import { compress } from 'hono/compress';
import { LlmRunAnnotatorController } from './routes/api.routes.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync } from 'fs';

const currentFilename = fileURLToPath(import.meta.url);
const currentDirname = dirname(currentFilename);

const app = new Hono();

app.use('*', cors());

app.use('*', compress({
  encoding: 'gzip',
}));

app.route('/api/llm-run-annotator', LlmRunAnnotatorController);

// Serve static files from Angular dist directory
const distPath = join(currentDirname, '..', 'dist', 'llm-run-annotator');
app.use('/assets/*', serveStatic({ root: distPath }));
app.use('/*.js', serveStatic({ root: distPath }));
app.use('/*.css', serveStatic({ root: distPath }));
app.use('/favicon.ico', serveStatic({ root: distPath }));

// Serve index.html for all other routes (SPA)
app.get('*', (c) => {
  const indexPath = join(distPath, 'index.html');
  try {
    const html = readFileSync(indexPath, 'utf-8');
    return c.html(html);
  } catch (error) {
    return c.text('Application not built. Please run: npm run build', 500);
  }
});

const port = parseInt(process.env['LLM_RUN_ANNOTATOR_PORT'] || process.env['LS_VIEWER_PORT'] || '3001');

console.log(`🚀 LLM Run Annotator Server starting on http://localhost:${port}`);
console.log(`📁 Serving Angular app from: ${distPath}`);
console.log(`🔗 API mounted`);

serve({
  fetch: app.fetch,
  port,
});
