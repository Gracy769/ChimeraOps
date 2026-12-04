import type { FetchLike } from './types.ts';

export type SandboxLanguage = 'bash' | 'python' | 'node';

export interface SandboxRunInput {
  code: string;
  language?: SandboxLanguage;
  timeoutSec?: number;
}

export type SandboxRunResult =
  | {
      status: 'executed';
      provider: 'e2b';
      sandboxId: string;
      stdout: string;
      stderr: string;
      exitCode: number;
      durationMs: number;
      killed: boolean;
      detail: string;
    }
  | { status: 'not_configured'; provider: 'e2b'; missing: 'E2B_API_KEY'; detail: string }
  | { status: 'failed'; provider: 'e2b'; detail: string; sandboxId?: string; killed?: boolean };

const API = 'https://api.e2b.app';
const ENVD_PORT = 49983;
const MAX_OUTPUT = 20_000;
/** Raw Connect stream cap. Frames carry base64 JSON, so this is well above MAX_OUTPUT chars of text. */
export const MAX_STREAM_BYTES = 200_000;

/** Reads a response body up to `max` bytes. Cancels the stream and reports `exceeded` past the cap. */
export async function readCapped(
  res: Response,
  max: number
): Promise<{ bytes: Uint8Array; exceeded: boolean }> {
  if (!res.body) return { bytes: new Uint8Array(0), exceeded: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return { bytes: new Uint8Array(0), exceeded: true };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes, exceeded: false };
}

interface CreatedSandbox {
  sandboxID: string;
  envdAccessToken?: string;
  domain?: string | null;
}

/** Builds the argv for the requested language. No shell quoting needed: code is one argv entry. */
export function buildCommand(code: string, language: SandboxLanguage): { cmd: string; args: string[] } {
  if (language === 'python') return { cmd: 'python3', args: ['-c', code] };
  if (language === 'node') return { cmd: 'node', args: ['-e', code] };
  return { cmd: '/bin/bash', args: ['-c', code] };
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Parses a Connect protocol stream: repeated [flags:1][length:4 BE][json payload]. */
export function parseConnectStream(buf: Uint8Array): unknown[] {
  const out: unknown[] = [];
  const dec = new TextDecoder();
  let i = 0;
  while (i + 5 <= buf.length) {
    const len = new DataView(buf.buffer, buf.byteOffset + i + 1, 4).getUint32(0, false);
    const start = i + 5;
    if (start + len > buf.length) break;
    const text = dec.decode(buf.subarray(start, start + len));
    if (text) {
      try {
        out.push(JSON.parse(text));
      } catch {
        // skip malformed frame
      }
    }
    i = start + len;
  }
  return out;
}

export function encodeConnectRequest(message: unknown): Uint8Array {
  const body = new TextEncoder().encode(JSON.stringify(message));
  const frame = new Uint8Array(5 + body.length);
  new DataView(frame.buffer).setUint32(1, body.length, false);
  frame.set(body, 5);
  return frame;
}

export async function runInE2bSandbox(
  config: { apiKey?: string },
  input: SandboxRunInput,
  fetchImpl: FetchLike
): Promise<SandboxRunResult> {
  if (!config.apiKey) {
    return {
      status: 'not_configured',
      provider: 'e2b',
      missing: 'E2B_API_KEY',
      detail: 'Not configured: set E2B_API_KEY. No code was executed.',
    };
  }
  const started = Date.now();
  const timeoutSec = Math.min(Math.max(Math.floor(input.timeoutSec ?? 30), 1), 120);
  const apiKey: string = config.apiKey;
  let sandbox = null as CreatedSandbox | null;

  const attempt = async (): Promise<SandboxRunResult> => {
    const createRes = await fetchImpl(`${API}/sandboxes`, {
      method: 'POST',
      headers: { 'X-API-KEY': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ templateID: 'base', timeout: timeoutSec + 30 }),
    });
    if (!createRes.ok) {
      return { status: 'failed', provider: 'e2b', detail: `E2B create sandbox failed: HTTP ${createRes.status}` };
    }
    sandbox = (await createRes.json()) as CreatedSandbox;
    if (!sandbox.sandboxID) {
      return { status: 'failed', provider: 'e2b', detail: 'E2B create sandbox returned no sandboxID.' };
    }

    const domain = sandbox.domain || 'e2b.app';
    const envdUrl = `https://${ENVD_PORT}-${sandbox.sandboxID}.${domain}/process.Process/Start`;
    const { cmd, args } = buildCommand(input.code, input.language ?? 'bash');
    const headers: Record<string, string> = {
      'content-type': 'application/connect+json',
      'connect-protocol-version': '1',
      authorization: `Basic ${btoa('user:')}`,
    };
    if (sandbox.envdAccessToken) headers['x-access-token'] = sandbox.envdAccessToken;

    const runRes = await fetchImpl(envdUrl, {
      method: 'POST',
      headers,
      body: encodeConnectRequest({ process: { cmd, args, envs: {} }, stdin: false }) as unknown as BodyInit,
      signal: AbortSignal.timeout(timeoutSec * 1000),
    });
    if (!runRes.ok) {
      return {
        status: 'failed',
        provider: 'e2b',
        sandboxId: sandbox.sandboxID,
        detail: `E2B command start failed: HTTP ${runRes.status}`,
      };
    }

    let stdout = '';
    let stderr = '';
    let exitCode: number | null = null;
    let endError = '';
    const capped = await readCapped(runRes, MAX_STREAM_BYTES);
    if (capped.exceeded) {
      return {
        status: 'failed',
        provider: 'e2b',
        sandboxId: sandbox.sandboxID,
        detail: `E2B output exceeded ${MAX_STREAM_BYTES} bytes. The stream was aborted. Reduce the output of the command.`,
      };
    }
    for (const frame of parseConnectStream(capped.bytes)) {
      const ev = (frame as { event?: Record<string, any>; error?: { message?: string } }).event;
      const err = (frame as { error?: { message?: string } }).error;
      if (err?.message) endError = err.message;
      if (ev?.data?.stdout) stdout += fromBase64(ev.data.stdout);
      if (ev?.data?.stderr) stderr += fromBase64(ev.data.stderr);
      if (ev?.end) {
        exitCode = Number(ev.end.exitCode ?? 0);
        if (ev.end.error) endError = String(ev.end.error);
      }
    }
    if (exitCode === null) {
      return {
        status: 'failed',
        provider: 'e2b',
        sandboxId: sandbox.sandboxID,
        detail: `E2B stream ended without an exit event.${endError ? ' ' + endError : ''}`,
      };
    }
    return {
      status: 'executed',
      provider: 'e2b',
      sandboxId: sandbox.sandboxID,
      stdout: stdout.slice(0, MAX_OUTPUT),
      stderr: (stderr || endError).slice(0, MAX_OUTPUT),
      exitCode,
      durationMs: Date.now() - started,
      killed: false,
      detail: `Executed in real E2B sandbox ${sandbox.sandboxID}.`,
    };
  };

  let result: SandboxRunResult;
  try {
    result = await attempt();
  } catch (err) {
    result = {
      status: 'failed',
      provider: 'e2b',
      sandboxId: sandbox?.sandboxID,
      detail: `E2B request error: ${err instanceof Error ? err.message : 'unknown'}`,
    };
  }

  // Always kill the sandbox, even when the run failed.
  let killed = false;
  if (sandbox?.sandboxID) {
    try {
      const del = await fetchImpl(`${API}/sandboxes/${encodeURIComponent(sandbox.sandboxID)}`, {
        method: 'DELETE',
        headers: { 'X-API-KEY': apiKey },
      });
      killed = del.ok || del.status === 404;
    } catch {
      killed = false;
    }
  }
  if (result.status === 'executed') return { ...result, killed };
  if (result.status === 'failed') return { ...result, killed };
  return result;
}
