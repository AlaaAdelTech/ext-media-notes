import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'http';
import type { Socket } from 'net';
import * as path from 'path';
import { isExtensionAllowed, isWithinRoots, mimeForPath } from './paths';

export interface ServerConfig {
  port: number;
  token: string;
  /** absolute folders that may be streamed; empty = any path */
  roots: string[];
  /** allowed extensions; empty = built-in media set */
  extensions: string[];
}

export const STREAM_PATH = '/m';

export function encodePathSegment(absPath: string): string {
  return Buffer.from(absPath, 'utf8').toString('base64url');
}

export function decodePathSegment(segment: string): string {
  return Buffer.from(segment, 'base64url').toString('utf8');
}

export interface ByteRange {
  start: number;
  end: number;
}

/** Single-range parser. Returns null for "no range", 'invalid' for an unsatisfiable range. */
export function parseRange(header: string | undefined, size: number): ByteRange | null | 'invalid' {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart = '', rawEnd = ''] = match;
  if (rawStart === '' && rawEnd === '') return 'invalid';
  if (rawStart === '') {
    const suffixLength = Number(rawEnd);
    if (suffixLength <= 0) return 'invalid';
    const start = Math.max(0, size - suffixLength);
    return { start, end: size - 1 };
  }
  const start = Number(rawStart);
  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return 'invalid';
  return { start, end };
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Content-Type',
  'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
  'Cross-Origin-Resource-Policy': 'cross-origin',
  'Timing-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff',
  'Accept-Ranges': 'bytes',
  'Cache-Control': 'no-store',
};

/**
 * Loopback HTTP server that streams files from outside the vault.
 * Range requests are supported so media players can seek without buffering the whole file.
 */
export class MediaServer {
  private server: Server | null = null;
  private boundPort = 0;
  private readonly sockets = new Set<Socket>();

  constructor(private config: ServerConfig) {}

  get running(): boolean {
    return this.server !== null;
  }

  get port(): number {
    return this.boundPort;
  }

  get token(): string {
    return this.config.token;
  }

  configure(config: ServerConfig): void {
    this.config = config;
  }

  /** Loopback URL for an absolute path; the token is part of the path. */
  urlFor(absPath: string): string {
    return `http://127.0.0.1:${this.boundPort}${STREAM_PATH}/${this.config.token}/f/${encodePathSegment(path.resolve(absPath))}`;
  }

  start(): Promise<number> {
    if (this.server) return Promise.resolve(this.boundPort);
    const { promise, resolve, reject } = Promise.withResolvers<number>();
    const server = createServer((request, response) => {
      void this.handle(request, response);
    });
    server.on('connection', (socket) => {
      this.sockets.add(socket);
      socket.on('close', () => this.sockets.delete(socket));
    });
    const onError = (error: Error) => {
      server.close();
      this.server = null;
      reject(error);
    };
    server.once('error', onError);
    server.keepAliveTimeout = 5000;
    server.listen(this.config.port, '127.0.0.1', () => {
      server.off('error', onError);
      server.on('error', () => undefined);
      const address = server.address();
      this.boundPort = typeof address === 'object' && address ? address.port : this.config.port;
      this.server = server;
      resolve(this.boundPort);
    });
    return promise;
  }

  stop(): Promise<void> {
    const server = this.server;
    this.server = null;
    for (const socket of this.sockets) socket.destroy();
    this.sockets.clear();
    if (!server) return Promise.resolve();
    const { promise, resolve } = Promise.withResolvers<void>();
    server.close(() => resolve());
    return promise;
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    try {
      if (request.method === 'OPTIONS') {
        response.writeHead(204, CORS_HEADERS);
        response.end();
        return;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        this.fail(response, 405, 'Method not allowed');
        return;
      }
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      const segments = url.pathname.split('/').filter((segment) => segment.length > 0);
      const [, tokenSegment, kindSegment, encodedPath] = segments;
      if (tokenSegment !== this.config.token) {
        this.fail(response, 401, 'Invalid token');
        return;
      }
      if (kindSegment !== 'f' || !encodedPath) {
        this.fail(response, 404, 'Not found');
        return;
      }
      let provider: string;
      try {
        provider = decodePathSegment(encodedPath);
      } catch {
        this.fail(response, 400, 'Bad path encoding');
        return;
      }
      provider = path.resolve(provider);
      if (!path.isAbsolute(provider)) {
        this.fail(response, 400, 'Path must be absolute');
        return;
      }
      if (!isWithinRoots(provider, this.config.roots)) {
        this.fail(response, 403, 'Path is outside the allowed folders');
        return;
      }
      if (!isExtensionAllowed(provider, this.config.extensions)) {
        this.fail(response, 415, 'File type is not allowed');
        return;
      }
      let size: number;
      try {
        const stats = await stat(provider);
        if (!stats.isFile()) {
          this.fail(response, 404, 'Not a file');
          return;
        }
        size = stats.size;
      } catch {
        this.fail(response, 404, 'File not found');
        return;
      }
      const range = parseRange(request.headers.range, size);
      if (range === 'invalid') {
        response.writeHead(416, { ...CORS_HEADERS, 'Content-Range': `bytes */${size}` });
        response.end();
        return;
      }
      const start = range ? range.start : 0;
      const end = range ? range.end : Math.max(0, size - 1);
      const length = size === 0 ? 0 : end - start + 1;
      const headers: Record<string, string> = {
        ...CORS_HEADERS,
        'Content-Type': mimeForPath(provider),
        'Content-Length': String(length),
      };
      if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      response.writeHead(range ? 206 : 200, headers);
      if (request.method === 'HEAD' || length === 0) {
        response.end();
        return;
      }
      const stream = createReadStream(provider, { start, end });
      stream.on('error', () => {
        response.destroy();
      });
      request.on('close', () => stream.destroy());
      stream.pipe(response);
    } catch {
      if (!response.headersSent) this.fail(response, 500, 'Streaming failed');
      else response.destroy();
    }
  }

  private fail(response: ServerResponse, status: number, message: string): void {
    const body = `${message}\n`;
    response.writeHead(status, { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(body);
  }
}
