/**
 * Runtime stand-in for the `obsidian` package, which ships typings only.
 * Vitest aliases the bare `obsidian` specifier to this module (see vitest.config.ts),
 * so code under test can import Obsidian classes without the app.
 */

export class TFolder {
  constructor(public path: string) {}

  isRoot(): boolean {
    return this.path === '/';
  }
}

export class TFile {
  constructor(
    public path: string,
    public parent: TFolder | null = null,
  ) {}
}

export class FileSystemAdapter {
  constructor(private basePath = '/vault') {}

  getBasePath(): string {
    return this.basePath;
  }
}

export const Platform = { isDesktopApp: true };

/** Mirrors Obsidian's normalizePath for the shapes the plugin produces. */
export function normalizePath(value: string): string {
  const cleaned = value
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '');
  return cleaned.length === 0 ? '/' : cleaned;
}
