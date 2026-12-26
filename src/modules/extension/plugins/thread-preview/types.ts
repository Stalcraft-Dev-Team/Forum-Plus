export interface ReactionInfo {
  id: string;
  identifier: string;
  display?: string | null;
  uc: string | null;
  url: string | null;
  type: string;
  enabled: boolean;
}

export interface ThreadPreviewMedia {
  src: string;
  alt: string;
}

export interface ThreadPreviewData {
  discussionId: string;
  title: string;
  url: string;
  firstPostId: string;
  firstPostNumber: number | null;
  authorName: string;
  authorAvatar: string;
  authorColor: string;
  createdAt: string;
  replyCount: number;
  bodyHtml: string;
  plainExcerpt: string;
  images: ThreadPreviewMedia[];
  reactionCounts: Record<string, number>;
  userReaction: string | null;
  canReact: boolean;
}

export interface ThreadPreviewSettings {
  enabled: boolean;
  triggerMode: 'hover' | 'button';
  hoverDelayMs: number;
  showImages: boolean;
  showReactions: boolean;
}

export const DEFAULT_PREVIEW_SETTINGS: ThreadPreviewSettings = {
  enabled: true,
  triggerMode: 'button',
  hoverDelayMs: 280,
  showImages: true,
  showReactions: true,
};

export function normalizePreviewSettings(raw: unknown): ThreadPreviewSettings {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const delayNum = Number(s.hoverDelayMs);
  return {
    enabled: s.enabled !== false,
    triggerMode:
      s.triggerMode === 'button' || s.triggerMode === 'hover' ? s.triggerMode : DEFAULT_PREVIEW_SETTINGS.triggerMode,
    hoverDelayMs: Number.isFinite(delayNum) ? Math.max(100, Math.min(800, Math.round(delayNum))) : 280,
    showImages: s.showImages !== false,
    showReactions: s.showReactions !== false,
  };
}
