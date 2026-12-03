import { describe, expect, it } from 'vitest';
import { HOSTED_PLATFORMS, hostedSiteOf, kindForUrl } from '../src/paths';

describe('hosted sites', () => {
  it('marks platforms Media Extended can play in-app', () => {
    expect(hostedSiteOf('https://www.youtube.com/watch?v=x')).toBe('embed');
    expect(hostedSiteOf('https://youtu.be/x')).toBe('embed');
    expect(hostedSiteOf('https://m.coursera.org/lecture/a/b')).toBe('embed');
  });

  it('marks known non-embeddable platforms for a browser link', () => {
    expect(hostedSiteOf('https://www.udemy.com/course/x/')).toBe('browser');
    expect(hostedSiteOf('https://www.udemy.com.eg/course/x/')).toBe('browser');
    expect(hostedSiteOf('https://www.almentor.net/course/x')).toBe('browser');
    expect(hostedSiteOf('https://maharatech.gov.eg/course/view.php?id=5')).toBe('browser');
  });

  it('leaves direct media urls and unknown hosts alone', () => {
    expect(hostedSiteOf('https://cdn.example.com/lecture.mp4')).toBeNull();
    expect(hostedSiteOf('https://blog.example.com/post')).toBeNull();
    expect(hostedSiteOf('not a url')).toBeNull();
    expect(hostedSiteOf('/media/local.mp4')).toBeNull();
    expect(hostedSiteOf('')).toBeNull();
  });

  it('never matches a look-alike host', () => {
    expect(hostedSiteOf('https://notyoutube.com/watch?v=x')).toBeNull();
    expect(hostedSiteOf('https://youtube.com.evil.example/watch?v=x')).toBeNull();
  });

  it('derives the media kind from the host when the path carries no extension', () => {
    expect(kindForUrl('https://www.youtube.com/watch?v=x')).toBe('video');
    expect(kindForUrl('https://cdn.example.com/lecture.mp4')).toBe('video');
    expect(kindForUrl('https://blog.example.com/post')).toBe('file');
  });

  it('lists both groups for the settings UI', () => {
    expect(HOSTED_PLATFORMS.embed).toContain('youtube.com');
    expect(HOSTED_PLATFORMS.browser).toContain('udemy.com');
    expect(HOSTED_PLATFORMS.embed).not.toContain('udemy.com');
  });
});
