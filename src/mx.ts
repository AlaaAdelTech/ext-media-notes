import { spawn } from 'child_process';
import type { ChildProcess } from 'child_process';
import type { App } from 'obsidian';
import { requireApiVersion } from 'obsidian';
import { SYSTEM_PLAYER_ID, expandArgs, type ExternalPlayer } from './players';
import type { SiteOpenMode } from './settings';

interface ElectronShell {
  openPath(target: string): Promise<string>;
  showItemInFolder(target: string): void;
  openExternal(url: string): Promise<void>;
}

function electronModule(): { shell?: ElectronShell } | null {
  try {
    // Available in Obsidian's renderer (desktop only).
    return require('electron') as { shell?: ElectronShell };
  } catch {
    return null;
  }
}

export function hasElectronShell(): boolean {
  return Boolean(electronModule()?.shell);
}

interface PluginManagerLike {
  getPlugin?(id: string): unknown;
  plugins?: Record<string, unknown>;
}

/** Media Extended presence + version, without touching its internals. */
export function mediaExtendedInfo(app: App): { enabled: boolean; version: string | null } {
  // Obsidian's plugin manager is undocumented, so the cast is the boundary here.
  const host = app as unknown as { plugins?: PluginManagerLike };
  const manager = host.plugins;
  const instance = (manager?.getPlugin?.('media-extended') ?? manager?.plugins?.['media-extended']) as
    | { manifest?: { version?: string } }
    | undefined;
  if (!instance) return { enabled: false, version: null };
  const version = typeof instance.manifest?.version === 'string' ? instance.manifest.version : null;
  return { enabled: true, version };
}

/**
 * Opens an obsidian:// URI. Obsidian 1.9+ routes `window.open(url, '_external')` through its own
 * protocol handler (the same call Media Extended uses); older versions need the Electron shell.
 */
export function openUriExternally(uri: string): void {
  if (requireApiVersion('1.9.0')) {
    window.open(uri, '_external');
    return;
  }
  const shell = electronModule()?.shell;
  if (shell) void shell.openExternal(uri);
  else window.open(uri, '_blank');
}

/**
 * Opens a web page. `app` asks for an Obsidian window, which shares the vault's own session, so a
 * signed-in site stays signed in for Media Extended too; `external` uses Obsidian's external opener
 * (the system browser), where the vault session does not apply.
 */
export function openWebPage(url: string, mode: SiteOpenMode): void {
  window.open(url, mode === 'external' ? '_external' : '_blank');
}

export type LaunchResult = 'ok' | 'missing' | 'failed' | 'unsupported';

/**
 * Starts the configured player for a file. Arguments may carry `{file}` and `{time}`; the `system`
 * entry hands the file to the desktop's default application instead. The player is spawned
 * detached, so Obsidian never waits for it, and the promise resolves once the process exists.
 */
export function launchPlayer(player: ExternalPlayer, absPath: string, start: number | null): Promise<LaunchResult> {
  if (player.id === SYSTEM_PLAYER_ID || player.command.trim().length === 0) {
    const shell = electronModule()?.shell;
    if (!shell) return Promise.resolve('unsupported');
    return shell.openPath(absPath).then((error) => (error ? 'failed' : 'ok'));
  }
  return new Promise<LaunchResult>((resolve) => {
    let child: ChildProcess;
    try {
      child = spawn(player.command.trim(), expandArgs(player.args, absPath, start), {
        detached: true,
        stdio: 'ignore',
      });
    } catch {
      resolve('missing');
      return;
    }
    child.once('error', () => resolve('missing'));
    child.once('spawn', () => {
      child.unref();
      resolve('ok');
    });
  });
}

export function revealInFileManager(absPath: string): void {
  electronModule()?.shell?.showItemInFolder(absPath);
}
