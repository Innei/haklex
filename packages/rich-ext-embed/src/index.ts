// Node (base, read-only)
export type { SerializedEmbedNode } from './nodes/EmbedNode';
export { $createEmbedNode, $isEmbedNode, EmbedNode } from './nodes/EmbedNode';

// Node (edit)
export { $createEmbedEditNode, $isEmbedEditNode, EmbedEditNode } from './nodes/EmbedEditNode';

// Node collections
export { embedEditNodes, embedNodes } from './nodes';

// Plugin
export { INSERT_EMBED_COMMAND } from './commands';
export type { EmbedPluginProps } from './EmbedPlugin';
export { EmbedPlugin } from './EmbedPlugin';

// Renderers
export type { EmbedLinkRendererProps } from './renderers/EmbedLinkRenderer';
export { EmbedLinkRenderer } from './renderers/EmbedLinkRenderer';
export type { EmbedStaticRendererProps } from './renderers/EmbedStaticRenderer';
export { EmbedStaticRenderer } from './renderers/EmbedStaticRenderer';

// Extensibility context
export type { EmbedRendererComponent, EmbedRendererMap } from './context/EmbedRendererContext';
export { EmbedRendererProvider, useEmbedRenderers } from './context/EmbedRendererContext';

// Matchers
export type { EmbedType } from './url-matchers';
export {
  createSelfThinkingMatcher,
  isAppleMusicUrl,
  isBilibiliVideoUrl,
  isCodesandboxUrl,
  isGistUrl,
  isGithubFilePreviewUrl,
  isSpotifyUrl,
  isTweetUrl,
  isYoutubeUrl,
  matchEmbedUrl,
} from './url-matchers';
