import * as path from 'path';
import type { MediaKind } from './settings';

export const MEDIA_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.ogv': 'video/ogg',
  '.ts': 'video/mp2t',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.srt': 'application/x-subrip',
  '.vtt': 'text/vtt',
};

export const DEFAULT_EXTENSIONS: string[] = Object.keys(MEDIA_MIME);

const VIDEO_EXT = ['.mp4', '.m4v', '.mkv', '.webm', '.mov', '.avi', '.ogv', '.ts'];
const AUDIO_EXT = ['.mp3', '.m4a', '.aac', '.wav', '.flac', '.ogg', '.oga', '.opus'];
const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp', '.svg'];

/** Extension of a path or URL, lowercased, query/fragment stripped. Returns '' when there is none. */
export function extOf(value: string): string {
  const withoutQuery = value.split('#')[0]?.split('?')[0] ?? '';
  const ext = path.extname(withoutQuery);
  return ext.toLowerCase();
}

export function mimeForPath(value: string): string {
  return MEDIA_MIME[extOf(value)] ?? 'application/octet-stream';
}

export function kindForPath(value: string): MediaKind {
  const ext = extOf(value);
  if (VIDEO_EXT.includes(ext)) return 'video';
  if (AUDIO_EXT.includes(ext)) return 'audio';
  if (IMAGE_EXT.includes(ext)) return 'image';
  if (ext === '.pdf') return 'pdf';
  return 'file';
}

/** How a hosted web page is handled: played in-app by Media Extended, or carried as a link. */
export type HostedSite = 'embed' | 'browser';

/** Platform pages Media Extended can play in-app. Sub-domains of an entry match as well. */
const EMBED_PLATFORMS = [
  'youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'vimeo.com',
  'bilibili.com',
  'coursera.org',
  'nicovideo.jp',
];

/**
 * Recognised learning/media sites that cannot be embedded (login, DRM or an unsupported
 * extractor): their notes get a plain link that opens in the browser instead of a dead player.
 */
const BROWSER_PLATFORMS = [
  'udemy.com',
  'udemy.com.eg',
  'edx.org',
  'khanacademy.org',
  'udacity.com',
  'skillshare.com',
  'pluralsight.com',
  'brilliant.org',
  'datacamp.com',
  'codecademy.com',
  'futurelearn.com',
  'open.edu',
  'alison.com',
  'simplilearn.com',
  'greatlearning.in',
  'masterclass.com',
  'openclassrooms.com',
  'stepik.org',
  'nptel.ac.in',
  'swayam.gov.in',
  'ocw.mit.edu',
  'ted.com',
  'dailymotion.com',
  'twitch.tv',
  'rumble.com',
  'odysee.com',
  'rutube.ru',
  'archive.org',
  'soundcloud.com',
  'mixcloud.com',
  'almentor.net',
  'rwaq.org',
  'edraak.org',
  'nagwa.com',
  'maharatech.gov.eg',
  'academy.hsoub.com',
];

export function matchesPlatform(host: string, platform: string): boolean {
  return host === platform || host.endsWith(`.${platform}`);
}

/** Hostname of an absolute URL, lower-cased; null when the value is not a URL. */
export function hostOf(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Hosted-site handling for a URL, or null when it is a direct media URL. */
export function hostedSiteOf(value: string): HostedSite | null {
  const host = hostOf(value);
  if (!host) return null;
  if (EMBED_PLATFORMS.some((platform) => matchesPlatform(host, platform))) return 'embed';
  if (BROWSER_PLATFORMS.some((platform) => matchesPlatform(host, platform))) return 'browser';
  return null;
}

/** Both lists, so the settings UI never drifts from the classifier. */
export const HOSTED_PLATFORMS: { embed: string[]; browser: string[] } = {
  embed: EMBED_PLATFORMS,
  browser: BROWSER_PLATFORMS,
};

/** Kind for a URL: extension based, with a fallback for known hosting services. */
export function kindForUrl(value: string): MediaKind {
  const byExt = kindForPath(value);
  if (byExt !== 'file') return byExt;
  return hostedSiteOf(value) ? 'video' : 'file';
}

export function kindForSource(source: string, sourceType: 'file' | 'url'): MediaKind {
  return sourceType === 'url' ? kindForUrl(source) : kindForPath(source);
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/** true when `absPath` is a file inside one of `roots` (roots empty ⇒ everything allowed). */
export function isWithinRoots(absPath: string, roots: string[]): boolean {
  if (roots.length === 0) return true;
  let resolved: string;
  try {
    resolved = path.resolve(absPath);
  } catch {
    return false;
  }
  return roots.some((root) => {
    let normalized: string;
    try {
      normalized = path.resolve(root);
    } catch {
      return false;
    }
    if (resolved === normalized) return true;
    return resolved.startsWith(normalized.endsWith(path.sep) ? normalized : normalized + path.sep);
  });
}

export function isExtensionAllowed(absPath: string, allowed: string[]): boolean {
  const list = allowed.length > 0 ? allowed : DEFAULT_EXTENSIONS;
  return list.includes(extOf(absPath));
}

/** '95' | '1:35' | '1:02:03' → seconds; null when the input is not a time. */
export function parseTime(input: string): number | null {
  const raw = input.trim();
  if (!raw) return 0;
  if (/^\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
  const parts = raw.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  let total = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    total = total * 60 + Number(part);
  }
  return total;
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}

/** Basename without extension, for a path or a URL. */
export function baseName(value: string): string {
  const withoutQuery = value.split('#')[0]?.split('?')[0] ?? '';
  const trimmed = withoutQuery.replace(/[\\/]+$/, '');
  const last = trimmed.split(/[\\/]/).pop() ?? '';
  let name = last;
  try {
    name = decodeURIComponent(last);
  } catch {
    name = last;
  }
  const ext = path.extname(name);
  return ext ? name.slice(0, -ext.length) : name;
}

export function titleFromSource(source: string): string {
  const base = baseName(source).replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return base || 'Media';
}

/** Removes characters Obsidian rejects in file names. */
export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|#^[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/, '');
  return cleaned || 'Media';
}
