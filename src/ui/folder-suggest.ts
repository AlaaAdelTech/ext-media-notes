import type { App } from 'obsidian';
import { FuzzySuggestModal, TFolder } from 'obsidian';
import { t } from '../i18n';

export class FolderSuggestModal extends FuzzySuggestModal<TFolder> {
  constructor(
    app: App,
    private readonly onChoose: (folder: TFolder) => void,
  ) {
    super(app);
    this.setPlaceholder(t('settings.defaultFolder'));
  }

  override getItems(): TFolder[] {
    return this.app.vault
      .getAllLoadedFiles()
      .filter((file): file is TFolder => file instanceof TFolder)
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  override getItemText(folder: TFolder): string {
    return folder.isRoot() ? '/' : folder.path;
  }

  override onChooseItem(folder: TFolder): void {
    this.onChoose(folder);
  }
}
