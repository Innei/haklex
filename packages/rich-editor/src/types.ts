import type { Klass, LexicalEditor, LexicalNode, SerializedEditorState } from 'lexical';
import type { ReactNode } from 'react';

import type { ColorScheme } from './context/ColorSchemeContext';
import type { RendererConfig } from './types/renderer-config';
import type { EditorVirtualization } from './virtualization/types';

export type RichEditorVariant = 'article' | 'chat' | 'comment' | 'note';

export interface RichEditorProps {
  actions?: ReactNode;
  autoFocus?: boolean;
  children?: ReactNode;
  className?: string;
  contentClassName?: string;
  debounceMs?: number;
  extraNodes?: Array<Klass<LexicalNode>>;
  fileUpload?: (
    file: File,
    opts?: { onProgress?: (percent: number) => void },
  ) => Promise<{ src: string }>;
  header?: ReactNode;
  imageUpload?: (
    file: File,
    options?: { keepOriginal?: boolean },
  ) => Promise<{
    src: string;
    altText?: string;
    width?: number;
    height?: number;
    thumbhash?: string;
  }>;
  initialValue?: SerializedEditorState;
  /** BCP 47 language of the content (`zh-CN`, `en`), written on the root so `:lang(zh)` typography applies whatever the page's own language is. */
  lang?: string;
  onChange?: (value: SerializedEditorState) => void;
  onEditorReady?: (editor: LexicalEditor | null) => void;
  onSubmit?: () => void;
  placeholder?: string;
  rendererConfig?: RendererConfig;
  style?: React.CSSProperties;
  theme?: ColorScheme;
  variant?: RichEditorVariant;
  videoUpload?: (
    file: File,
    opts?: { onProgress?: (percent: number) => void },
  ) => Promise<{ src: string }>;
  /** Experimental editor recycler. Disabled unless explicitly enabled or injected by a plugin. */
  virtualization?: EditorVirtualization;
}
