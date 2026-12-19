import type { LexicalEditor } from 'lexical';
import type { ComponentType, ReactNode } from 'react';
import { createContext, use } from 'react';

export interface EditorSurfaceProps {
  autoFocus?: boolean;
  className?: string;
  hasHeader?: boolean;
  onActiveEditorChange: (editor: LexicalEditor | null) => void;
  placeholder?: string;
  plugins?: ReactNode;
  /** Keep the current surface alive until a UI operation or async edit has finished. */
  retainSurface: () => () => void;
}
export type Surface = ComponentType<EditorSurfaceProps>;
export interface SurfaceContext {
  /** Set the active editor on behalf of `surface`; ignored once another surface is installed. */
  activateEditor: (surface: Surface | null, editor: LexicalEditor | null) => void;
  activeEditor: LexicalEditor | null;
  /** The full-document editor every surface renders (the virtualized surface's master). */
  documentEditor: LexicalEditor;
  plugins: ReactNode;
  registerPlugins: (key: string, plugins: ReactNode) => () => void;
  registerSurface: (key: string, surface: Surface | null, priority: number) => () => void;
  retainSurface: () => () => void;
  surface: Surface | null;
}
export const EditorSurfaceContext = createContext<SurfaceContext | null>(null);

export function useEditorSurface() {
  const context = use(EditorSurfaceContext);
  if (!context) throw new Error('Editor surface extensions must be mounted inside RichEditor');
  return context;
}
export function useActiveEditor() {
  return useEditorSurface().activeEditor;
}
