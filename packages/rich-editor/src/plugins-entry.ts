export { CorePlugins } from './components/CorePlugins';
export type { BlockLocator } from './context/BlockLocator';
export { getBlockLocator, useBlockLocator } from './context/BlockLocator';
export {
  ActiveEditorScope,
  EditorSurfacePlugin,
  EditorSurfacePlugins,
} from './context/EditorSurface';
export type { EditorSurfaceProps } from './context/EditorSurfaceContext';
export { useActiveEditor } from './context/EditorSurfaceContext';
export { useFileUpload } from './context/FileUploadContext';
export { FileUploadProvider } from './context/FileUploadProvider';
export {
  type ImagePreprocessContextValue,
  type ImagePreprocessFn,
  type ImagePreprocessSource,
  useImagePreprocess,
} from './context/ImagePreprocessContext';
export { ImagePreprocessProvider } from './context/ImagePreprocessProvider';
export { useImageUpload } from './context/ImageUploadContext';
export { ImageUploadProvider } from './context/ImageUploadProvider';
export { useVideoUpload } from './context/VideoUploadContext';
export { VideoUploadProvider } from './context/VideoUploadProvider';
export { AlertPlugin } from './plugins/AlertPlugin';
export { AutoFocusPlugin } from './plugins/AutoFocusPlugin';
export { AutoLinkPlugin } from './plugins/AutoLinkPlugin';
export { blockIdState } from './plugins/block-id-state';
export { BlockExitPlugin } from './plugins/BlockExitPlugin';
export { BlockIdPlugin } from './plugins/BlockIdPlugin';
export { registerClickBelowCommand } from './plugins/click-below-command';
export { ClickBelowPlugin } from './plugins/ClickBelowPlugin';
export { EditorRefPlugin } from './plugins/EditorRefPlugin';
export {
  type FileUploadEntry,
  setFileUploadEntry,
  useFileUploadEntry,
} from './plugins/file-upload-store';
export {
  type FileUploadFn,
  FileUploadPlugin,
  type FileUploadResult,
} from './plugins/FileUploadPlugin';
export { FootnotePlugin } from './plugins/FootnotePlugin';
export { HorizontalRulePlugin } from './plugins/HorizontalRulePlugin';
export {
  defaultImageUpload,
  type ImageUploadFn,
  type ImageUploadOptions,
  ImageUploadRefused,
  type ImageUploadResult,
  uploadImageFile,
} from './plugins/image-upload-fn';
export { ImagePlugin } from './plugins/ImagePlugin';
export { ImageUploadPlugin } from './plugins/ImageUploadPlugin';
export { INLINE_DRAG_ATTR, markInlineDraggable } from './plugins/inline-dnd-shared';
export { InlineDndPlugin } from './plugins/InlineDndPlugin';
export { KaTeXPlugin } from './plugins/KaTeXPlugin';
export { LinkFaviconPlugin } from './plugins/LinkFaviconPlugin';
export { MarkdownPastePlugin } from './plugins/MarkdownPastePlugin';
export { MarkdownShortcutsPlugin } from './plugins/MarkdownShortcutsPlugin';
export { MermaidPlugin } from './plugins/MermaidPlugin';
export { OnChangePlugin } from './plugins/OnChangePlugin';
export { PasteLinkPlugin } from './plugins/PasteLinkPlugin';
export {
  getImageEditor,
  type GpsInfo,
  ImageDialog,
  type ImageDialogEntry,
  type ImageDialogMode,
  type ImageDialogOptions,
  type ImageDialogProps,
  type ImageEditorCapability,
  type ImageEditPrivacy,
  keepsOriginal,
  markKeepOriginal,
  presentImageDialog,
  registerImageEditor,
} from './plugins/present-image-dialog';
export { SubmitShortcutPlugin } from './plugins/SubmitShortcutPlugin';
export { TextSelectionPlugin } from './plugins/TextSelectionPlugin';
export {
  type VideoUploadFn,
  VideoUploadPlugin,
  type VideoUploadResult,
} from './plugins/VideoUploadPlugin';
export { VirtualizationPlugin } from './plugins/VirtualizationPlugin';
export { ALL_TRANSFORMERS } from './transformers';
export { resolvePreprocessTargets } from './utils/image-preprocess';
export type { EditorVirtualization, EditorVirtualizationOptions } from './virtualization/types';
