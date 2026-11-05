import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import path from 'path';
import { apiHandlers, HttpError } from './server/ai.ts';

dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

app.use(express.json({ limit: '10mb' }));

// All AI endpoints live in server/ai.ts so the local dev server and the
// Netlify Function (netlify/functions/api.mts) share the same logic.
app.post('/api/:route', async (req: Request, res: Response) => {
  const route = req.params.route;
  const handler = apiHandlers[route];
  if (!handler) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  try {
    res.json(await handler(req.body || {}));
  } catch (err: any) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error(`[api/${route}] error:`, err);
    if (route === 'commune') {
      res.json({ fallback: true });
      return;
    }
    res.status(500).json({ error: 'AI request failed', details: err?.message });
  }
});

async function startServer() {
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
