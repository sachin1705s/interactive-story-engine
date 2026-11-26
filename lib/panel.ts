/**
 * Where a scene's picture lives. A published story ships its panels as
 * static files; a local one draws and resizes them on request.
 */
type Ref = { id: string; published?: boolean; art?: number };

const drawn = (story: Ref, nodeId: string) => `/api/stories/${story.id}/image/${nodeId}${story.art ? `?v=${story.art}` : ""}`;

export const panelSrc = (story: Ref, nodeId: string) =>
  story.published ? `/panels/${story.id}/${nodeId}.webp` : drawn(story, nodeId);

export const thumbSrc = (story: Ref, nodeId: string) =>
  story.published
    ? `/panels/${story.id}/t/${nodeId}.webp`
    : `/_next/image?url=${encodeURIComponent(drawn(story, nodeId))}&w=384&q=75`;

/** A scene's pages; a scene written before pages existed is a single page. */
export const pagesOf = (node: { text: string; imagePrompt: string; pages?: { text: string; imagePrompt: string }[] }) =>
  node.pages?.length ? node.pages : [{ text: node.text, imagePrompt: node.imagePrompt }];

/**
 * Picture key for one page. The last page (the decision) keeps the scene's
 * own picture, so maps and thumbnails stay valid; earlier pages get their own.
 */
export const pageKey = (node: { id: string; pages?: unknown[] }, page: number) =>
  page >= (node.pages?.length ?? 1) - 1 ? node.id : `${node.id}-p${page}`;
