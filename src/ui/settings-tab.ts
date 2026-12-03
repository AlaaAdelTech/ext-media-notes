import type { App } from 'obsidian';
import { PluginSettingTab, Setting } from 'obsidian';
import { t } from '../i18n';
import { DEFAULT_EXTENSIONS, HOSTED_PLATFORMS } from '../paths';
import { PLAYER_PRESETS, SYSTEM_PLAYER_ID } from '../players';
import { newTemplate } from '../templates';
import type { EmbedMode, Lang, SiteOpenMode } from '../settings';
import type ExtMediaPlugin from '../main';
import { FolderSuggestModal } from './folder-suggest';
import { LoginModal } from './modals';

export class ExtMediaSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: ExtMediaPlugin,
  ) {
    super(app, plugin);
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass('ext-media-settings');

    this.renderGeneral(containerEl);
    this.renderServer(containerEl);
    this.renderMediaExtended(containerEl);
    this.renderSites(containerEl);
    this.renderAccounts(containerEl);
    this.renderTemplates(containerEl);
    this.renderPlayers(containerEl);
    this.renderIndex(containerEl);
    this.renderHelp(containerEl);
  }

  private renderGeneral(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.general')).setHeading();

    new Setting(containerEl)
      .setName(t('settings.language'))
      .setDesc(t('settings.language.desc'))
      .addDropdown((dropdown) =>
        dropdown
          .addOption('ar', 'العربية')
          .addOption('en', 'English')
          .setValue(this.plugin.settings.language)
          .onChange(async (value) => {
            this.plugin.settings.language = value as Lang;
            await this.plugin.saveSettings();
            this.display();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.embedMode'))
      .setDesc(t('settings.embedMode.desc'))
      .addDropdown((dropdown) =>
        dropdown
          .addOption('player', t('settings.embedMode.player'))
          .addOption('media-extended', t('settings.embedMode.mx'))
          .addOption('html', t('settings.embedMode.html'))
          .setValue(this.plugin.settings.embedMode)
          .onChange(async (value) => {
            this.plugin.settings.embedMode = value as EmbedMode;
            await this.plugin.saveSettings();
          }),
      );

    containerEl.createDiv({ cls: 'ext-media-hint', text: t('settings.embedMode.hint') });

    new Setting(containerEl)
      .setName(t('settings.openInNewTab'))
      .setDesc(t('settings.openInNewTab.desc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.openInNewTab).onChange(async (value) => {
          this.plugin.settings.openInNewTab = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName(t('settings.openAfterCreate')).addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.openAfterCreate).onChange(async (value) => {
        this.plugin.settings.openAfterCreate = value;
        await this.plugin.saveSettings();
      }),
    );

    new Setting(containerEl)
      .setName(t('settings.autoAllowFolder'))
      .setDesc(t('settings.autoAllowFolder.desc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.autoAllowFolder).onChange(async (value) => {
          this.plugin.settings.autoAllowFolder = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(t('settings.defaultFolder'))
      .setDesc(`${t('settings.defaultFolder.desc')} — ${this.plugin.settings.defaultFolder || '/'}`)
      .addButton((button) =>
        button.setButtonText(t('settings.defaultFolder.choose')).onClick(() => {
          new FolderSuggestModal(this.app, async (folder) => {
            await this.plugin.setDefaultFolder(folder.path);
            this.display();
          }).open();
        }),
      )
      .addExtraButton((button) =>
        button
          .setIcon('x')
          .setTooltip(t('modal.cancel'))
          .onClick(async () => {
            await this.plugin.setDefaultFolder('');
            this.display();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.noteNamePattern'))
      .setDesc(t('settings.noteNamePattern.desc'))
      .addText((text) =>
        text.setValue(this.plugin.settings.noteNamePattern).onChange(async (value) => {
          this.plugin.settings.noteNamePattern = value.trim() || '{{title}}';
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl)
      .setName(t('settings.defaultTags'))
      .setDesc(t('settings.defaultTags.desc'))
      .addText((text) =>
        text.setValue(this.plugin.settings.defaultTags.join(', ')).onChange(async (value) => {
          this.plugin.settings.defaultTags = value
            .split(',')
            .map((tag) => tag.trim().replace(/^#/, ''))
            .filter((tag) => tag.length > 0);
          await this.plugin.saveSettings();
        }),
      );
  }

  private renderServer(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.server')).setHeading();

    const status = this.plugin.server.running
      ? t('notice.serverStarted', { port: this.plugin.server.port })
      : t('notice.serverOff');

    new Setting(containerEl)
      .setName(t('settings.status'))
      .setDesc(status)
      .addButton((button) =>
        button.setButtonText(t('settings.restart')).onClick(async () => {
          await this.plugin.applyServerSettings(true);
          this.display();
        }),
      );

    new Setting(containerEl)
      .setName(t('settings.serverEnabled'))
      .setDesc(t('settings.serverEnabled.desc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.serverEnabled).onChange(async (value) => {
          this.plugin.settings.serverEnabled = value;
          await this.plugin.saveSettings();
          await this.plugin.applyServerSettings(true);
          this.display();
        }),
      );

    new Setting(containerEl)
      .setName(t('settings.port'))
      .setDesc(t('settings.port.desc'))
      .addText((text) =>
        text
          .setValue(String(this.plugin.settings.serverPort))
          .setPlaceholder(String(this.plugin.settings.serverPort))
          .onChange(async (value) => {
            const port = Number(value.trim());
            if (!Number.isInteger(port) || port < 1024 || port > 65535) return;
            this.plugin.settings.serverPort = port;
            await this.plugin.saveSettings();
            await this.plugin.applyServerSettings(true);
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.token'))
      .setDesc(t('settings.token.desc'))
      .addButton((button) =>
        button.setButtonText(t('settings.token.copy')).onClick(async () => {
          await this.plugin.copyText(this.plugin.settings.serverToken);
        }),
      )
      .addButton((button) =>
        button.setButtonText(t('settings.token.regenerate')).onClick(async () => {
          await this.plugin.regenerateToken();
          this.display();
        }),
      );

    new Setting(containerEl).setName(t('settings.roots')).setDesc(t('settings.roots.desc')).addButton((button) =>
      button.setButtonText(t('settings.roots.add')).onClick(async () => {
        await this.plugin.addRootFromPicker();
        this.display();
      }),
    );

    if (this.plugin.settings.roots.length === 0) {
      containerEl.createDiv({ cls: 'ext-media-hint', text: t('settings.roots.empty') });
    }
    for (const root of [...this.plugin.settings.roots]) {
      new Setting(containerEl).setName(root).addExtraButton((button) =>
        button
          .setIcon('trash')
          .setTooltip(t('modal.cancel'))
          .onClick(async () => {
            this.plugin.settings.roots = this.plugin.settings.roots.filter((entry) => entry !== root);
            await this.plugin.saveSettings();
            await this.plugin.applyServerSettings(false);
            this.display();
          }),
      );
    }

    new Setting(containerEl)
      .setName(t('settings.allowedExtensions'))
      .setDesc(`${t('settings.allowedExtensions.desc')} (${DEFAULT_EXTENSIONS.join(' ')})`)
      .addText((text) =>
        text.setValue(this.plugin.settings.allowedExtensions.join(', ')).onChange(async (value) => {
          this.plugin.settings.allowedExtensions = value
            .split(',')
            .map((extension) => extension.trim().toLowerCase())
            .filter((extension) => extension.length > 0)
            .map((extension) => (extension.startsWith('.') ? extension : `.${extension}`));
          await this.plugin.saveSettings();
          await this.plugin.applyServerSettings(false);
        }),
      );
  }

  private renderMediaExtended(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.mx')).setHeading();
    const info = this.plugin.mxInfo();

    new Setting(containerEl)
      .setName(t('settings.mxEnabled'))
      .setDesc(t('settings.mxEnabled.desc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.mediaExtendedEnabled).onChange(async (value) => {
          this.plugin.settings.mediaExtendedEnabled = value;
          await this.plugin.saveSettings();
        }),
      );

    containerEl.createDiv({
      cls: 'ext-media-hint',
      text: info.enabled ? t('settings.mxDetected', { version: info.version ?? '?' }) : t('settings.mxNotDetected'),
    });
  }

  private renderSites(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.sites')).setHeading();
    containerEl.createDiv({ cls: 'ext-media-hint', text: t('settings.sites.embed') });
    containerEl.createDiv({ cls: 'ext-media-hint', text: HOSTED_PLATFORMS.embed.join(' · ') });
    containerEl.createDiv({ cls: 'ext-media-hint', text: t('settings.sites.browser') });
    containerEl.createDiv({ cls: 'ext-media-hint', text: HOSTED_PLATFORMS.browser.join(' · ') });
  }

  private renderAccounts(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.accounts')).setHeading();

    new Setting(containerEl)
      .setName(t('settings.siteOpenMode'))
      .setDesc(t('settings.siteOpenMode.desc'))
      .addDropdown((dropdown) =>
        dropdown
          .addOption('app', t('settings.siteOpenMode.app'))
          .addOption('external', t('settings.siteOpenMode.external'))
          .setValue(this.plugin.settings.siteOpenMode)
          .onChange(async (value) => {
            this.plugin.settings.siteOpenMode = value as SiteOpenMode;
            await this.plugin.saveSettings();
          }),
      );

    new Setting(containerEl)
      .setName(t('settings.accounts.open'))
      .setDesc(t('settings.accounts.hint'))
      .addButton((button) =>
        button.setButtonText(t('login.title')).onClick(() => new LoginModal(this.app, this.plugin).open()),
      );
  }

  private renderTemplates(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.templates')).setHeading();

    new Setting(containerEl)
      .setName(t('settings.templates.default'))
      .setDesc(t('settings.templates.default.desc'))
      .addDropdown((dropdown) => {
        for (const template of this.plugin.settings.templates) {
          dropdown.addOption(template.id, template.name || template.id);
        }
        dropdown.setValue(this.plugin.settings.defaultTemplateId).onChange(async (value) => {
          this.plugin.settings.defaultTemplateId = value;
          await this.plugin.saveSettings();
        });
      })
      .addButton((button) =>
        button.setButtonText(t('settings.templates.add')).onClick(async () => {
          this.plugin.settings.templates = [...this.plugin.settings.templates, newTemplate(this.plugin.settings.templates)];
          await this.plugin.saveSettings();
          this.display();
        }),
      );

    containerEl.createDiv({ cls: 'ext-media-hint', text: t('settings.templates.hint') });

    for (const template of this.plugin.settings.templates) {
      const nameSetting = new Setting(containerEl)
        .setName(t('settings.templates.name'))
        .setDesc(template.id)
        .addText((text) =>
          text.setValue(template.name).onChange(async (value) => {
            template.name = value;
            await this.plugin.saveSettings();
          }),
        );
      if (this.plugin.settings.templates.length > 1) {
        nameSetting.addExtraButton((button) =>
          button.setIcon('trash').setTooltip(t('settings.templates.remove')).onClick(async () => {
            this.plugin.settings.templates = this.plugin.settings.templates.filter((entry) => entry.id !== template.id);
            await this.plugin.saveSettings();
            this.display();
          }),
        );
      }
      const body = containerEl.createEl('textarea', { cls: 'ext-media-template' });
      body.rows = 8;
      body.value = template.body;
      body.addEventListener('change', () => {
        template.body = body.value;
        void this.plugin.saveSettings();
      });
    }
  }

  private renderPlayers(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.players')).setHeading();

    new Setting(containerEl)
      .setName(t('settings.players.default'))
      .setDesc(t('settings.players.default.desc'))
      .addDropdown((dropdown) => {
        for (const player of this.plugin.settings.players) {
          dropdown.addOption(player.id, player.label || player.command);
        }
        dropdown.setValue(this.plugin.settings.defaultPlayerId).onChange(async (value) => {
          this.plugin.settings.defaultPlayerId = value;
          await this.plugin.saveSettings();
        });
      });

    const missing = PLAYER_PRESETS.filter(
      (preset) => !this.plugin.settings.players.some((player) => player.id === preset.id),
    );
    if (missing.length > 0) {
      const presets = new Setting(containerEl).setName(t('settings.players.presets'));
      for (const preset of missing) {
        presets.addButton((button) =>
          button.setButtonText(preset.label).onClick(async () => {
            this.plugin.settings.players = [...this.plugin.settings.players, { ...preset }];
            await this.plugin.saveSettings();
            this.display();
          }),
        );
      }
    }

    new Setting(containerEl)
      .setName(t('settings.players.add'))
      .setDesc(t('settings.players.hint'))
      .addButton((button) =>
        button.setButtonText('+').onClick(async () => {
          this.plugin.settings.players = [
            ...this.plugin.settings.players,
            { id: `player-${Date.now().toString(36)}`, label: t('settings.players.command'), command: '', args: ['{file}'] },
          ];
          await this.plugin.saveSettings();
          this.display();
        }),
      );

    for (const player of this.plugin.settings.players) {
      if (player.id === SYSTEM_PLAYER_ID) {
        new Setting(containerEl).setName(player.label).setDesc(t('settings.players.system'));
        continue;
      }
      new Setting(containerEl)
        .setName(player.label || player.command)
        .setDesc(`${t('settings.players.command')}: ${player.command || '—'}`)
        .addText((text) => {
          text.setPlaceholder(t('settings.players.label')).setValue(player.label).onChange(async (value) => {
            player.label = value;
            await this.plugin.saveSettings();
          });
        })
        .addText((text) => {
          text.setPlaceholder('haruna').setValue(player.command).onChange(async (value) => {
            player.command = value.trim();
            await this.plugin.saveSettings();
          });
        })
        .addText((text) => {
          text.setPlaceholder('--start={time} {file}').setValue(player.args.join(' ')).onChange(async (value) => {
            player.args = value.split(/\s+/).filter((entry) => entry.length > 0);
            await this.plugin.saveSettings();
          });
        })
        .addExtraButton((button) =>
          button.setIcon('trash').setTooltip(t('settings.templates.remove')).onClick(async () => {
            if (this.plugin.settings.players.length <= 1) return;
            this.plugin.settings.players = this.plugin.settings.players.filter((entry) => entry.id !== player.id);
            await this.plugin.saveSettings();
            this.display();
          }),
        );
    }
  }

  private renderIndex(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.index')).setHeading();

    new Setting(containerEl)
      .setName(t('settings.indexEnabled'))
      .setDesc(t('settings.indexEnabled.desc'))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.folderIndexEnabled).onChange(async (value) => {
          this.plugin.settings.folderIndexEnabled = value;
          await this.plugin.saveSettings();
        }),
      );

    new Setting(containerEl).setName(t('settings.indexName')).addText((text) =>
      text.setValue(this.plugin.settings.folderIndexName).onChange(async (value) => {
        this.plugin.settings.folderIndexName = value.trim() || '_media-index';
        await this.plugin.saveSettings();
      }),
    );

    new Setting(containerEl)
      .setName(t('settings.blockHeight'))
      .setDesc(t('settings.blockHeight.desc'))
      .addText((text) =>
        text.setValue(String(this.plugin.settings.blockHeight)).onChange(async (value) => {
          const height = Number(value.trim());
          if (!Number.isFinite(height) || height < 0) return;
          this.plugin.settings.blockHeight = Math.floor(height);
          await this.plugin.saveSettings();
        }),
      );
  }

  private renderHelp(containerEl: HTMLElement): void {
    new Setting(containerEl).setName(t('settings.help')).setHeading();
    const help = containerEl.createDiv({ cls: 'ext-media-hint ext-media-help' });
    for (const line of t('settings.help.body').split('\n')) help.createDiv({ text: line });
  }
}
