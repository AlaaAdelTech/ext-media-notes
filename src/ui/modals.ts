import * as fs from 'fs';
import * as path from 'path';
import type { App } from 'obsidian';
import { Modal, Setting, TFolder, type TextComponent } from 'obsidian';
import { t } from '../i18n';
import { hostedSiteOf, isHttpUrl, parseTime, titleFromSource } from '../paths';
import { SITE_ACCOUNTS, siteUrl } from '../sites';
import type { SourceType } from '../settings';
import type ExtMediaPlugin from '../main';
import { FolderSuggestModal } from './folder-suggest';
import { getPathForFile, pickFilePaths, readClipboardText } from './pickers';

export interface MediaDraft {
  mode: SourceType;
  path: string;
  url: string;
  title: string;
  titleTouched: boolean;
  start: string;
  tags: string;
  folderPath: string;
  templateId: string;
  addIndex: boolean;
  openAfter: boolean;
  allowFolder: boolean;
  confirmedMissing: boolean;
}

export interface AddMediaOptions {
  mode: SourceType | 'auto';
  folderPath: string;
  prefill?: string;
}

/** Collects everything needed for one media note; used by the folder menu, the ribbon and the URI handler. */
export class AddMediaModal extends Modal {
  private draft: MediaDraft;
  private errorEl: HTMLElement | null = null;
  private titleComponent: TextComponent | null = null;
  private hostedHintEl: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly plugin: ExtMediaPlugin,
    private readonly options: AddMediaOptions,
  ) {
    super(app);
    const mode: SourceType = options.mode === 'auto' ? 'file' : options.mode;
    const prefill = options.prefill?.trim() ?? '';
    this.draft = {
      mode: prefill && isHttpUrl(prefill) ? 'url' : mode,
      path: mode === 'file' ? prefill : '',
      url: mode === 'url' ? prefill : '',
      title: '',
      titleTouched: false,
      start: '',
      tags: plugin.settings.defaultTags.join(', '),
      folderPath: options.folderPath,
      templateId: plugin.settings.defaultTemplateId,
      addIndex: plugin.settings.folderIndexEnabled,
      openAfter: plugin.settings.openAfterCreate,
      allowFolder: plugin.settings.autoAllowFolder,
      confirmedMissing: false,
    };
  }

  override onOpen(): void {
    this.titleEl.setText(t(`modal.title.${this.options.mode === 'auto' ? 'auto' : this.draft.mode}`));
    this.render();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  private currentSource(): string {
    return this.draft.mode === 'url' ? this.draft.url.trim() : this.draft.path.trim();
  }

  private render(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass('ext-media-modal');

    if (this.options.mode === 'auto') {
      const switchEl = new Setting(contentEl).setName(t('modal.source'));
      const modes: SourceType[] = ['file', 'url'];
      for (const mode of modes) {
        switchEl.addButton((button) => {
          button.setButtonText(t(mode === 'file' ? 'modal.fromDevice' : 'modal.fromLink')).onClick(() => {
            this.draft.mode = mode;
            this.errorEl = null;
            this.render();
          });
          if (mode === this.draft.mode) button.setCta();
        });
      }
    }

    if (this.draft.mode === 'file') this.renderFileRow(contentEl);
    else this.renderUrlRow(contentEl);

    new Setting(contentEl)
      .setName(t('modal.title'))
      .addText((text) => {
        this.titleComponent = text;
        text
          .setPlaceholder(t('modal.titlePlaceholder'))
          .setValue(this.draft.title)
          .onChange((value) => {
            this.draft.title = value;
            this.draft.titleTouched = value.trim().length > 0;
          });
      });

    new Setting(contentEl)
      .setName(t('modal.start'))
      .setDesc(t('modal.startHint'))
      .addText((text) =>
        text.setValue(this.draft.start).onChange((value) => {
          this.draft.start = value;
        }),
      );

    new Setting(contentEl)
      .setName(t('modal.tags'))
      .setDesc(t('modal.tagsHint'))
      .addText((text) =>
        text.setValue(this.draft.tags).onChange((value) => {
          this.draft.tags = value;
        }),
      );

    if (this.plugin.settings.templates.length > 1) {
      new Setting(contentEl)
        .setName(t('modal.template'))
        .setDesc(t('modal.templateHint'))
        .addDropdown((dropdown) => {
          for (const template of this.plugin.settings.templates) {
            dropdown.addOption(template.id, template.name || template.id);
          }
          dropdown.setValue(this.draft.templateId).onChange((value) => {
            this.draft.templateId = value;
          });
        });
    }

    new Setting(contentEl)
      .setName(t('modal.folder'))
      .setDesc(this.draft.folderPath || '/')
      .addButton((button) =>
        button.setButtonText(t('modal.change')).onClick(() => {
          new FolderSuggestModal(this.app, (folder: TFolder) => {
            this.draft.folderPath = folder.path === '/' ? '' : folder.path;
            this.render();
          }).open();
        }),
      );

    new Setting(contentEl).setName(t('modal.addIndex')).addToggle((toggle) =>
      toggle.setValue(this.draft.addIndex).onChange((value) => {
        this.draft.addIndex = value;
      }),
    );

    new Setting(contentEl).setName(t('modal.openAfter')).addToggle((toggle) =>
      toggle.setValue(this.draft.openAfter).onChange((value) => {
        this.draft.openAfter = value;
      }),
    );

    if (this.draft.mode === 'file') {
      new Setting(contentEl).setName(t('modal.allowFolder')).addToggle((toggle) =>
        toggle.setValue(this.draft.allowFolder).onChange((value) => {
          this.draft.allowFolder = value;
        }),
      );
    }

    this.errorEl = contentEl.createDiv({ cls: 'ext-media-modal-error' });
    const actions = contentEl.createDiv({ cls: 'ext-media-modal-actions' });
    actions.createEl('button', {
      cls: 'mod-cta',
      text: this.draft.confirmedMissing ? t('modal.createAnyway') : t('modal.create'),
    }).addEventListener('click', () => void this.submit());
    actions.createEl('button', { text: t('modal.cancel') }).addEventListener('click', () => this.close());
  }

  private renderFileRow(parent: HTMLElement): void {
    new Setting(parent)
      .setName(t('modal.filePath'))
      .setDesc(t('modal.dropHint'))
      .addText((text) =>
        text
          .setPlaceholder(t('modal.filePlaceholder'))
          .setValue(this.draft.path)
          .onChange((value) => {
            this.draft.path = value;
            this.syncTitle();
          }),
      )
      .addButton((button) =>
        button.setButtonText(t('modal.browse')).onClick(async () => {
          const picked = await pickFilePaths({ title: t('modal.filePath') });
          const first = picked?.[0];
          if (first) {
            this.draft.path = first;
            this.syncTitle();
            this.render();
          }
        }),
      );
    const dropZone = parent.createDiv({ cls: 'ext-media-dropzone', text: t('modal.dropHint') });
    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      dropZone.addClass('is-active');
    });
    dropZone.addEventListener('dragleave', () => dropZone.removeClass('is-active'));
    dropZone.addEventListener('drop', (event) => {
      event.preventDefault();
      dropZone.removeClass('is-active');
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      const dropped = getPathForFile(file);
      if (!dropped) return;
      this.draft.path = dropped;
      this.syncTitle();
      this.render();
    });
  }

  private renderUrlRow(parent: HTMLElement): void {
    new Setting(parent)
      .setName(t('modal.url'))
      .addText((text) =>
        text
          .setPlaceholder(t('modal.urlPlaceholder'))
          .setValue(this.draft.url)
          .onChange((value) => {
            this.draft.url = value;
            this.updateUrlHint();
            this.syncTitle();
          }),
      )
      .addButton((button) =>
        button.setButtonText(t('menu.fromClipboard')).onClick(async () => {
          const clipboard = await readClipboardText();
          if (!clipboard.trim()) return;
          this.draft.url = clipboard.trim();
          this.updateUrlHint();
          this.syncTitle();
          this.render();
        }),
      );
    this.hostedHintEl = parent.createDiv({ cls: 'ext-media-hint' });
    this.updateUrlHint();
  }

  /** Names the platform handling of the typed URL, so a link-only note is never a surprise. */
  private updateUrlHint(): void {
    const site = hostedSiteOf(this.draft.url.trim());
    this.hostedHintEl?.setText(site ? t(site === 'embed' ? 'modal.siteEmbed' : 'modal.siteBrowser') : '');
  }

  private syncTitle(): void {
    if (this.draft.titleTouched) return;
    const source = this.currentSource();
    if (source.length === 0) return;
    this.draft.title = titleFromSource(source);
    this.titleComponent?.setValue(this.draft.title);
  }

  private validate(): string | null {
    const source = this.currentSource();
    if (source.length === 0) return t('err.needsSource');
    if (this.draft.mode === 'url') {
      if (!isHttpUrl(source)) return t('err.badUrl');
    } else {
      if (!path.isAbsolute(source)) return t('err.badPath');
      if (!fs.existsSync(source) && !this.draft.confirmedMissing) {
        this.draft.confirmedMissing = true;
        return t('err.missingFile');
      }
    }
    if (this.draft.start.trim().length > 0 && parseTime(this.draft.start) === null) return t('err.badTime');
    return null;
  }

  private async submit(): Promise<void> {
    const error = this.validate();
    if (error) {
      if (this.errorEl) this.errorEl.setText(error);
      if (this.draft.confirmedMissing) this.render();
      return;
    }
    const file = await this.plugin.createMediaNote(this.draft);
    if (!file) {
      if (this.errorEl) this.errorEl.setText(t('err.needsSource'));
      return;
    }
    this.close();
  }
}

/**
 * Lists the curated learning sites and opens one page at a time. Signing in happens on the site's
 * own page: the plugin stores no credentials, downloads nothing and sends no automated requests.
 */
export class LoginModal extends Modal {
  constructor(
    app: App,
    private readonly plugin: ExtMediaPlugin,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.modalEl.addClass('ext-media-login');
    this.titleEl.setText(t('login.title'));
    const { contentEl } = this;
    contentEl.createEl('p', { cls: 'ext-media-hint', text: t('login.intro') });
    for (const account of SITE_ACCOUNTS) {
      new Setting(contentEl)
        .setName(account.label)
        .setDesc(account.host)
        .addButton((button) =>
          button.setButtonText(t('login.signIn')).onClick(() => this.plugin.openSitePage(siteUrl(account))),
        );
    }
    contentEl.createEl('p', { cls: 'ext-media-hint', text: t('login.safety') });
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}
