export { CorePlugins } from './components/CorePlugins';
export { NestedEditorCorePlugins } from './components/decorators/NestedEditorCorePlugins';
export { useNestedEditorSync } from './components/decorators/useNestedEditorSync';
export type { LinkFaviconProps } from './components/LinkFavicon';
export { LinkFavicon } from './components/LinkFavicon';
export { RichEditor } from './components/RichEditor';
export type { RichEditorShellProps } from './components/RichEditorShell';
export { RichEditorShell } from './components/RichEditorShell';
export { getVariantClass } from './components/utils';
export type { BlockLocator } from './context/BlockLocator';
export { getBlockLocator, useBlockLocator } from './context/BlockLocator';
export type { ColorScheme } from './context/ColorSchemeContext';
export { useColorScheme } from './context/ColorSchemeContext';
export { ColorSchemeProvider } from './context/ColorSchemeProvider';
export type { DocumentBlocks } from './context/EditorBlockContext';
export {
  useEditorBlock,
  useEditorBlock as useVirtualizedBlock,
} from './context/EditorBlockContext';
export {
  ActiveEditorScope,
  EditorSurfacePlugin,
  EditorSurfacePlugins,
} from './context/EditorSurface';
export type { EditorSurfaceProps } from './context/EditorSurfaceContext';
export { useActiveEditor } from './context/EditorSurfaceContext';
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
export type { NestedEditorPluginsProviderProps } from './context/NestedEditorPluginsContext';
export { useNestedEditorPlugins } from './context/NestedEditorPluginsContext';
export { NestedEditorPluginsProvider } from './context/NestedEditorPluginsProvider';
export type { RendererMode } from './context/RendererConfigContext';
export { useRendererConfig, useRendererMode, useVariant } from './context/RendererConfigContext';
export { RendererConfigProvider } from './context/RendererConfigProvider';
export type { TextSelectionStore, TextSelectionStoreState } from './context/TextSelectionContext';
export {
  createTextSelectionStore,
  useTextSelectionSnapshot,
  useTextSelectionStore,
} from './context/TextSelectionContext';
export { TextSelectionStoreProvider } from './context/TextSelectionStoreProvider';
export type { DocumentFind, DocumentFindOptions, DocumentFindSnapshot } from './find';
export { createDocumentFind, useDocumentFind } from './find';
export { createNestedEditor, NESTED_EDITOR_NODES } from './nodes/shared';
export { blockIdState } from './plugins/block-id-state';
export { VirtualizationPlugin } from './plugins/VirtualizationPlugin';
export * from './styles';
export type { RichEditorProps, RichEditorVariant } from './types';
export type { RendererConfig } from './types/renderer-config';
export {
  ALERT_NODE_KEY,
  BANNER_NODE_KEY,
  CODE_BLOCK_NODE_KEY,
  FILE_NODE_KEY,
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
export { getBlockElement, getDropTargetBlock, getNearestBlockByY } from './utils/block-dom';
export type {
  AnchorError,
  AnchorResult,
  BlockAnchor,
  CommentAnchor,
  RangeAnchor,
} from './utils/comment-anchor';
export {
  $getRootBlock,
  $getTextOffsetInBlock,
  $resolveSelectionPoint,
  buildBlockAnchor,
  buildRangeAnchor,
} from './utils/comment-anchor';
export { registerNestedEditorSync } from './utils/nested-editor-sync';
export type { DOMSelectionTarget, TextSelectionSnapshot } from './utils/text-selection';
export {
  $captureTextSelection,
  $captureTextSelectionFromRangeSelection,
  $restoreTextSelection,
  createDOMRangeFromTextSelection,
  findDOMPointByTextOffset,
  getBlockElementById,
  getDOMRectFromTextSelection,
  getTextOffsetFromDOMPoint,
} from './utils/text-selection';
export { TEXT_SELECTION_HIGHLIGHT_NAME } from './utils/text-selection-constants';
export type { EditorVirtualization, EditorVirtualizationOptions } from './virtualization/types';
