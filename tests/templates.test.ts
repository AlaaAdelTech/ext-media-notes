import { describe, expect, it } from 'vitest';
import {
  COURSE_TEMPLATE,
  DEFAULT_NOTE_TEMPLATE,
  DEFAULT_TEMPLATES,
  newTemplate,
  resolveTemplate,
  templatesFromLegacy,
} from '../src/templates';

describe('note templates', () => {
  it('ships the note and course layouts', () => {
    expect(DEFAULT_TEMPLATES.map((template) => template.id)).toEqual(['default', 'course']);
    expect(COURSE_TEMPLATE.body).toContain('{{player}}');
    expect(COURSE_TEMPLATE.body).toContain('Date: {{day}} | {{hijriDate}} هـ');
  });

  it('migrates a legacy single template without losing it', () => {
    const migrated = templatesFromLegacy('{{title}}\n{{player}}');
    expect(migrated[0]).toMatchObject({ id: 'default', body: '{{title}}\n{{player}}' });
    expect(migrated[1]?.id).toBe('course');
  });

  it('falls back to the defaults for empty or unchanged legacy data', () => {
    expect(templatesFromLegacy(undefined)).toEqual(DEFAULT_TEMPLATES);
    expect(templatesFromLegacy('   ')).toEqual(DEFAULT_TEMPLATES);
    expect(templatesFromLegacy(DEFAULT_NOTE_TEMPLATE.body)).toEqual(DEFAULT_TEMPLATES);
  });

  it('resolves the picked template, then the default, then the built-in', () => {
    const templates = templatesFromLegacy(undefined);
    expect(resolveTemplate(templates, 'course', 'default').id).toBe('course');
    expect(resolveTemplate(templates, 'nope', 'default').id).toBe('default');
    expect(resolveTemplate(templates, 'nope', 'nope').id).toBe('default');
    expect(resolveTemplate([], 'nope', 'nope').body).toBe(DEFAULT_NOTE_TEMPLATE.body);
  });

  it('creates fresh templates whose ids never collide', () => {
    const first = newTemplate(DEFAULT_TEMPLATES);
    const second = newTemplate([...DEFAULT_TEMPLATES, first]);
    expect(first.id).not.toBe(second.id);
    expect(second.body.length).toBeGreaterThan(0);
  });
});
