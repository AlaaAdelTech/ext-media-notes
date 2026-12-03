import { HOSTED_PLATFORMS, hostOf, matchesPlatform } from './paths';

/** A learning/media platform the user can sign in to; its page opens in the vault's own session. */
export interface SiteAccount {
  /** stable id, used only for bookkeeping */
  id: string;
  label: string;
  /** registrable host; sub-domains of an entry match as well */
  host: string;
}

/**
 * Curated platforms whose content needs an account. Only the public front page is opened, so the
 * plugin never sees a password, never fetches media itself and never issues automated requests —
 * signing in is a normal browsing session, which is why accounts are not flagged.
 */
export const SITE_ACCOUNTS: SiteAccount[] = [
  { id: 'youtube', label: 'YouTube', host: 'youtube.com' },
  { id: 'coursera', label: 'Coursera', host: 'coursera.org' },
  { id: 'edx', label: 'edX', host: 'edx.org' },
  { id: 'udemy', label: 'Udemy', host: 'udemy.com' },
  { id: 'udemy-eg', label: 'Udemy Egypt', host: 'udemy.com.eg' },
  { id: 'skillshare', label: 'Skillshare', host: 'skillshare.com' },
  { id: 'pluralsight', label: 'Pluralsight', host: 'pluralsight.com' },
  { id: 'khanacademy', label: 'Khan Academy', host: 'khanacademy.org' },
  { id: 'ted', label: 'TED', host: 'ted.com' },
  { id: 'twitch', label: 'Twitch', host: 'twitch.tv' },
  { id: 'vimeo', label: 'Vimeo', host: 'vimeo.com' },
  { id: 'bilibili', label: 'Bilibili', host: 'bilibili.com' },
  { id: 'nicovideo', label: 'Niconico', host: 'nicovideo.jp' },
  { id: 'almentor', label: 'Almentor', host: 'almentor.net' },
  { id: 'maharatech', label: 'MaharaTech', host: 'maharatech.gov.eg' },
  { id: 'nagwa', label: 'Nagwa', host: 'nagwa.com' },
  { id: 'edraak', label: 'Edraak', host: 'edraak.org' },
  { id: 'rwaq', label: 'Rwaq', host: 'rwaq.org' },
  { id: 'hsoub', label: 'Hsoub Academy', host: 'academy.hsoub.com' },
];

/** Public front page of a site — its own sign-in entry point, so no login path is ever guessed. */
export function siteUrl(account: SiteAccount): string {
  return `https://${account.host}/`;
}

/** Curated account for a URL's host, or null when the site is not in the list. */
export function siteAccountOf(value: string): SiteAccount | null {
  const host = hostOf(value);
  if (!host) return null;
  return SITE_ACCOUNTS.find((account) => matchesPlatform(host, account.host)) ?? null;
}

/** Platform class (played in-app or carried as a link) for a curated account. */
export function platformClassOf(account: SiteAccount): 'embed' | 'browser' {
  return HOSTED_PLATFORMS.embed.some((platform) => matchesPlatform(account.host, platform))
    ? 'embed'
    : 'browser';
}
