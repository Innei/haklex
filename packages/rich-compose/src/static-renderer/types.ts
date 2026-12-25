import type { ColorScheme, RendererConfig, RichEditorVariant } from '@haklex/rich-editor/static';
import type { Klass, LexicalNode, SerializedEditorState } from 'lexical';
import type { CSSProperties, ElementType, ReactNode } from 'react';

import type { RendererVirtualization } from '../virtualization/plugin';
import type { RendererSurface } from './surface';

export type BuiltinNodeRenderer = (
  node: any,
  key: string,
  children: ReactNode[] | null,
  defaultRenderer: () => ReactNode,
) => ReactNode;

export type BlockAnchorRenderer = (
  element: ReactNode,
  blockId: string,
  nodeKey: string,
) => ReactNode;

export interface RichRendererProps {
  as?: ElementType;
  blockAnchor?: BlockAnchorRenderer;
  builtinNodeOverrides?: Record<string, BuiltinNodeRenderer>;
  className?: string;
  extraNodes?: Array<Klass<LexicalNode>>;
  /** BCP 47 language of the content (`zh-CN`, `en`), written on the root so `:lang(zh)` typography applies whatever the page's own language is. */
  lang?: string;
  nested?: boolean;
  rendererConfig?: RendererConfig;
  style?: CSSProperties;
  surface?: RendererSurface;
  theme?: ColorScheme;
  value: SerializedEditorState;
  variant?: RichEditorVariant;
  virtualization?: RendererVirtualization;
}
