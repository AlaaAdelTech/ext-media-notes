import { randomBytes } from 'crypto';
import { DEFAULT_PLAYER, SYSTEM_PLAYER, type ExternalPlayer } from './players';
import {
  DEFAULT_NOTE_TEMPLATE,
  DEFAULT_TEMPLATES,
  templatesFromLegacy,
  type NoteTemplate,
} from './templates';

export type Lang = 'ar' | 'en';
export type EmbedMode = 'player' | 'media-extended' | 'html';
/** Where account/site pages open: an Obsidian window (shares the vault session) or the system browser. */
export type SiteOpenMode = 'app' | 'external';
export type SourceType = 'file' | 'url';
export type MediaKind = 'video' | 'audio' | 'image' | 'pdf' | 'file';

export const DEFAULT_PORT = 45789;

export interface PluginSettings {
  language: Lang;
  /** start the loopback streaming server when the plugin loads */
  serverEnabled: boolean;
  serverPort: number;
  /** shared secret in the stream URL; regenerating it never breaks existing notes */
  serverToken: string;
  /** absolute folders that may be streamed; empty = any path with an allowed extension */
  roots: string[];
  /** file extensions that may be streamed, e.g. [".mp4"]; empty = built-in media set */
  allowedExtensions: string[];
  /** vault-relative folder new notes go to when the command palette is used */
  defaultFolder: string;
  noteNamePattern: string;
  /** named templates; one is picked per note and the default is preselected */
  templates: NoteTemplate[];
  defaultTemplateId: string;
  /** external players offered for the opened file; the default one is launched from the note card */
  players: ExternalPlayer[];
  defaultPlayerId: string;
  embedMode: EmbedMode;
  openAfterCreate: boolean;
  /** open created notes in a new tab; off reuses the current tab instead of piling up tabs */
  openInNewTab: boolean;
  /** where site/account pages open */
  siteOpenMode: SiteOpenMode;
  /** add the picked file's folder to `roots` automatically */
  autoAllowFolder: boolean;
  folderIndexEnabled: boolean;
  folderIndexName: string;
  /** player height in px, 0 = automatic */
  blockHeight: number;
  mediaExtendedEnabled: boolean;
  defaultTags: string[];
}

export const DEFAULT_SETTINGS: PluginSettings = {
  language: 'en',
  serverEnabled: true,
  serverPort: DEFAULT_PORT,
  serverToken: '',
  roots: [],
  allowedExtensions: [],
  defaultFolder: '',
  noteNamePattern: '{{title}}',
  templates: DEFAULT_TEMPLATES,
  defaultTemplateId: DEFAULT_NOTE_TEMPLATE.id,
  players: [DEFAULT_PLAYER, SYSTEM_PLAYER],
  defaultPlayerId: DEFAULT_PLAYER.id,
  embedMode: 'media-extended',
  openAfterCreate: true,
  openInNewTab: false,
  siteOpenMode: 'app',
  autoAllowFolder: true,
  folderIndexEnabled: false,
  folderIndexName: '_media-index',
  blockHeight: 0,
  mediaExtendedEnabled: true,
  defaultTags: [],
};

export function generateToken(): string {
  return randomBytes(24).toString('base64url');
}

function asBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function asStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function asPort(value: unknown, fallback: number): number {
  return asIntInRange(value, fallback, 1024, 65535);
}

function asIntInRange(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

function asEmbedMode(value: unknown, fallback: EmbedMode): EmbedMode {
  return value === 'player' || value === 'media-extended' || value === 'html' ? value : fallback;
}

function asLang(value: unknown, fallback: Lang): Lang {
  return value === 'ar' || value === 'en' ? value : fallback;
}

function asSiteOpenMode(value: unknown, fallback: SiteOpenMode): SiteOpenMode {
  return value === 'app' || value === 'external' ? value : fallback;
}

function asTemplates(value: unknown, fallback: NoteTemplate[]): NoteTemplate[] {
  if (!Array.isArray(value)) return fallback;
  const templates: NoteTemplate[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const raw = entry as Partial<Record<keyof NoteTemplate, unknown>>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const body = typeof raw.body === 'string' ? raw.body : '';
    if (id.length === 0 || body.trim().length === 0) continue;
    if (templates.some((template) => template.id === id)) continue;
    templates.push({ id, name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id, body });
  }
  return templates.length > 0 ? templates : fallback;
}

function asArgs(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === 'string');
  if (typeof value === 'string') return value.split(/\s+/).filter((entry) => entry.length > 0);
  return [];
}

function asPlayers(value: unknown, fallback: ExternalPlayer[]): ExternalPlayer[] {
  if (!Array.isArray(value)) return fallback;
  const players: ExternalPlayer[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const raw = entry as Partial<Record<keyof ExternalPlayer, unknown>>;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const command = typeof raw.command === 'string' ? raw.command.trim() : '';
    if (id.length === 0 || command.length === 0) continue;
    if (players.some((player) => player.id === id)) continue;
    players.push({
      id,
      label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : command,
      command,
      args: asArgs(raw.args),
    });
  }
  return players.length > 0 ? players : fallback;
}

/** Tolerant load: unknown/partial data must never break the plugin. */
export function mergeSettings(raw: unknown): PluginSettings {
  const data = (raw ?? {}) as Partial<Record<keyof PluginSettings | 'noteTemplate', unknown>>;
  const settings: PluginSettings = {
    language: asLang(data.language, DEFAULT_SETTINGS.language),
    serverEnabled: asBool(data.serverEnabled, DEFAULT_SETTINGS.serverEnabled),
    serverPort: asPort(data.serverPort, DEFAULT_SETTINGS.serverPort),
    serverToken: asString(data.serverToken, DEFAULT_SETTINGS.serverToken),
    roots: asStringArray(data.roots, DEFAULT_SETTINGS.roots),
    allowedExtensions: asStringArray(data.allowedExtensions, DEFAULT_SETTINGS.allowedExtensions),
    defaultFolder: asString(data.defaultFolder, DEFAULT_SETTINGS.defaultFolder),
    noteNamePattern: asString(data.noteNamePattern, DEFAULT_SETTINGS.noteNamePattern),
    templates: asTemplates(data.templates, templatesFromLegacy(data.noteTemplate)),
    defaultTemplateId: asString(data.defaultTemplateId, DEFAULT_SETTINGS.defaultTemplateId),
    players: asPlayers(data.players, DEFAULT_SETTINGS.players),
    defaultPlayerId: asString(data.defaultPlayerId, DEFAULT_SETTINGS.defaultPlayerId),
    embedMode: asEmbedMode(data.embedMode, DEFAULT_SETTINGS.embedMode),
    openAfterCreate: asBool(data.openAfterCreate, DEFAULT_SETTINGS.openAfterCreate),
    openInNewTab: asBool(data.openInNewTab, DEFAULT_SETTINGS.openInNewTab),
    siteOpenMode: asSiteOpenMode(data.siteOpenMode, DEFAULT_SETTINGS.siteOpenMode),
    autoAllowFolder: asBool(data.autoAllowFolder, DEFAULT_SETTINGS.autoAllowFolder),
    folderIndexEnabled: asBool(data.folderIndexEnabled, DEFAULT_SETTINGS.folderIndexEnabled),
    folderIndexName: asString(data.folderIndexName, DEFAULT_SETTINGS.folderIndexName),
    blockHeight: asIntInRange(data.blockHeight, DEFAULT_SETTINGS.blockHeight, 0, 2160),
    mediaExtendedEnabled: asBool(data.mediaExtendedEnabled, DEFAULT_SETTINGS.mediaExtendedEnabled),
    defaultTags: asStringArray(data.defaultTags, DEFAULT_SETTINGS.defaultTags),
  };
  if (!settings.noteNamePattern.trim()) settings.noteNamePattern = DEFAULT_SETTINGS.noteNamePattern;
  if (!settings.templates.some((template) => template.id === settings.defaultTemplateId)) {
    settings.defaultTemplateId = settings.templates[0]?.id ?? DEFAULT_SETTINGS.defaultTemplateId;
  }
  if (!settings.players.some((player) => player.id === settings.defaultPlayerId)) {
    settings.defaultPlayerId = settings.players[0]?.id ?? DEFAULT_SETTINGS.defaultPlayerId;
  }
  return settings;
}
