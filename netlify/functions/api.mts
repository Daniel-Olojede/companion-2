import { apiHandlers, HttpError } from '../../server/ai.ts';

export default async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }

  const route = new URL(req.url).pathname.replace(/^\/api\//, '').replace(/\/$/, '');
  const handler = apiHandlers[route];
  if (!handler) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    return Response.json(await handler(body));
  } catch (err: any) {
    if (err instanceof HttpError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error(`[api/${route}] error:`, err);
    if (route === 'commune') return Response.json({ fallback: true });
    return Response.json({ error: 'AI request failed', details: err?.message }, { status: 500 });
  }
};

export const config = {
  path: '/api/*',
};
