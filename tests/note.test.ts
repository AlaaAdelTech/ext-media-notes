import { beforeAll, describe, expect, it } from 'vitest';
import { setLang } from '../src/i18n';
import {
  appendIndexEntry,
  applyTemplate,
  inlineValue,
  noteNameFromPattern,
  parsePlayerBlock,
  parseInlineValue,
  playerBlock,
  renderNote,
  uniqueNoteName,
  type NoteBuildContext,
} from '../src/note';
import { COURSE_TEMPLATE } from '../src/templates';

function context(overrides: Partial<NoteBuildContext> = {}): NoteBuildContext {
  return {
    title: 'Lecture 01',
    source: '/media/lecture 01.mp4',
    sourceType: 'file',
    kind: 'video',
    start: 95,
    tags: ['media', 'study'],
    created: '2026-12-03 10:20',
    template: '{{player}}\n\n{{links}}',
    embedMode: 'player',
    streamUrl: 'http://127.0.0.1:45789/m/token/f/abc',
    mxUri: 'obsidian://mx-open?url=file%3A%2F%2F%2Fmedia%2Flecture%2001.mp4&t=95',
    blockHeight: 0,
    ...overrides,
  };
}

beforeAll(() => setLang('en'));

describe('note block', () => {
  it('quotes values that would break the block syntax', () => {
    expect(inlineValue('/media/lecture 01.mp4')).toBe('/media/lecture 01.mp4');
    expect(inlineValue('/media/lecture #1.mp4')).toBe('"/media/lecture #1.mp4"');
    expect(parseInlineValue('"/media/lecture #1.mp4"')).toBe('/media/lecture #1.mp4');
    expect(parseInlineValue('"/media/a\\"b.mp4"')).toBe('/media/a"b.mp4');
  });

  it('round-trips through the fenced block', () => {
    const block = playerBlock(context({ blockHeight: 480 }));
    const parsed = parsePlayerBlock(block.replace(/```extmedia\n/, '').replace(/```$/, ''));
    expect(parsed.src).toBe('/media/lecture 01.mp4');
    expect(parsed.kind).toBe('video');
    expect(parsed.title).toBe('Lecture 01');
    expect(parsed.start).toBe(95);
    expect(parsed.height).toBe(480);
  });

  it('ignores comments and unknown keys', () => {
    const parsed = parsePlayerBlock('# comment\nsrc: /media/a.mp4\nunknown: 5\nstart: 1:35\n');
    expect(parsed.src).toBe('/media/a.mp4');
    expect(parsed.start).toBe(95);
  });
});

describe('renderNote', () => {
  it('writes frontmatter, the player block and portable links', () => {
    const note = renderNote(context());
    expect(note.startsWith('---\n')).toBe(true);
    expect(note).toContain('title: Lecture 01');
    expect(note).toContain('media-src: "/media/lecture 01.mp4"');
    expect(note).toContain('media-start: 95');
    expect(note).toContain('tags: [media, study]');
    expect(note).toContain('```extmedia\nsrc: /media/lecture 01.mp4\nkind: video');
    expect(note).toContain('- 🎬 [Open in Media Extended](obsidian://mx-open?');
    expect(note).toContain(
      '- ▶️ [Open in external player](obsidian://extmedia?em-action=open&em-path=%2Fmedia%2Flecture%2001.mp4)',
    );
    expect(note.endsWith('\n')).toBe(true);
  });

  it('never bakes the loopback url in player mode or mx mode', () => {
    expect(renderNote(context())).not.toContain('127.0.0.1');
    const mx = renderNote(context({ embedMode: 'media-extended' }));
    expect(mx).toContain('![](file:///media/lecture%2001.mp4#t=95)');
    expect(mx).not.toContain('```extmedia');
  });

  it('bakes the stream url only in html mode', () => {
    const html = renderNote(context({ embedMode: 'html' }));
    expect(html).toContain('<video controls playsinline src="http://127.0.0.1:45789/m/token/f/abc"');
  });

  it('keeps unknown template placeholders untouched', () => {
    const note = renderNote(context({ template: '{{title}} {{nope}}' }));
    expect(note.endsWith('Lecture 01 {{nope}}\n')).toBe(true);
  });

  it('omits the mx link when Media Extended is unavailable', () => {
    const note = renderNote(context({ mxUri: null }));
    expect(note).not.toContain('mx-open');
    expect(note).toContain('extmedia?em-action=open');
  });

  it('writes a link instead of an embed for a platform Obsidian cannot play', () => {
    const note = renderNote(
      context({
        source: 'https://www.udemy.com/course/x/',
        sourceType: 'url',
        kind: 'video',
        hostedSite: 'browser',
        embedMode: 'media-extended',
        mxUri: null,
      }),
    );
    expect(note).toContain('[Lecture 01](https://www.udemy.com/course/x/)');
    expect(note).not.toContain('![](https://www.udemy.com');
  });

  it('embeds a platform Media Extended can play', () => {
    const note = renderNote(
      context({
        source: 'https://www.youtube.com/watch?v=x',
        sourceType: 'url',
        kind: 'video',
        hostedSite: 'embed',
        embedMode: 'media-extended',
        mxUri: null,
      }),
    );
    expect(note).toContain('![](https://www.youtube.com/watch?v=x#t=95)');
  });

  it('renders a course template with automatic Hijri and Gregorian dates', () => {
    const note = renderNote(context({ template: COURSE_TEMPLATE.body, templateName: 'Course lecture' }));
    expect(note).toContain('Lecture Title: Lecture 01');
    expect(note).toContain('Date: 2026-12-03 | ');
    expect(note).toMatch(/Day & Month: \S+ | \S+ - \S+/);
    expect(note).toContain('[Academic Year]');
    expect(note).toContain('media-template: Course lecture');
  });

  it('links a remote url directly', () => {
    const note = renderNote(
      context({ source: 'https://host/clip.mp4', sourceType: 'url', kind: 'video', mxUri: null, start: null }),
    );
    expect(note).toContain('- 🌐 [https://host/clip.mp4](https://host/clip.mp4)');
    expect(note).toContain('media-source-type: url');
  });
});

describe('naming and index', () => {
  it('applies the name pattern and avoids collisions', () => {
    expect(noteNameFromPattern('{{title}} {{date}}', { title: 'Lecture 01', date: '2026-12-03' })).toBe(
      'Lecture 01 2026-12-03',
    );
    expect(noteNameFromPattern('{{title}}', { title: 'a/b:c' })).toBe('a b c');
    expect(uniqueNoteName(['Lecture'], 'Lecture')).toBe('Lecture 2');
    expect(uniqueNoteName(['Lecture', 'Lecture 2'], 'Lecture')).toBe('Lecture 3');
    expect(uniqueNoteName([], 'Lecture')).toBe('Lecture');
  });

  it('appends index entries once, creating the heading when missing', () => {
    const empty = appendIndexEntry('', 'Study', '[[Lecture]]');
    expect(empty).toBe('## Study\n\n- [[Lecture]]\n');
    expect(appendIndexEntry(empty, 'Study', '[[Lecture]]')).toBe(empty);
    const withContent = appendIndexEntry(empty, 'Study', '[[Lecture 2]]');
    expect(withContent).toBe('## Study\n\n- [[Lecture 2]]\n- [[Lecture]]\n');
    const withExistingNote = appendIndexEntry('# Notes\n\nhello\n', 'Study', '[[Lecture]]');
    expect(withExistingNote).toBe('# Notes\n\nhello\n\n## Study\n\n- [[Lecture]]\n');
  });

  it('leaves placeholders alone when the template is empty', () => {
    expect(applyTemplate('', { title: 'x' })).toBe('');
  });
});
