import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MediaServer, decodePathSegment, encodePathSegment, parseRange } from '../src/server';

const PAYLOAD = '0123456789ABCDEF';

let mediaRoot = '';
let outsideRoot = '';
let server: MediaServer;
let clipUrl = '';
let textUrl = '';
let outsideUrl = '';
let missingUrl = '';

beforeAll(async () => {
  mediaRoot = mkdtempSync(path.join(tmpdir(), 'ext-media-'));
  outsideRoot = mkdtempSync(path.join(tmpdir(), 'ext-media-outside-'));
  const clip = path.join(mediaRoot, 'clip.mp4');
  const text = path.join(mediaRoot, 'notes.txt');
  const outside = path.join(outsideRoot, 'other.mp4');
  writeFileSync(clip, PAYLOAD);
  writeFileSync(text, 'hello');
  writeFileSync(outside, 'outside');
  server = new MediaServer({ port: 0, token: 'secret', roots: [mediaRoot], extensions: [] });
  const port = await server.start();
  const base = `http://127.0.0.1:${port}/m/secret/f/`;
  clipUrl = base + encodePathSegment(clip);
  textUrl = base + encodePathSegment(text);
  outsideUrl = base + encodePathSegment(outside);
  missingUrl = base + encodePathSegment(path.join(mediaRoot, 'gone.mp4'));
});

afterAll(async () => {
  await server.stop();
  rmSync(mediaRoot, { recursive: true, force: true });
  rmSync(outsideRoot, { recursive: true, force: true });
});

function rangeHeader(value: string): Record<string, string> {
  return { Range: value };
}

describe('path segments', () => {
  it('round-trips unicode and spaced paths', () => {
    const subject = '/media/محاضرة 01 #2.mp4';
    expect(decodePathSegment(encodePathSegment(subject))).toBe(subject);
    expect(encodePathSegment(subject)).not.toContain('/');
  });
});

describe('parseRange', () => {
  it('handles the range shapes a media player sends', () => {
    expect(parseRange(undefined, 16)).toBeNull();
    expect(parseRange('bytes=0-0', 16)).toEqual({ start: 0, end: 0 });
    expect(parseRange('bytes=4-', 16)).toEqual({ start: 4, end: 15 });
    expect(parseRange('bytes=-4', 16)).toEqual({ start: 12, end: 15 });
    expect(parseRange('bytes=0-99', 16)).toEqual({ start: 0, end: 15 });
    expect(parseRange('bytes=16-20', 16)).toBe('invalid');
    expect(parseRange('bytes=-0', 16)).toBe('invalid');
    expect(parseRange('items=0-1', 16)).toBeNull();
  });
});

describe('MediaServer', () => {
  it('streams a whole file with range support advertised', async () => {
    const response = await fetch(clipUrl);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('video/mp4');
    expect(response.headers.get('accept-ranges')).toBe('bytes');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(await response.text()).toBe(PAYLOAD);
  });

  it('answers HEAD without a body', async () => {
    const response = await fetch(clipUrl, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe(String(PAYLOAD.length));
    expect(await response.text()).toBe('');
  });

  it('serves a byte range for seeking', async () => {
    const response = await fetch(clipUrl, { headers: rangeHeader('bytes=4-7') });
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 4-7/16');
    expect(await response.text()).toBe('4567');
  });

  it('serves a suffix range', async () => {
    const response = await fetch(clipUrl, { headers: rangeHeader('bytes=-4') });
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 12-15/16');
    expect(await response.text()).toBe('CDEF');
  });

  it('rejects an unsatisfiable range', async () => {
    const response = await fetch(clipUrl, { headers: rangeHeader('bytes=99-100') });
    expect(response.status).toBe(416);
    expect(response.headers.get('content-range')).toBe('bytes */16');
  });

  it('answers the CORS preflight', async () => {
    const response = await fetch(clipUrl, { method: 'OPTIONS' });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-headers')).toContain('Range');
  });

  it('rejects a wrong token', async () => {
    const response = await fetch(clipUrl.replace('/m/secret/', '/m/wrong/'));
    expect(response.status).toBe(401);
  });

  it('rejects paths outside the allowed roots', async () => {
    const response = await fetch(outsideUrl);
    expect(response.status).toBe(403);
  });

  it('rejects a type that is not in the allowed set', async () => {
    server.configure({ port: server.port, token: 'secret', roots: [mediaRoot], extensions: ['.mp4'] });
    const response = await fetch(textUrl);
    expect(response.status).toBe(415);
    server.configure({ port: server.port, token: 'secret', roots: [mediaRoot], extensions: ['.txt'] });
    expect((await fetch(textUrl)).status).toBe(200);
    server.configure({ port: server.port, token: 'secret', roots: [mediaRoot], extensions: [] });
  });

  it('reports a missing file', async () => {
    const response = await fetch(missingUrl);
    expect(response.status).toBe(404);
  });

  it('blocks non-read methods', async () => {
    const response = await fetch(clipUrl, { method: 'PUT', body: 'x' });
    expect(response.status).toBe(405);
  });

  it('stops listening on stop()', async () => {
    const port = server.port;
    await server.stop();
    expect(server.running).toBe(false);
    await expect(fetch(`http://127.0.0.1:${port}/m/secret/f/x`)).rejects.toThrow();
  });
});
