import {createClient} from '@libsql/client/web';
import worker from '../dist/server/index.js';

let client;

const DB = {
  prepare(sql, args = []) {
    return {
      bind: (...values) => DB.prepare(sql, values),
      first: async () => (await client.execute({sql, args})).rows[0] ?? null,
      all: async () => ({results: (await client.execute({sql, args})).rows}),
      run: async () => ({meta: {changes: (await client.execute({sql, args})).rowsAffected}}),
    };
  },
};

function sendError(res, status, error, headers = {}) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify({error}));
}

export default async function handler(req, res) {
  if (!client) {
    const {TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken} = process.env;
    if (!url?.trim() || !authToken?.trim()) {
      const requestUrl = new URL(req.url, 'https://localhost');
      const route = requestUrl.searchParams.get('__route') ?? requestUrl.pathname.slice('/api/'.length);
      const signedOut = route === 'me' && req.method === 'GET';
      return sendError(res, signedOut ? 401 : 409,
        signedOut ? 'Sign in to your study account' : 'This deployment saves progress in the study dashboard on this browser.',
        {'x-study-storage': 'browser'});
    }
    try {
      client = createClient({url: url.trim(), authToken: authToken.trim()});
    } catch (error) {
      console.error('Invalid Turso database configuration', error.code ?? error.name);
      return sendError(res, 503, 'Study database configuration is invalid. Check TURSO_DATABASE_URL in Vercel.');
    }
  }

  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (value != null) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }

    const proto = headers.get('x-forwarded-proto') || 'https';
    const url = new URL(req.url, `${proto}://${headers.get('host')}`);
    const route = url.searchParams.get('__route');
    if (route) {
      url.pathname = '/api/' + route;
      url.searchParams.delete('__route');
    }

    let body;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.body === undefined) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        body = Buffer.concat(chunks);
      } else {
        body = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body);
      }
    }

    const response = await worker.fetch(new Request(url, {method: req.method, headers, body}), {DB});
    const payload = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(payload);
  } catch (error) {
    console.error('Vercel API request failed', error.name);
    sendError(res, 500, 'Unable to complete request. Please retry.');
  }
}
