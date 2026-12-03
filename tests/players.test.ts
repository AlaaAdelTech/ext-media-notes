import { describe, expect, it } from 'vitest';
import { PLAYER_PRESETS, SYSTEM_PLAYER, SYSTEM_PLAYER_ID, expandArgs, playerById } from '../src/players';

describe('external players', () => {
  it('substitutes the file and start placeholders', () => {
    expect(expandArgs(['--start={time}', '{file}'], '/media/a.mp4', 95)).toEqual(['--start=95', '/media/a.mp4']);
    expect(expandArgs(['--start-time={time}', '{file}'], '/media/a.mp4', 61)).toEqual([
      '--start-time=61',
      '/media/a.mp4',
    ]);
  });

  it('drops time arguments when there is no start time', () => {
    expect(expandArgs(['--start={time}', '{file}'], '/media/a.mp4', null)).toEqual(['/media/a.mp4']);
    expect(expandArgs(['--start={time}', '{file}'], '/media/a.mp4', 0)).toEqual(['/media/a.mp4']);
  });

  it('keeps the file argument intact even with spaces in the path', () => {
    expect(expandArgs(['{file}'], '/media/lecture 01.mp4', null)).toEqual(['/media/lecture 01.mp4']);
  });

  it('ignores empty argument templates', () => {
    expect(expandArgs(['', '   ', '{file}'], '/media/a.mp4', null)).toEqual(['/media/a.mp4']);
  });

  it('resolves the default player and falls back safely', () => {
    const players = [{ id: 'haruna', label: 'Haruna', command: 'haruna', args: ['{file}'] }];
    expect(playerById(players, 'haruna').id).toBe('haruna');
    expect(playerById(players, 'vlc').id).toBe('haruna');
    expect(playerById([], 'haruna')).toBe(SYSTEM_PLAYER);
  });

  it('ships Haruna as a preset plus the system entry', () => {
    expect(PLAYER_PRESETS[0]?.id).toBe('haruna');
    expect(PLAYER_PRESETS.at(-1)?.id).toBe(SYSTEM_PLAYER_ID);
  });
});
