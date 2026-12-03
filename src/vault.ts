import type { App } from 'obsidian';
import { FileSystemAdapter, Platform, TFile, TFolder, normalizePath } from 'obsidian';
import { DEFAULT_EXTENSIONS, kindForPath, mimeForPath } from './paths';
import type { MediaKind } from './settings';

export function isDesktop(): boolean {
  return Platform.isDesktopApp;
}

/** Absolute path of the vault folder, when the adapter exposes one. */
export function vaultBasePath(app: App): string | null {
  const adapter = app.vault.adapter;
  if (adapter instanceof FileSystemAdapter) return adapter.getBasePath();
  return null;
}

/**
 * Folder at `folderPath`, creating missing parents: a note must never silently land in the
 * vault root because the requested folder did not exist yet.
 */
export async function ensureFolder(app: App, folderPath: string): Promise<TFolder> {
  const normalized = normalizePath((folderPath ?? '').trim());
  if (!normalized || normalized === '/') return app.vault.getRoot();
  const existing = app.vault.getAbstractFileByPath(normalized);
  if (existing instanceof TFolder) return existing;
  if (existing instanceof TFile) return existing.parent ?? app.vault.getRoot();
  let current = app.vault.getRoot();
  for (const segment of normalized.split('/').filter((part) => part.length > 0)) {
    const path = current.isRoot() ? segment : `${current.path}/${segment}`;
    const next = app.vault.getAbstractFileByPath(path);
    if (next instanceof TFolder) {
      current = next;
      continue;
    }
    if (next instanceof TFile) return current;
    current = await app.vault.createFolder(path);
  }
  return current;
}

export function childNames(app: App, folder: TFolder): string[] {
  return app.vault.getFiles().filter((file) => file.parent?.path === folder.path).map((file) => file.basename);
}

export function mimeLabelForPath(absPath: string): string {
  return mimeForPath(absPath);
}

export function defaultExtensions(): string[] {
  return DEFAULT_EXTENSIONS;
}

export function kindOfPath(absPath: string): MediaKind {
  return kindForPath(absPath);
}

/** Vault file whose on-disk path equals `absPath`, if any (then no server is needed). */
export function vaultFileForAbsolutePath(app: App, absPath: string): TFile | null {
  const base = vaultBasePath(app);
  if (!base) return null;
  const prefix = base.endsWith('/') ? base : `${base}/`;
  if (!absPath.startsWith(prefix)) return null;
  const relative = normalizePath(absPath.slice(prefix.length));
  const file = app.vault.getAbstractFileByPath(relative);
  return file instanceof TFile ? file : null;
}
