/** A player the plugin can launch. `{file}` and `{time}` are the only argument placeholders. */
export interface ExternalPlayer {
  id: string;
  label: string;
  /** executable name or absolute path; empty for the system default entry */
  command: string;
  /** argument templates, e.g. `['--start={time}', '{file}']` */
  args: string[];
}

/** Opens the file with the desktop's default application through Electron's shell. */
export const SYSTEM_PLAYER_ID = 'system';

export const SYSTEM_PLAYER: ExternalPlayer = {
  id: SYSTEM_PLAYER_ID,
  label: 'System default',
  command: '',
  args: [],
};

export const DEFAULT_PLAYER: ExternalPlayer = {
  id: 'haruna',
  label: 'Haruna',
  command: 'haruna',
  args: ['{file}'],
};

/** Known players offered in the settings; the list is data only, nothing is installed or probed. */
export const PLAYER_PRESETS: ExternalPlayer[] = [
  DEFAULT_PLAYER,
  { id: 'mpv', label: 'mpv', command: 'mpv', args: ['--start={time}', '{file}'] },
  { id: 'vlc', label: 'VLC', command: 'vlc', args: ['--start-time={time}', '{file}'] },
  { id: 'smplayer', label: 'SMPlayer', command: 'smplayer', args: ['-start={time}', '{file}'] },
  SYSTEM_PLAYER,
];

/**
 * Substitutes the placeholders of every argument template. An argument whose placeholder has no
 * value is dropped, so `--start={time}` disappears for a file opened without a timestamp.
 */
export function expandArgs(args: readonly string[], file: string, start: number | null): string[] {
  const time = start && start > 0 ? String(Math.floor(start)) : '';
  const expanded: string[] = [];
  for (const template of args) {
    const trimmed = template.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.includes('{time}') && time.length === 0) continue;
    expanded.push(trimmed.replace(/\{file\}/g, file).replace(/\{time\}/g, time));
  }
  return expanded;
}

/** The player with `id`, the first configured one, or the system default. */
export function playerById(players: readonly ExternalPlayer[], id: string): ExternalPlayer {
  return players.find((player) => player.id === id) ?? players[0] ?? SYSTEM_PLAYER;
}
