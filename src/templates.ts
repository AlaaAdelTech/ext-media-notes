/** A named note template; `body` carries `{{placeholders}}` resolved when a note is created. */
export interface NoteTemplate {
  id: string;
  name: string;
  body: string;
}

export const DEFAULT_NOTE_TEMPLATE: NoteTemplate = {
  id: 'default',
  name: 'Note',
  body: '{{player}}\n\n{{links}}',
};

/** Course layout: Media Extended player, fill-in fields, and the automatic Hijri/Gregorian dates. */
export const COURSE_TEMPLATE: NoteTemplate = {
  id: 'course',
  name: 'Course lecture',
  body: [
    '{{player}}',
    '',
    'Course Information',
    'Academic Year: [Academic Year]',
    'Semester: [Semester]',
    'Course: [Course Name]',
    'Unit / Module: [Unit / Module]',
    'Lesson: [Lesson Number]',
    'Lecture Title: {{title}}',
    'Instructor: [Instructor Name]',
    'Date: {{day}} | {{hijriDate}} هـ',
    'Day & Month: {{dayName}} | {{hijriMonth}} - {{gregMonth}}',
    '',
    '{{links}}',
  ].join('\n'),
};

export const DEFAULT_TEMPLATES: NoteTemplate[] = [DEFAULT_NOTE_TEMPLATE, COURSE_TEMPLATE];

/** Template with `id`, the one marked as default, or the built-in note template. */
export function resolveTemplate(
  templates: readonly NoteTemplate[],
  id: string,
  fallbackId: string,
): NoteTemplate {
  return (
    templates.find((template) => template.id === id) ??
    templates.find((template) => template.id === fallbackId) ??
    templates[0] ??
    DEFAULT_NOTE_TEMPLATE
  );
}

/**
 * Templates for data written by versions that had a single, unnamed template body: the user's own
 * body is kept as `Default`, and the course layout is added next to it (deletable in the settings).
 */
export function templatesFromLegacy(body: unknown): NoteTemplate[] {
  if (typeof body !== 'string' || body.trim().length === 0) return DEFAULT_TEMPLATES;
  if (body.trim() === DEFAULT_NOTE_TEMPLATE.body) return DEFAULT_TEMPLATES;
  return [{ ...DEFAULT_NOTE_TEMPLATE, body }, COURSE_TEMPLATE];
}

/** A fresh textarea-backed template whose id cannot collide with an existing one. */
export function newTemplate(existing: readonly NoteTemplate[]): NoteTemplate {
  let index = existing.length + 1;
  while (existing.some((template) => template.id === `template-${index}`)) index += 1;
  return {
    id: `template-${index}`,
    name: `Template ${index}`,
    body: DEFAULT_NOTE_TEMPLATE.body,
  };
}
