import { setIcon } from 'obsidian';
import { t } from '../i18n';
import { withTimeFragment } from '../mx-uri';
import { MEDIA_BLOCK_LANG, parsePlayerBlock, type PlayerBlock } from '../note';
import { isHttpUrl, kindForSource, titleFromSource } from '../paths';
import { siteAccountOf, siteUrl } from '../sites';
import type { MediaKind, SourceType } from '../settings';
import { openWebPage, revealInFileManager } from '../mx';
import type ExtMediaPlugin from '../main';

export function registerMediaBlocks(plugin: ExtMediaPlugin): void {
  plugin.registerMarkdownCodeBlockProcessor(MEDIA_BLOCK_LANG, (source, el) => {
    renderMediaBlock(plugin, el, parsePlayerBlock(source));
  });
}

export function renderMediaBlock(plugin: ExtMediaPlugin, el: HTMLElement, block: PlayerBlock): void {
  const container = el.createDiv({ cls: 'ext-media' });
  if (!block.src) {
    renderMessage(container, t('player.noSource'));
    return;
  }
  const rerender = () => {
    el.empty();
    renderMediaBlock(plugin, el, block);
  };
  const sourceType: SourceType = isHttpUrl(block.src) ? 'url' : 'file';
  const kind: MediaKind = block.kind ?? kindForSource(block.src, sourceType);
  const resolved = plugin.resolveSource(block.src);
  const title = block.title?.trim() || titleFromSource(block.src);

  const head = container.createDiv({ cls: 'ext-media-head' });
  head.createSpan({ cls: 'ext-media-title', text: title });
  head.createSpan({ cls: 'ext-media-kind', text: kind });
  const actions = head.createDiv({ cls: 'ext-media-actions' });

  const hostedSite = resolved.hostedSite;
  if (resolved.url && (sourceType === 'file' || hostedSite === 'embed') && plugin.mediaExtendedActive()) {
    addAction(actions, 'play-circle', t('player.openMx'), () => plugin.openInMediaExtended(block.src, sourceType, block.start ?? null));
  }
  if (hostedSite) {
    addAction(actions, 'external-link', t('player.openInBrowser'), () => openWebPage(block.src, 'external'));
  }
  const account = siteAccountOf(block.src);
  if (account) {
    addAction(actions, 'log-in', t('player.signIn'), () => plugin.openSitePage(siteUrl(account)));
  }
  if (resolved.url && sourceType === 'file') {
    addAction(actions, 'external-link', t('player.openExternal'), () => plugin.openInExternalPlayer(block.src, block.start ?? null));
    addAction(actions, 'folder-open', t('player.reveal'), () => revealInFileManager(block.src));
  }
  if (resolved.url) {
    addAction(actions, 'link', t('player.copyStream'), () => plugin.copyText(resolved.url ?? ''));
  }
  addAction(actions, 'clipboard-copy', t('player.copyPath'), () => plugin.copyText(block.src));

  const body = container.createDiv({ cls: 'ext-media-body' });
  if (hostedSite) {
    renderMessage(body, hostedSite === 'embed' ? t('player.hostedEmbed') : t('player.hostedBrowser'));
    return;
  }
  if (!resolved.url) {
    renderUnavailable(plugin, body, block.src, resolved.reason, rerender);
    return;
  }

  const url = withTimeFragment(resolved.url, block.start ?? null);
  const height = block.height && block.height > 0 ? block.height : plugin.settings.blockHeight;
  const style = height > 0 ? `max-height:${Math.floor(height)}px` : '';

  if (kind === 'image') {
    const image = body.createEl('img', { cls: 'ext-media-image', attr: { src: url, alt: title } });
    if (style) image.setAttribute('style', style);
    return;
  }
  if (kind === 'pdf') {
    body.createEl('iframe', { cls: 'ext-media-frame', attr: { src: url, title } });
    return;
  }
  const element = body.createEl(kind === 'audio' ? 'audio' : 'video', {
    cls: 'ext-media-player',
    attr: { src: url, controls: 'true', preload: 'metadata', playsinline: 'true' },
  });
  if (style) element.setAttribute('style', style);
  element.addEventListener('error', () => {
    body.empty();
    renderMessage(body, t('player.playbackError'));
    const row = body.createDiv({ cls: 'ext-media-inline-actions' });
    addAction(row, 'external-link', t('player.openExternal'), () => plugin.openInExternalPlayer(block.src, block.start ?? null));
  });
}

function addAction(parent: HTMLElement, icon: string, label: string, handler: () => void | Promise<void>): void {
  const button = parent.createEl('button', {
    cls: 'ext-media-btn',
    attr: { 'aria-label': label, title: label, type: 'button' },
  });
  setIcon(button, icon);
  button.addEventListener('click', (event) => {
    event.preventDefault();
    void handler();
  });
}

function renderMessage(parent: HTMLElement, message: string): void {
  parent.createDiv({ cls: 'ext-media-message', text: message });
}

function renderUnavailable(
  plugin: ExtMediaPlugin,
  parent: HTMLElement,
  source: string,
  reason: string | null,
  rerender: () => void,
): void {
  const message =
    reason === 'notAllowed'
      ? t('player.notAllowed')
      : reason === 'notFound'
        ? t('player.notFound')
        : reason === 'extBlocked'
          ? t('player.extBlocked')
          : t('player.serverOff');
  renderMessage(parent, message);
  const row = parent.createDiv({ cls: 'ext-media-inline-actions' });
  if (reason === 'notAllowed') {
    addAction(row, 'folder-plus', t('player.addRoot'), async () => {
      await plugin.allowFolderOf(source);
      rerender();
    });
  }
  if (reason === 'serverOff') {
    addAction(row, 'server', t('player.startServer'), async () => {
      await plugin.startServer(true);
      rerender();
    });
  }
  if (!plugin.mediaExtendedActive()) return;
  if (!isHttpUrl(source)) {
    addAction(row, 'play-circle', t('player.openMx'), () => plugin.openInMediaExtended(source, 'file', null));
  }
}
