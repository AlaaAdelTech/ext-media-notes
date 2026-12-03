import { describe, expect, it } from 'vitest';
import { mxEmbedMarkdown, mxOpenUri, pathToFileUrl, pluginActionUri, withTimeFragment } from '../src/mx-uri';
import {
  DEFAULT_EXTENSIONS,
  extOf,
  formatTime,
  isExtensionAllowed,
  isHttpUrl,
  isWithinRoots,
  kindForSource,
  mimeForPath,
  parseTime,
  sanitizeFileName,
  titleFromSource,
} from '../src/paths';

describe('paths', () => {
  it('reads extensions from paths and URLs, ignoring query and fragment', () => {
    expect(extOf('/media/clip.MP4')).toBe('.mp4');
    expect(extOf('https://host/clip.webm?token=1#t=30')).toBe('.webm');
    expect(extOf('https://host/stream')).toBe('');
  });

  it('maps mime types and kinds', () => {
    expect(mimeForPath('/media/clip.mp4')).toBe('video/mp4');
    expect(mimeForPath('/media/unknown.bin')).toBe('application/octet-stream');
    expect(kindForSource('/media/clip.mkv', 'file')).toBe('video');
    expect(kindForSource('/media/audio.flac', 'file')).toBe('audio');
    expect(kindForSource('https://www.youtube.com/watch?v=abc', 'url')).toBe('video');
    expect(kindForSource('https://host/notes.txt', 'url')).toBe('file');
  });

  it('allows only children of an allowed root', () => {
    expect(isWithinRoots('/media/clip.mp4', ['/media'])).toBe(true);
    expect(isWithinRoots('/media', ['/media'])).toBe(true);
    expect(isWithinRoots('/mediaother/clip.mp4', ['/media'])).toBe(false);
    expect(isWithinRoots('/anything/clip.mp4', [])).toBe(true);
  });

  it('applies the extension allow-list with a built-in default', () => {
    expect(isExtensionAllowed('/media/clip.mp4', [])).toBe(true);
    expect(isExtensionAllowed('/media/notes.txt', [])).toBe(false);
    expect(isExtensionAllowed('/media/notes.txt', ['.txt'])).toBe(true);
    expect(DEFAULT_EXTENSIONS).toContain('.mp4');
  });

  it('parses and formats times', () => {
    expect(parseTime('')).toBe(0);
    expect(parseTime('95')).toBe(95);
    expect(parseTime('1:35')).toBe(95);
    expect(parseTime('1:02:03')).toBe(3723);
    expect(parseTime('1:2:3:4')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(formatTime(95)).toBe('1:35');
    expect(formatTime(3723)).toBe('1:02:03');
  });

  it('detects http urls', () => {
    expect(isHttpUrl('https://example.com/a.mp4')).toBe(true);
    expect(isHttpUrl('file:///a.mp4')).toBe(false);
    expect(isHttpUrl('/a.mp4')).toBe(false);
  });

  it('derives readable titles', () => {
    expect(titleFromSource('/media/lecture_01.mp4')).toBe('lecture 01');
    expect(titleFromSource('https://host/a%20b/clip.mp4?x=1')).toBe('clip');
    expect(titleFromSource('https://host/')).toBe('host');
  });

  it('sanitizes file names', () => {
    expect(sanitizeFileName('a/b:c*d?')).toBe('a b c d');
    expect(sanitizeFileName('   ')).toBe('Media');
  });
});

describe('mx-uri', () => {
  it('builds file urls for posix and windows paths', () => {
    expect(pathToFileUrl('/media/lecture 01.mp4')).toBe('file:///media/lecture%2001.mp4');
    expect(pathToFileUrl('C:\\media\\clip.mp4')).toBe('file:///C:/media/clip.mp4');
  });

  it('builds an mx-open deep link with an encoded url and start time', () => {
    const uri = mxOpenUri('/media/lecture 01.mp4', 'file', 95);
    expect(uri.startsWith('obsidian://mx-open?url=file%3A%2F%2F%2Fmedia%2Flecture%252001.mp4')).toBe(true);
    expect(decodeURIComponent(new URL(uri).searchParams.get('url') ?? '')).toBe('file:///media/lecture 01.mp4');
    expect(uri).toContain('&t=95');
    expect(uri).not.toContain('+');
    expect(mxOpenUri('https://host/a.mp4', 'url', null)).toBe('obsidian://mx-open?url=https%3A%2F%2Fhost%2Fa.mp4');
  });

  it('builds plugin action links and media extended embeds', () => {
    expect(pluginActionUri('reveal', '/media/clip.mp4')).toBe(
      'obsidian://extmedia?em-action=reveal&em-path=%2Fmedia%2Fclip.mp4',
    );
    expect(mxEmbedMarkdown('/media/clip.mp4', 'file', 95)).toBe('![](file:///media/clip.mp4#t=95)');
    expect(mxEmbedMarkdown('https://host/a.mp4', 'url', null)).toBe('![](https://host/a.mp4)');
    expect(withTimeFragment('http://127.0.0.1:1/m/t/f/x', 30)).toBe('http://127.0.0.1:1/m/t/f/x#t=30');
  });
});
