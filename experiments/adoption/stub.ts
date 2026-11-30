// A local stand-in for the Anthropic Messages API, so the whole evaluation runs end to end with the real
// `claude` binary, no login and no tokens. Each request is answered by a function of the request alone.

import http from 'node:http';
import type { AddressInfo } from 'node:net';

export type Body = Record<string, any>;

interface Block {
  readonly type: string;
  readonly [key: string]: unknown;
}

export interface Answer {
  readonly content: readonly Block[];
  readonly stop: 'end_turn' | 'tool_use';
  /** The usage the reply reports, from which Claude Code computes the session's cost. */
  readonly usage?: { readonly input_tokens: number; readonly output_tokens: number };
}

export interface Stub {
  readonly url: string;
  close(): Promise<void>;
}

let ids = 0;

function sse(res: http.ServerResponse, model: string, r: Answer): void {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  const send = (event: string, data: unknown): void => void res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const usage = { input_tokens: r.usage?.input_tokens ?? 10, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  send('message_start', { type: 'message_start', message: { id: `msg_stub_${ids++}`, type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage } });
  r.content.forEach((b, index) => {
    if (b.type === 'text') {
      send('content_block_start', { type: 'content_block_start', index, content_block: { type: 'text', text: '' } });
      send('content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: b.text } });
    } else {
      send('content_block_start', { type: 'content_block_start', index, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } });
      send('content_block_delta', { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } });
    }
    send('content_block_stop', { type: 'content_block_stop', index });
  });
  send('message_delta', { type: 'message_delta', delta: { stop_reason: r.stop, stop_sequence: null }, usage: { output_tokens: r.usage?.output_tokens ?? 5 } });
  send('message_stop', { type: 'message_stop' });
  res.end();
}

function json(res: http.ServerResponse, model: string, r: Answer): void {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(
    JSON.stringify({
      id: `msg_stub_${ids++}`,
      type: 'message',
      role: 'assistant',
      model,
      content: r.content,
      stop_reason: r.stop,
      stop_sequence: null,
      usage: { input_tokens: r.usage?.input_tokens ?? 10, output_tokens: r.usage?.output_tokens ?? 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    }),
  );
}

/**
 * A local Messages API on a free port that answers each request with `respond`, streamed when the request asks
 * for a stream. Token counting answers a fixed count, and any other method is refused.
 */
export async function serveMessages(respond: (body: Body) => Answer): Promise<Stub> {
  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8').on('data', (d: string) => (raw += d));
    req.on('end', () => {
      const route = (req.url ?? '').split('?')[0] ?? '';
      let body: Body = {};
      try {
        body = raw ? (JSON.parse(raw) as Body) : {};
      } catch {
        // Answered as an empty request.
      }
      if (req.method !== 'POST') {
        res.writeHead(404).end();
        return;
      }
      if (route.endsWith('/count_tokens')) {
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ input_tokens: 1000 }));
        return;
      }
      const answer = respond(body);
      const model = String(body.model ?? 'claude-sonnet-5-5');
      if (body.stream) sse(res, model, answer);
      else json(res, model, answer);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
