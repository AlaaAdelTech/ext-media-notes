/**
 * URIs this plugin hands to Obsidian / Media Extended.
 * Kept free of Obsidian imports so it can be unit tested.
 */

/** file:// URL for an absolute path (handles Windows drive letters). */
export function pathToFileUrl(absPath: string): string {
  const slashed = absPath.trim().replace(/\\/g, '/');
  const rooted = slashed.startsWith('/') ? slashed : `/${slashed}`;
  const encoded = rooted
    .split('/')
    .map((segment, index) => (index === 1 && /^[A-Za-z]:$/.test(segment) ? segment : encodeURIComponent(segment)))
    .join('/');
  return `file://${encoded}`;
}

/** Media source as a URI Media Extended understands (http/https/file). */
export function sourceToUri(source: string, sourceType: 'file' | 'url'): string {
  return sourceType === 'file' ? pathToFileUrl(source) : source;
}

/**
 * obsidian://mx-open deep link handled by Media Extended v4.
 * Values are encoded with encodeURIComponent (never `+`), so paths with spaces survive
 * Obsidian's query parsing.
 */
export function mxOpenUri(source: string, sourceType: 'file' | 'url', start?: number | null): string {
  const parts = [`url=${encodeURIComponent(sourceToUri(source, sourceType))}`];
  if (start && start > 0) parts.push(`t=${Math.floor(start)}`);
  return `obsidian://mx-open?${parts.join('&')}`;
}

/**
 * obsidian://extmedia deep link handled by this plugin (open/reveal actions).
 * `action` is reserved by Obsidian — it rewrites that key with the protocol id — hence `em-action`.
 */
export function pluginActionUri(action: 'open' | 'reveal', absPath: string): string {
  return `obsidian://extmedia?em-action=${encodeURIComponent(action)}&em-path=${encodeURIComponent(absPath)}`;
}

/** Media Extended embed syntax: ![](url#t=90). */
export function mxEmbedMarkdown(source: string, sourceType: 'file' | 'url', start?: number | null): string {
  const uri = sourceToUri(source, sourceType);
  const fragment = start && start > 0 ? `#t=${Math.floor(start)}` : '';
  return `![](${uri}${fragment})`;
}

/** Time fragment appended to a media element source. */
export function withTimeFragment(url: string, start?: number | null): string {
  if (!start || start <= 0) return url;
  const separator = url.includes('#') ? '&' : '#';
  return `${url}${separator}t=${Math.floor(start)}`;
}
