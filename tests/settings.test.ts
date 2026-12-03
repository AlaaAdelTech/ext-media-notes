import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, generateToken, mergeSettings } from '../src/settings';

describe('mergeSettings', () => {
  it('leaves the server token empty so the plugin generates it once and saves it', () => {
    expect(mergeSettings(null).serverToken).toBe('');
    expect(mergeSettings({ serverToken: '' }).serverToken).toBe('');
    expect(mergeSettings({ serverToken: 'abc' }).serverToken).toBe('abc');
  });

  it('merges partial data over the defaults', () => {
    const settings = mergeSettings({ language: 'en', serverPort: 5000, roots: ['/media'], embedMode: 'html' });
    expect(settings).toMatchObject({
      language: 'en',
      serverPort: 5000,
      roots: ['/media'],
      embedMode: 'html',
      noteNamePattern: DEFAULT_SETTINGS.noteNamePattern,
      serverToken: '',
    });
  });

  it('repairs out-of-range and empty values', () => {
    expect(mergeSettings({ blockHeight: -5 }).blockHeight).toBe(0);
    expect(mergeSettings({ blockHeight: 500 }).blockHeight).toBe(500);
    expect(mergeSettings({ blockHeight: 5000 }).blockHeight).toBe(0);
    expect(mergeSettings({ serverPort: 70000 }).serverPort).toBe(DEFAULT_SETTINGS.serverPort);
    expect(mergeSettings({ noteNamePattern: '   ' }).noteNamePattern).toBe(DEFAULT_SETTINGS.noteNamePattern);
    expect(mergeSettings({ embedMode: 'nope' }).embedMode).toBe(DEFAULT_SETTINGS.embedMode);
    expect(mergeSettings({ siteOpenMode: 'nope' }).siteOpenMode).toBe(DEFAULT_SETTINGS.siteOpenMode);
  });

  it('plays through Media Extended by default without piling up tabs', () => {
    const settings = mergeSettings(null);
    expect(settings.embedMode).toBe('media-extended');
    expect(settings.openInNewTab).toBe(false);
    expect(settings.siteOpenMode).toBe('app');
    expect(mergeSettings({ embedMode: 'player', openInNewTab: true }).openInNewTab).toBe(true);
  });

  it('defaults to Haruna and migrates the single template into a list', () => {
    const settings = mergeSettings(null);
    expect(settings.defaultPlayerId).toBe('haruna');
    expect(settings.players.map((player) => player.id)).toContain('haruna');
    expect(settings.templates.map((template) => template.id)).toEqual(['default', 'course']);

    const legacy = mergeSettings({ noteTemplate: '{{title}} custom' });
    expect(legacy.templates[0]).toMatchObject({ id: 'default', body: '{{title}} custom' });
    expect(legacy.defaultTemplateId).toBe('default');
  });

  it('repairs broken template and player data instead of crashing', () => {
    const repaired = mergeSettings({
      templates: [{ id: '', body: '' }, { id: 'kept', name: 'Kept', body: '{{player}}' }, 'junk'],
      players: [{ id: 'vlc' }, { id: 'mpv', label: 'mpv', command: 'mpv', args: '--start={time} {file}' }],
      defaultTemplateId: 'gone',
      defaultPlayerId: 'gone',
    });
    expect(repaired.templates.map((template) => template.id)).toEqual(['kept']);
    expect(repaired.defaultTemplateId).toBe('kept');
    expect(repaired.players.map((player) => player.id)).toEqual(['mpv']);
    expect(repaired.players[0]?.args).toEqual(['--start={time}', '{file}']);
    expect(repaired.defaultPlayerId).toBe('mpv');
  });

  it('generates distinct tokens', () => {
    expect(generateToken()).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(generateToken()).not.toBe(generateToken());
  });
});
