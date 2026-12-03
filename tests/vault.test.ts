import type { App } from 'obsidian';
import { describe, expect, it } from 'vitest';
import { FileSystemAdapter, TFolder, TFile } from './mocks/obsidian';

const { ensureFolder, vaultFileForAbsolutePath } = await import('../src/vault');

interface FakeVault {
  adapter: unknown;
  getRoot: () => TFolder;
  getAbstractFileByPath: (path: string) => unknown;
  createFolder: (path: string) => Promise<TFolder>;
}

function makeApp(): { app: App; map: Map<string, unknown>; created: string[]; root: TFolder } {
  const root = new TFolder('/');
  const map = new Map<string, unknown>([['/', root]]);
  const created: string[] = [];
  const vault: FakeVault = {
    adapter: new FileSystemAdapter(),
    getRoot: () => root,
    getAbstractFileByPath: (path) => map.get(path) ?? null,
    createFolder: async (path) => {
      const folder = new TFolder(path);
      map.set(path, folder);
      created.push(path);
      return folder;
    },
  };
  // Structural stand-in: the helpers under test only touch `app.vault`.
  return { app: { vault } as unknown as App, map, created, root };
}

describe('ensureFolder', () => {
  it('returns the root for empty input', async () => {
    const { app, root } = makeApp();
    expect(await ensureFolder(app, '')).toBe(root);
    expect(await ensureFolder(app, '/')).toBe(root);
    expect(await ensureFolder(app, '   ')).toBe(root);
  });

  it('creates every missing segment of a nested path', async () => {
    const { app, created, map } = makeApp();
    const folder = await ensureFolder(app, 'Media/Lectures/2026');
    expect(folder.path).toBe('Media/Lectures/2026');
    expect(created).toEqual(['Media', 'Media/Lectures', 'Media/Lectures/2026']);
    expect(map.get('Media/Lectures')).toBeInstanceOf(TFolder);
  });

  it('reuses existing folders instead of creating them twice', async () => {
    const { app, created } = makeApp();
    await ensureFolder(app, 'Media/Lectures');
    await ensureFolder(app, 'Media/Lectures');
    await ensureFolder(app, 'Media/Other');
    expect(created).toEqual(['Media', 'Media/Lectures', 'Media/Other']);
  });

  it('normalizes separators and redundant slashes', async () => {
    const { app, created } = makeApp();
    const folder = await ensureFolder(app, 'Media//Lectures/');
    expect(folder.path).toBe('Media/Lectures');
    expect(created).toEqual(['Media', 'Media/Lectures']);
  });

  it('stops at the last usable folder when a file blocks the path', async () => {
    const { app, map, created } = makeApp();
    map.set('Media', new TFile('Media'));
    expect((await ensureFolder(app, 'Media/Lectures')).path).toBe('/');
    expect(created).toEqual([]);
  });
});

describe('vaultFileForAbsolutePath', () => {
  it('finds vault files by their on-disk path and ignores the outside', async () => {
    const { app, map } = makeApp();
    const file = new TFile('notes/clip.mp4', new TFolder('notes'));
    map.set('notes/clip.mp4', file);
    expect(vaultFileForAbsolutePath(app, '/vault/notes/clip.mp4')).toBe(file);
    expect(vaultFileForAbsolutePath(app, '/vault/media/other.mp4')).toBeNull();
    expect(vaultFileForAbsolutePath(app, '/elsewhere/notes/clip.mp4')).toBeNull();
  });
});
