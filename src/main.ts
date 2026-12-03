import * as fs from 'fs';
import * as path from 'path';
import type { Menu, MenuItem } from 'obsidian';
import { MarkdownView, Notice, Plugin, TFile, TFolder, normalizePath } from 'obsidian';
import { setLang, t } from './i18n';
import { launchPlayer, mediaExtendedInfo, openUriExternally, openWebPage, revealInFileManager as revealPathInFileManager } from './mx';
import { mxOpenUri } from './mx-uri';
import { appendIndexEntry, noteNameFromPattern, parsePlayerBlock, renderNote, uniqueNoteName, type PlayerBlock } from './note';
import {
  DEFAULT_EXTENSIONS,
  isExtensionAllowed,
  isHttpUrl,
  isWithinRoots,
  kindForPath,
  kindForSource,
  kindForUrl,
  parseTime,
  sanitizeFileName,
  hostedSiteOf,
  titleFromSource,
  type HostedSite,
} from './paths';
import { playerById } from './players';
import { MediaServer } from './server';
import {
  DEFAULT_PORT,
  DEFAULT_SETTINGS,
  generateToken,
  mergeSettings,
  type MediaKind,
  type PluginSettings,
  type SourceType,
} from './settings';
import { resolveTemplate } from './templates';
import { childNames, ensureFolder, vaultFileForAbsolutePath } from './vault';
import { pickFilePaths, readClipboardText } from './ui/pickers';
import { AddMediaModal, LoginModal, type AddMediaOptions, type MediaDraft } from './ui/modals';
import { registerMediaBlocks } from './ui/player';
import { ExtMediaSettingTab } from './ui/settings-tab';

const MEDIA_BLOCK_PATTERN = /```extmedia\r?\n([\s\S]*?)```/;

export interface ResolvedSource {
  url: string | null;
  kind: MediaKind;
  reason: 'notAllowed' | 'extBlocked' | 'serverOff' | 'notFound' | 'unsupported' | null;
  /** Set for platform pages (YouTube, Coursera, Udemy, …) that a media element cannot load. */
  hostedSite: HostedSite | null;
}

function formatDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * `MenuItem.setSubmenu()` allocates the submenu Menu and returns it (Obsidian >= 1.4); the 1.16
 * typings omit it, and passing a callback silently produces an empty submenu, so call it bare.
 */
function itemSubmenu(item: MenuItem): Menu | null {
  const factory = (item as unknown as { setSubmenu?: () => Menu }).setSubmenu;
  return typeof factory === 'function' ? factory.call(item) : null;
}

export default class ExtMediaPlugin extends Plugin {
  override settings: PluginSettings = { ...DEFAULT_SETTINGS };
  readonly server = new MediaServer({ port: DEFAULT_PORT, token: '', roots: [], extensions: [] });
  private statusBarEl: HTMLElement | null = null;
  private mx: { enabled: boolean; version: string | null } = { enabled: false, version: null };

  override async onload(): Promise<void> {
    this.settings = mergeSettings(await this.loadData());
    if (this.settings.serverToken.length === 0) {
      this.settings.serverToken = generateToken();
      await this.saveSettings();
    }
    setLang(this.settings.language);
    this.server.configure(this.serverConfig());
    this.refreshMxInfo();
    registerMediaBlocks(this);
    this.addSettingTab(new ExtMediaSettingTab(this.app, this));
    this.registerCommands();
    this.addRibbonIcon('video', t('cmd.addMedia'), () => this.openAddMedia({ mode: 'auto', folderPath: this.defaultFolderPath() }));
    this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => this.onFileMenu(menu, file)));
    this.registerObsidianProtocolHandler('extmedia', (params) => void this.handleProtocol(params));
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass('ext-media-status');
    this.statusBarEl.addEventListener('click', () => this.openSettings());
    this.updateStatusBar();
    if (this.settings.serverEnabled) await this.startServer(false);
  }

  override onunload(): void {
    void this.server.stop();
  }

  mxInfo(): { enabled: boolean; version: string | null } {
    return this.mx;
  }

  mediaExtendedActive(): boolean {
    return this.settings.mediaExtendedEnabled && this.mx.enabled;
  }

  private refreshMxInfo(): void {
    this.mx = mediaExtendedInfo(this.app);
  }

  private serverConfig(): { port: number; token: string; roots: string[]; extensions: string[] } {
    return {
      port: this.settings.serverPort,
      token: this.settings.serverToken,
      roots: [...this.settings.roots],
      extensions: [...this.settings.allowedExtensions],
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.server.configure(this.serverConfig());
  }

  private registerCommands(): void {
    this.addCommand({
      id: 'add-media',
      name: t('cmd.addMedia'),
      callback: () => this.openAddMedia({ mode: 'auto', folderPath: this.defaultFolderPath() }),
    });
    this.addCommand({
      id: 'add-media-clipboard',
      name: t('menu.fromClipboard'),
      callback: () => void this.addFromClipboard(this.defaultFolderPath()),
    });
    this.addCommand({
      id: 'restart-server',
      name: t('cmd.restartServer'),
      callback: () => void this.applyServerSettings(true),
    });
    this.addCommand({
      id: 'copy-stream-url',
      name: t('cmd.copyStream'),
      checkCallback: (checking) => this.withActiveMedia(checking, () => void this.copyActiveStreamUrl()),
    });
    this.addCommand({
      id: 'open-in-media-extended',
      name: t('cmd.openMx'),
      checkCallback: (checking) => this.withActiveMedia(checking, () => void this.openActiveInMediaExtended()),
    });
    this.addCommand({
      id: 'sign-in-sites',
      name: t('cmd.signIn'),
      callback: () => new LoginModal(this.app, this).open(),
    });
    this.addCommand({
      id: 'set-default-folder',
      name: t('cmd.setDefaultFolder'),
      checkCallback: (checking) => {
        const folder = this.activeFolder();
        if (!folder) return false;
        if (!checking) void this.setDefaultFolder(folder.path);
        return true;
      },
    });
  }

  private withActiveMedia(checking: boolean, action: () => void): boolean {
    const file = this.app.workspace.getActiveFile();
    if (!file) return false;
    if (!checking) action();
    return true;
  }

  private onFileMenu(menu: Menu, file: unknown): void {
    let folder: TFolder | null = null;
    if (file instanceof TFolder) folder = file;
    else if (file instanceof TFile) folder = file.parent;
    if (!folder) return;
    const folderPath = folder.isRoot() ? '' : folder.path;
    menu.addItem((item) => {
      item.setTitle(t('menu.addVisual')).setIcon('video').setSection('action');
      const submenu = itemSubmenu(item);
      if (!submenu) {
        // Older build without submenus: one item opening the modal that asks for the source.
        item.onClick(() => this.openAddMedia({ mode: 'auto', folderPath }));
        return;
      }
      submenu.addItem((entry) =>
        entry
          .setTitle(t('menu.fromFile'))
          .setIcon('folder-open')
          .onClick(() => this.openAddMedia({ mode: 'file', folderPath })),
      );
      submenu.addItem((entry) =>
        entry
          .setTitle(t('menu.fromUrl'))
          .setIcon('link')
          .onClick(() => this.openAddMedia({ mode: 'url', folderPath })),
      );
      submenu.addItem((entry) =>
        entry
          .setTitle(t('menu.fromClipboard'))
          .setIcon('clipboard-paste')
          .onClick(() => void this.addFromClipboard(folderPath)),
      );
      submenu.addSeparator();
      submenu.addItem((entry) =>
        entry.setTitle(t('menu.setDefault')).setIcon('star').onClick(() => void this.setDefaultFolder(folderPath)),
      );
    });
  }

  private readFirstBlock(file: TFile): Promise<PlayerBlock | null> {
    return this.app.vault.cachedRead(file).then((content) => {
      const body = MEDIA_BLOCK_PATTERN.exec(content)?.[1];
      return body ? parsePlayerBlock(body) : null;
    });
  }

  private async handleProtocol(params: Record<string, string>): Promise<void> {
    const normalized: Record<string, string> = {};
    for (const [key, value] of Object.entries(params)) normalized[key.toLowerCase()] = value;
    // Obsidian overwrites a query key named `action` with the protocol id, so own verbs use `em-action`.
    const action = normalized['em-action']?.toLowerCase();
    if (action === 'open' || action === 'reveal') {
      const target = normalized['em-path'] ?? normalized.path;
      if (!target) return;
      if (action === 'open') await this.openInExternalPlayer(target);
      else revealPathInFileManager(target);
      return;
    }
    const source = normalized.src ?? normalized.url ?? normalized.path ?? normalized['em-src'];
    if (!source) {
      new Notice(t('err.needsSource'));
      return;
    }
    const sourceType: SourceType = isHttpUrl(source) ? 'url' : 'file';
    const start = normalized.t ? String(parseTime(normalized.t) ?? 0) : '';
    await this.createMediaNote({
      mode: sourceType,
      path: sourceType === 'file' ? source : '',
      url: sourceType === 'url' ? source : '',
      title: normalized.title ?? '',
      titleTouched: Boolean(normalized.title),
      start,
      tags: normalized.tags ?? this.settings.defaultTags.join(', '),
      folderPath: normalized.folder ?? this.settings.defaultFolder,
      templateId: normalized.template ?? '',
      addIndex: this.settings.folderIndexEnabled,
      openAfter: normalized.open === 'false' ? false : this.settings.openAfterCreate,
      allowFolder: this.settings.autoAllowFolder,
      confirmedMissing: true,
    });
  }

  async addFromClipboard(folderPath: string): Promise<void> {
    const clipboard = (await readClipboardText()).trim();
    if (!isHttpUrl(clipboard) && !path.isAbsolute(clipboard)) {
      new Notice(t('err.clipboard'));
      return;
    }
    this.openAddMedia({ mode: isHttpUrl(clipboard) ? 'url' : 'file', folderPath, prefill: clipboard });
  }

  openAddMedia(options: AddMediaOptions): void {
    new AddMediaModal(this.app, this, options).open();
  }

  defaultFolderPath(): string {
    if (this.settings.defaultFolder) return this.settings.defaultFolder;
    const folder = this.activeFolder();
    return folder && !folder.isRoot() ? folder.path : '';
  }

  private activeFolder(): TFolder | null {
    const file = this.app.workspace.getActiveFile();
    if (file) return file.parent;
    const active = this.app.workspace.getActiveViewOfType(MarkdownView);
    return active?.file?.parent ?? this.app.vault.getRoot();
  }

  async setDefaultFolder(folderPath: string): Promise<void> {
    this.settings.defaultFolder = folderPath === '/' ? '' : folderPath;
    await this.saveSettings();
    new Notice(`${t('settings.defaultFolder')}: ${folderPath || '/'}`);
  }

  /** Resolves a source line into something a media element can load. */
  resolveSource(source: string): ResolvedSource {
    const trimmed = source.trim();
    const hostedSite = isHttpUrl(trimmed) ? hostedSiteOf(trimmed) : null;
    if (isHttpUrl(trimmed)) return { url: trimmed, kind: kindForUrl(trimmed), hostedSite, reason: null };
    if (!path.isAbsolute(trimmed)) return { url: null, kind: 'file', hostedSite: null, reason: 'unsupported' };
    const kind = kindForPath(trimmed);
    const vaultFile = vaultFileForAbsolutePath(this.app, trimmed);
    if (vaultFile) return { url: this.app.vault.getResourcePath(vaultFile), kind, hostedSite: null, reason: null };
    if (!isExtensionAllowed(trimmed, this.settings.allowedExtensions))
      return { url: null, kind, hostedSite: null, reason: 'extBlocked' };
    if (!isWithinRoots(trimmed, this.settings.roots)) return { url: null, kind, hostedSite: null, reason: 'notAllowed' };
    if (!this.server.running) return { url: null, kind, hostedSite: null, reason: 'serverOff' };
    if (!fs.existsSync(trimmed)) return { url: null, kind, hostedSite: null, reason: 'notFound' };
    return { url: this.server.urlFor(trimmed), kind, hostedSite: null, reason: null };
  }

  async allowFolderOf(source: string): Promise<void> {
    await this.allowFolder(path.dirname(source));
  }

  async allowFolder(folder: string): Promise<void> {
    const resolved = path.resolve(folder);
    if (isWithinRoots(resolved, this.settings.roots)) return;
    if (this.settings.roots.some((root) => path.resolve(root) === resolved)) return;
    this.settings.roots.push(resolved);
    await this.saveSettings();
    this.server.configure(this.serverConfig());
    new Notice(t('notice.rootAdded', { path: resolved }));
  }

  async addRootFromPicker(): Promise<void> {
    const picked = await pickFilePaths({ directory: true, multiple: false });
    const first = picked?.[0];
    if (!first) return;
    await this.allowFolder(first);
  }

  async regenerateToken(): Promise<void> {
    this.settings.serverToken = generateToken();
    await this.saveSettings();
    await this.applyServerSettings(false);
    new Notice(t('notice.tokenRegenerated'));
  }

  async startServer(notify = true): Promise<boolean> {
    this.server.configure(this.serverConfig());
    try {
      await this.server.start();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      new Notice(t('notice.serverFailed', { error: message }));
      this.updateStatusBar();
      return false;
    }
    this.updateStatusBar();
    this.refreshMediaViews();
    if (notify) new Notice(t('notice.serverStarted', { port: this.server.port }));
    return true;
  }

  async applyServerSettings(notify = true): Promise<void> {
    await this.server.stop();
    if (this.settings.serverEnabled) {
      await this.startServer(notify);
      return;
    }
    this.updateStatusBar();
    this.refreshMediaViews();
    if (notify) new Notice(t('notice.serverOff'));
  }

  private updateStatusBar(): void {
    if (!this.statusBarEl) return;
    this.statusBarEl.setText(this.server.running ? t('statusbar.on', { port: this.server.port }) : t('statusbar.off'));
    this.statusBarEl.toggleClass('is-off', !this.server.running);
  }

  private refreshMediaViews(): void {
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (view instanceof MarkdownView) view.previewMode.rerender(true);
    });
  }

  async createMediaNote(draft: MediaDraft): Promise<TFile | null> {
    const source = draft.mode === 'url' ? draft.url.trim() : draft.path.trim();
    if (!source) {
      new Notice(t('err.needsSource'));
      return null;
    }
    const sourceType: SourceType = draft.mode;
    const kind = kindForSource(source, sourceType);
    const title = draft.title.trim() || titleFromSource(source);
    const start = parseTime(draft.start) ?? 0;
    const tags = [
      ...new Set(
        [...draft.tags.split(','), ...this.settings.defaultTags]
          .map((tag) => tag.trim().replace(/^#/, ''))
          .filter((tag) => tag.length > 0),
      ),
    ];
    if (sourceType === 'file' && draft.allowFolder) await this.allowFolder(path.dirname(source));
    const folder = await ensureFolder(this.app, draft.folderPath);
    const created = formatDateTime(new Date());
    const base = noteNameFromPattern(this.settings.noteNamePattern, {
      title: sanitizeFileName(title),
      date: created.slice(0, 10),
      kind,
      src: sanitizeFileName(titleFromSource(source)),
    });
    const name = uniqueNoteName(childNames(this.app, folder), base);
    const target = normalizePath(folder.isRoot() ? `${name}.md` : `${folder.path}/${name}.md`);
    const template = resolveTemplate(this.settings.templates, draft.templateId, this.settings.defaultTemplateId);
    const resolved = this.resolveSource(source);
    if (resolved.hostedSite === 'embed' && !this.mediaExtendedActive()) new Notice(t('notice.mxMissing'));
    const content = renderNote({
      title,
      source,
      sourceType,
      kind,
      start,
      tags,
      created,
      template: template.body,
      templateName: template.name,
      embedMode:
        this.settings.embedMode === 'media-extended' && !this.mediaExtendedActive() ? 'player' : this.settings.embedMode,
      streamUrl: resolved.url,
      mxUri: this.mediaExtendedActive() ? mxOpenUri(source, sourceType, start) : null,
      blockHeight: this.settings.blockHeight,
      hostedSite: resolved.hostedSite,
    });
    const file = await this.app.vault.create(target, content);
    if (draft.addIndex) await this.updateFolderIndex(folder, file);
    if (draft.openAfter) await this.app.workspace.getLeaf(this.settings.openInNewTab ? 'tab' : false).openFile(file);
    new Notice(t('notice.created', { name: file.basename }));
    return file;
  }

  private async updateFolderIndex(folder: TFolder, file: TFile): Promise<void> {
    try {
      const indexName = `${this.settings.folderIndexName}.md`;
      const indexPath = normalizePath(folder.isRoot() ? indexName : `${folder.path}/${indexName}`);
      const existing = this.app.vault.getAbstractFileByPath(indexPath);
      const indexFile =
        existing instanceof TFile ? existing : await this.app.vault.create(indexPath, '');
      const heading = folder.isRoot() ? '/' : folder.name;
      await this.app.vault.process(indexFile, (content) => appendIndexEntry(content, heading, `[[${file.basename}]]`));
    } catch (error) {
      console.error('[ext-media-notes] folder index update failed', error);
      new Notice(t('notice.indexFailed'));
    }
  }

  async copyActiveStreamUrl(): Promise<void> {
    const parsed = await this.activeMedia();
    if (!parsed) return;
    const resolved = this.resolveSource(parsed.block.src);
    if (!resolved.url) {
      new Notice(t('notice.noMedia'));
      return;
    }
    await this.copyText(resolved.url);
  }

  async openActiveInMediaExtended(): Promise<void> {
    if (!this.mediaExtendedActive()) {
      new Notice(t('notice.mxMissing'));
      return;
    }
    const parsed = await this.activeMedia();
    if (!parsed) return;
    this.openInMediaExtended(parsed.block.src, parsed.sourceType, parsed.block.start ?? null);
  }

  private async activeMedia(): Promise<{ block: PlayerBlock; sourceType: SourceType } | null> {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice(t('notice.noActiveNote'));
      return null;
    }
    const block = await this.readFirstBlock(file);
    if (!block?.src) {
      new Notice(t('notice.noMedia'));
      return null;
    }
    return { block, sourceType: isHttpUrl(block.src) ? 'url' : 'file' };
  }

  openInMediaExtended(source: string, sourceType: SourceType, start: number | null): void {
    openUriExternally(mxOpenUri(source, sourceType, start));
  }

  /**
   * Opens a site page for sign-in or playback. In `app` mode it asks for an Obsidian window, which
   * shares the vault session; the plugin keeps no credentials and makes no automated requests.
   */
  openSitePage(url: string): void {
    openWebPage(url, this.settings.siteOpenMode);
  }

  /** Opens a file with the configured external player (Haruna by default), resuming at `start`. */
  async openInExternalPlayer(absPath: string, start: number | null = null): Promise<void> {
    const player = playerById(this.settings.players, this.settings.defaultPlayerId);
    const result = await launchPlayer(player, absPath, start);
    if (result === 'ok') return;
    if (result === 'missing') new Notice(t('notice.playerMissing', { command: player.command || player.label }));
    else new Notice(t('notice.playerFailed'));
  }

  async copyText(text: string): Promise<void> {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      new Notice(t('notice.copied'));
    } catch (error) {
      new Notice(String(error));
    }
  }

  private openSettings(): void {
    // Obsidian's settings UI is undocumented; this is the boundary cast.
    const host = this.app as unknown as { setting?: { openTabById(id: string): void } };
    host.setting?.openTabById(this.manifest.id);
  }

  allowedExtensions(): string[] {
    return this.settings.allowedExtensions.length > 0 ? this.settings.allowedExtensions : DEFAULT_EXTENSIONS;
  }
}
