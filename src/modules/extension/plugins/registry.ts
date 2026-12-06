import { quickReactionPlugin } from './quick-reaction';
import { threadPreviewPlugin } from './thread-preview';
import { trueIgnorePlugin } from './true-ignore';
import { zoneAnonymizerPlugin } from './zone-anonymizer';
import type { ForumPlusPlugin } from './types';

export type { ForumPlusPlugin, PluginContext, PluginSnapshot } from './types';

export const PLUGIN_REGISTRY: ForumPlusPlugin[] = [
  quickReactionPlugin,
  threadPreviewPlugin,
  trueIgnorePlugin,
  zoneAnonymizerPlugin,
];

export function getPluginById(pluginId: string): ForumPlusPlugin | undefined {
  return PLUGIN_REGISTRY.find((p) => p.id === pluginId);
}
