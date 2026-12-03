import { describe, expect, it } from 'vitest';
import { HOSTED_PLATFORMS, matchesPlatform } from '../src/paths';
import { SITE_ACCOUNTS, platformClassOf, siteAccountOf, siteUrl } from '../src/sites';

describe('site accounts', () => {
  it('resolves a url to its curated account', () => {
    expect(siteAccountOf('https://www.udemy.com/course/x/')?.id).toBe('udemy');
    expect(siteAccountOf('https://www.udemy.com.eg/course/x/')?.id).toBe('udemy-eg');
    expect(siteAccountOf('https://maharatech.gov.eg/course/view.php?id=5')?.id).toBe('maharatech');
    expect(siteAccountOf('https://cdn.example.com/lecture.mp4')).toBeNull();
    expect(siteAccountOf('not a url')).toBeNull();
  });

  it('opens the public front page, never a guessed login path', () => {
    for (const account of SITE_ACCOUNTS) {
      expect(siteUrl(account)).toBe(`https://${account.host}/`);
    }
  });

  it('only lists hosts the site classifier already knows', () => {
    const known = [...HOSTED_PLATFORMS.embed, ...HOSTED_PLATFORMS.browser];
    for (const account of SITE_ACCOUNTS) {
      expect(known.some((platform) => matchesPlatform(account.host, platform))).toBe(true);
    }
  });

  it('lists distinct hosts and reports the platform class of each', () => {
    expect(new Set(SITE_ACCOUNTS.map((account) => account.host)).size).toBe(SITE_ACCOUNTS.length);
    const youtube = SITE_ACCOUNTS.find((account) => account.id === 'youtube');
    const udemy = SITE_ACCOUNTS.find((account) => account.id === 'udemy');
    expect(youtube && platformClassOf(youtube)).toBe('embed');
    expect(udemy && platformClassOf(udemy)).toBe('browser');
  });
});
