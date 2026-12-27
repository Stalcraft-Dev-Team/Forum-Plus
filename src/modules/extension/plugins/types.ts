export type PluginStatus = 'active' | 'soon';

export interface PluginStorageApi {
  readonly prefix: string;
  get: (keys: string | string[]) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<boolean>;
  /** Меняет settings модуля в очереди стартовых наборов. undefined пропускает запись. */
  updateSettings: (edit: (current: unknown) => object | undefined) => Promise<boolean>;
  remove: (keys: string | string[]) => Promise<boolean>;
  readLegacy: (keys: string | string[]) => Promise<Record<string, unknown>>;
}

export interface PluginPanelRegistration {
  title: string;
  subtitle?: string;
  render: (container: HTMLElement) => void;
  onClose?: () => void;
}

export interface PluginContext {
  readonly pluginId: string;
  readonly storage: PluginStorageApi;
  registerStyle: (cssText: string) => HTMLStyleElement | null;
  observeDom: (callback: (mutations: MutationRecord[]) => void) => () => void;
  onCleanup: (cleanupFn: () => void) => void;
  registerPanel: (config: PluginPanelRegistration) => void;
  openPanel: () => void;
  closePanel: () => void;
  refreshPanel: () => void;
  isSandbox: () => boolean;
  notify: (message: string) => void;
}

export interface ForumPlusPlugin {
  id: string;
  name: string;
  author: string;
  description: string;
  version: string;
  status?: PluginStatus;
  enabledByDefault: boolean;
  init: (ctx: PluginContext) => void;
  destroy?: () => void;
}

export interface PluginSnapshot {
  id: string;
  name: string;
  author: string;
  description: string;
  version: string;
  status: PluginStatus;
  enabled: boolean;
  hasPanel: boolean;
  hasDestroy: boolean;
  hasError: boolean;
}

export interface PluginLoaderApi {
  readonly STORAGE_KEY: 'fpp_enabled_modules';
  initAll: (options?: {
    onStatus?: (msg: string) => void;
    onSelectionChange?: () => void;
    anchorPanel?: HTMLElement | null;
    globalEnabled?: boolean;
  }) => Promise<void>;
  setGlobalEnabled: (enabled: boolean) => void;
  getSnapshots: () => PluginSnapshot[];
  setModuleEnabled: (pluginId: string, enabled: boolean) => Promise<{ ok: boolean; needsReload?: boolean }>;
  setModuleSelection: (enabledIds: string[], persistPatch?: (patch: Record<string, boolean>) => Promise<boolean>, changedIds?: string[]) => Promise<boolean>;
  openModulePanel: (pluginId: string) => boolean;
  closeModulePanel: () => void;
  getOpenPanelPluginId: () => string;
  syncPanelTheme: (themeId: string, anchorPanel?: HTMLElement | null) => void;
}
