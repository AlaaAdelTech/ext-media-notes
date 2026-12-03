interface ElectronOpenDialogResult {
  canceled: boolean;
  filePaths: string[];
}

interface ElectronDialog {
  showOpenDialog(options: {
    title?: string;
    properties?: string[];
  }): Promise<ElectronOpenDialogResult>;
}

export interface PickOptions {
  directory?: boolean;
  multiple?: boolean;
  title?: string;
}

function remoteDialog(): ElectronDialog | null {
  try {
    const remote = require('@electron/remote') as { dialog?: ElectronDialog };
    if (remote?.dialog?.showOpenDialog) return remote.dialog;
  } catch {
    // not bundled in this build
  }
  try {
    const electron = require('electron') as { remote?: { dialog?: ElectronDialog } };
    if (electron?.remote?.dialog?.showOpenDialog) return electron.remote.dialog;
  } catch {
    // no node integration
  }
  return null;
}

/** Absolute path of a dropped/selected File (Electron >= 32 removed File.path). */
export function getPathForFile(file: File): string | null {
  try {
    const electron = require('electron') as { webUtils?: { getPathForFile(target: File): string } };
    const viaWebUtils = electron?.webUtils?.getPathForFile(file);
    if (viaWebUtils) return viaWebUtils;
  } catch {
    // fall through to the legacy field
  }
  // Electron < 32 exposed the resolved path directly on the File object.
  const legacyFile = file as File & { path?: string };
  return legacyFile.path ?? null;
}

function pickWithInputElement(options: PickOptions): Promise<string[] | null> {
  const input = document.createElement('input');
  input.type = 'file';
  if (options.multiple) input.multiple = true;
  if (options.directory) input.setAttribute('webkitdirectory', '');
  // No `accept` filter: a filtered dialog hides media whose extension is not in the list and
  // looks like an empty folder. The chosen path is validated after picking instead.
  input.addClass('ext-media-hidden-input');
  document.body.appendChild(input);
  const { promise, resolve } = Promise.withResolvers<string[] | null>();
  let settled = false;
  const finish = (value: string[] | null) => {
    if (settled) return;
    settled = true;
    window.setTimeout(() => input.remove(), 0);
    resolve(value);
  };
  input.addEventListener('change', () => {
    const files = Array.from(input.files ?? []);
    const paths = files.map((file) => getPathForFile(file)).filter((path): path is string => path !== null);
    finish(paths.length > 0 ? paths : null);
  });
  // Cancelling the native dialog fires no event; the window regaining focus is the only signal.
  window.addEventListener(
    'focus',
    () => window.setTimeout(() => finish(null), 500),
    { once: true },
  );
  input.click();
  return promise;
}

/** Native picker when available, otherwise an <input type="file"> fallback. Returns null when cancelled. */
export function pickFilePaths(options: PickOptions = {}): Promise<string[] | null> {
  const dialog = remoteDialog();
  if (!dialog) return pickWithInputElement(options);
  const properties = [options.directory ? 'openDirectory' : 'openFile'];
  if (options.multiple) properties.push('multiSelections');
  return dialog
    .showOpenDialog({ title: options.title, properties })
    .then((result) => (result.canceled || result.filePaths.length === 0 ? null : result.filePaths))
    .catch(() => null);
}

export async function readClipboardText(): Promise<string> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return '';
  }
}
