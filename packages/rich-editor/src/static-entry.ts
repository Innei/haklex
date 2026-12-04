// Static entry point for SSR engine - includes editorTheme (has Lexical types)
export { LinkFavicon } from './components/LinkFavicon';
export { createRendererDecoration } from './components/renderer-decoration';
export type { RubyRendererProps } from './components/renderers/RubyRenderer';
export { RubyRenderer } from './components/renderers/RubyRenderer';
export type { TagRendererProps } from './components/renderers/TagRenderer';
export { TagRenderer } from './components/renderers/TagRenderer';
export type { RendererKey } from './components/RendererWrapper';
export { RendererWrapper } from './components/RendererWrapper';
export { getVariantClass } from './components/utils';
export { allNodes, builtinNodes, customNodes } from './config';
export type { ColorScheme } from './context/ColorSchemeContext';
export { useColorScheme } from './context/ColorSchemeContext';
export { ColorSchemeProvider } from './context/ColorSchemeProvider';
export type { DocumentBlocks } from './context/EditorBlockContext';
export {
  useEditorBlock,
  useEditorBlock as useVirtualizedBlock,
} from './context/EditorBlockContext';
export { useExtraNodes } from './context/ExtraNodesContext';
export { ExtraNodesProvider } from './context/ExtraNodesProvider';
export type { FootnoteDefinitionsContextValue } from './context/FootnoteDefinitionsContext';
export {
  useFootnoteContent,
  useFootnoteDefinitions,
  useFootnoteDisplayNumber,
} from './context/FootnoteDefinitionsContext';
export { FootnoteDefinitionsProvider } from './context/FootnoteDefinitionsProvider';
export type { RenderEditorStateFn } from './context/NestedContentRendererContext';
export {
  NestedContentRendererProvider,
  useNestedContentRenderer,
  useOptionalNestedContentRenderer,
} from './context/NestedContentRendererContext';
export type { RendererMode } from './context/RendererConfigContext';
export { useRendererConfig, useRendererMode, useVariant } from './context/RendererConfigContext';
export { RendererConfigProvider } from './context/RendererConfigProvider';
export { articleVariant } from './styles/article.css';
export { chatVariant } from './styles/chat.css';
export { commentVariant } from './styles/comment.css';
export { detailsClassNames, detailsStyles } from './styles/details.css';
export { gridClassNames, gridStyles } from './styles/grid.css';
export { katexClassNames, katexStyles } from './styles/katex.css';
export { noteVariant } from './styles/note.css';
export {
  richContent,
  semanticClassNames,
  type SharedStyleKey,
  sharedStyles,
} from './styles/shared.css';
export { editorTheme } from './styles/theme';
export type { RichEditorVariant } from './types';
export type { RendererConfig } from './types/renderer-config';
export {
  ALERT_NODE_KEY,
  BANNER_NODE_KEY,
  CODE_BLOCK_NODE_KEY,
  FOOTNOTE_NODE_KEY,
  FOOTNOTE_SECTION_NODE_KEY,
  IMAGE_NODE_KEY,
  KATEX_NODE_KEY,
  LINK_CARD_NODE_KEY,
  MENTION_NODE_KEY,
  MERMAID_NODE_KEY,
  RUBY_NODE_KEY,
  TAG_NODE_KEY,
  VIDEO_NODE_KEY,
} from './types/renderer-keys';
export { extractTextContent } from './utils/extractTextContent';
export { normalizeSerializedEditorState } from './utils/normalizeSerializedEditorState';
export { getTagBgColor } from './utils/tag-color';
export {
  articleTheme,
  chatTheme,
  commentTheme,
  noteTheme,
  vars,
} from '@haklex/rich-style-token/styles';
