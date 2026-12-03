import { currentLang, t, type Lang } from './i18n';
import { mxEmbedMarkdown, pluginActionUri } from './mx-uri';
import { formatTime, parseTime, sanitizeFileName, type HostedSite } from './paths';
import type { EmbedMode, MediaKind, SourceType } from './settings';

export const MEDIA_BLOCK_LANG = 'extmedia';

export interface NoteBuildContext {
  title: string;
  source: string;
  sourceType: SourceType;
  kind: MediaKind;
  start: number | null;
  tags: string[];
  /** 'YYYY-MM-DD HH:mm' */
  created: string;
  template: string;
  embedMode: EmbedMode;
  /** stream URL resolved now (loopback URL for local files); stored only by the html mode */
  streamUrl: string | null;
  mxUri: string | null;
  blockHeight: number;
  /** Platform pages are only embedded when Media Extended can actually play them. */
  hostedSite?: HostedSite | null;
  /** recorded in the frontmatter so notes stay traceable to their template */
  templateName?: string;
}

export interface PlayerBlock {
  src: string;
  kind?: MediaKind;
  title?: string;
  start?: number;
  height?: number;
}

export function isMediaKind(value: string): value is MediaKind {
  return value === 'video' || value === 'audio' || value === 'image' || value === 'pdf' || value === 'file';
}

/** Value of a `key: value` line inside the media block; quoted when it would be ambiguous. */
export function inlineValue(value: string): string {
  const single = value.replace(/\r?\n/g, ' ').trim();
  const plain = single === value && single.length > 0 && !single.includes('#') && !single.includes('"');
  if (plain && /^[^\s].*[^\s]$|^[^\s]$/.test(single)) return single;
  return `"${single.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function parseInlineValue(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return trimmed;
}

export function playerBlock(context: NoteBuildContext): string {
  const lines = [`src: ${inlineValue(context.source)}`, `kind: ${context.kind}`];
  if (context.title) lines.push(`title: ${inlineValue(context.title)}`);
  if (context.start) lines.push(`start: ${Math.floor(context.start)}`);
  if (context.blockHeight > 0) lines.push(`height: ${Math.floor(context.blockHeight)}`);
  return ['```' + MEDIA_BLOCK_LANG, ...lines, '```'].join('\n');
}

export function parsePlayerBlock(source: string): PlayerBlock {
  const block: PlayerBlock = { src: '' };
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf(':');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = parseInlineValue(line.slice(separator + 1));
    if (!value) continue;
    if (key === 'src') block.src = value;
    else if (key === 'kind') {
      if (isMediaKind(value)) block.kind = value;
    } else if (key === 'title') block.title = value;
    else if (key === 'start') {
      const seconds = parseTime(value);
      if (seconds !== null) block.start = seconds;
    } else if (key === 'height') {
      const height = Number(value);
      if (Number.isFinite(height) && height > 0) block.height = height;
    }
  }
  return block;
}

export function htmlEmbed(context: NoteBuildContext): string {
  if (!context.streamUrl) return playerBlock(context);
  const attributes = context.kind === 'audio' ? 'controls' : 'controls playsinline';
  return `<video ${attributes} src="${context.streamUrl}" style="width:100%"></video>`;
}

export function linksBlock(context: NoteBuildContext): string {
  const lines: string[] = [];
  if (context.mxUri) lines.push(`- 🎬 [${t('player.openMx')}](${context.mxUri})`);
  if (context.sourceType === 'file') {
    lines.push(`- ▶️ [${t('player.openExternal')}](${pluginActionUri('open', context.source)})`);
    lines.push(`- 📁 [${t('player.reveal')}](${pluginActionUri('reveal', context.source)})`);
  } else {
    lines.push(`- 🌐 [${context.source}](${context.source})`);
  }
  return `## ${t('note.links')}\n\n${lines.join('\n')}`;
}

export function renderBody(context: NoteBuildContext): string {
  const vars = noteVars(context);
  const body = applyTemplate(context.template, vars);
  return body.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** Parses the `YYYY-MM-DD HH:mm` stamp the plugin writes into `created`. */
function parseCreated(created: string): Date | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(created.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), Number(hour ?? 0), Number(minute ?? 0));
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatWith(date: Date, options: Intl.DateTimeFormatOptions, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return '';
  }
}

/** `DD-MM-YYYY` in the Umm al-Qura Hijri calendar, or '' when Intl lacks the calendar. */
function hijriDate(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
    const day = get('day');
    const month = get('month');
    const year = get('year').replace(/\D/g, '');
    return day.length > 0 && month.length > 0 && year.length > 0 ? `${day}-${month}-${year}` : '';
  } catch {
    return '';
  }
}

/** Date placeholders for templates: Gregorian and Umm al-Qura Hijri, in the UI language. */
export function dateVars(created: string, lang: Lang): Record<string, string> {
  const date = parseCreated(created);
  if (!date) return { day: '', dayName: '', gregMonth: '', hijriDate: '', hijriMonth: '' };
  const locale = lang === 'ar' ? 'ar' : 'en';
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    day: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    dayName: formatWith(date, { weekday: 'long' }, locale),
    gregMonth: formatWith(date, { month: 'long' }, locale),
    hijriDate: hijriDate(date),
    hijriMonth: formatWith(date, { month: 'long' }, `${locale}-u-ca-islamic-umalqura`),
  };
}

export function noteVars(context: NoteBuildContext): Record<string, string> {
  const embed =
    context.embedMode === 'media-extended'
      ? context.hostedSite === 'browser'
        ? `[${context.title || context.source}](${context.source})`
        : mxEmbedMarkdown(context.source, context.sourceType, context.start)
      : context.embedMode === 'html'
        ? htmlEmbed(context)
        : playerBlock(context);
  return {
    title: context.title,
    src: context.source,
    sourceType: context.sourceType,
    kind: context.kind,
    hostedSite: context.hostedSite ?? '',
    start: context.start ? formatTime(context.start) : '',
    date: context.created,
    ...dateVars(context.created, currentLang()),
    tags: context.tags.map((tag) => `#${tag}`).join(' '),
    player: embed,
    links: linksBlock(context),
    streamUrl: context.streamUrl ?? '',
    mxUri: context.mxUri ?? '',
    fileName: sanitizeFileName(context.title),
  };
}

export function applyTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => vars[key] ?? match);
}

function yamlScalar(value: string | number): string {
  if (typeof value === 'number') return String(value);
  const plain = /^[A-Za-z\u0600-\u06FF][\w\u0600-\u06FF ./@+-]*$/.test(value);
  if (plain && value.length > 0) return value;
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ')}"`;
}

export function buildFrontmatter(entries: Record<string, string | number | string[] | null | undefined>): string {
  const lines = ['---'];
  for (const [key, value] of Object.entries(entries)) {
    if (value === null || value === undefined || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      lines.push(`${key}: [${value.map((entry) => yamlScalar(entry)).join(', ')}]`);
      continue;
    }
    lines.push(`${key}: ${yamlScalar(value)}`);
  }
  lines.push('---');
  return lines.join('\n');
}

export function renderNote(context: NoteBuildContext): string {
  const frontmatter = buildFrontmatter({
    title: context.title,
    'media-kind': context.kind,
    'media-source-type': context.sourceType,
    'media-src': context.source,
    'media-extended': context.sourceType === 'file' || context.kind === 'video' ? 'true' : null,
    'media-start': context.start && context.start > 0 ? Math.floor(context.start) : null,
    'media-template': context.templateName ?? null,
    created: context.created,
    tags: context.tags,
  });
  return `${frontmatter}\n\n${renderBody(context)}\n`;
}

export function noteNameFromPattern(pattern: string, vars: Record<string, string>): string {
  const name = applyTemplate(pattern, vars);
  return sanitizeFileName(name) || 'Media';
}

/** 'Lecture', 'Lecture 2', 'Lecture 3', … */
export function uniqueNoteName(existing: string[], base: string): string {
  const taken = new Set(existing.map((name) => name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let index = 2; index < 1000; index++) {
    const candidate = `${base} ${index}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} ${Date.now()}`;
}

/** Inserts `link` under `## heading`, creating the heading when missing. Idempotent. */
export function appendIndexEntry(content: string, heading: string, link: string): string {
  const entry = `- ${link}`;
  const lines = content.length > 0 ? content.split(/\r?\n/) : [];
  if (lines.some((line) => line.trim() === entry)) return content;
  const headingLine = `## ${heading}`;
  const headingIndex = lines.findIndex((line) => line.trim() === headingLine);
  if (headingIndex === -1) {
    const base = lines.join('\n').replace(/\s+$/, '');
    const prefix = base.length > 0 ? `${base}\n\n` : '';
    return `${prefix}${headingLine}\n\n${entry}\n`;
  }
  let insertAt = headingIndex + 1;
  while (insertAt < lines.length && lines[insertAt]?.trim() === '') insertAt++;
  lines.splice(insertAt, 0, entry);
  return `${lines.join('\n').replace(/\s+$/, '')}\n`;
}
