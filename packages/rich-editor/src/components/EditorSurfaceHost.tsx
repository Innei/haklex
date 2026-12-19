import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import type { LexicalEditor } from 'lexical';
import { useCallback, useLayoutEffect, useState } from 'react';

import { registerBlockLocator } from '../context/BlockLocator';
import type { EditorSurfaceProps } from '../context/EditorSurfaceContext';
import { useEditorSurface } from '../context/EditorSurfaceContext';
import { AutoFocusPlugin } from '../plugins/AutoFocusPlugin';
import { ContentEditable } from './ContentEditable';
import { createStandardBlockLocator } from './standard-block-locator';

function StandardSurface({
  className,
  hasHeader,
  placeholder,
  plugins,
  autoFocus,
  onActiveEditorChange,
}: EditorSurfaceProps) {
  const [editor] = useLexicalComposerContext();
  useLayoutEffect(() => {
    onActiveEditorChange(editor);
    return () => onActiveEditorChange(null);
  }, [editor, onActiveEditorChange]);
  useLayoutEffect(() => registerBlockLocator(editor, createStandardBlockLocator(editor)), [editor]);
  return (
    <>
      <RichTextPlugin
        ErrorBoundary={LexicalErrorBoundary}
        contentEditable={
          <ContentEditable className={className} hasHeader={hasHeader} placeholder={placeholder} />
        }
      />
      {plugins}
      {autoFocus && <AutoFocusPlugin />}
    </>
  );
}
export function EditorSurfaceHost(
  props: Omit<EditorSurfaceProps, 'plugins' | 'onActiveEditorChange' | 'retainSurface'>,
) {
  const { surface, plugins, activateEditor, retainSurface } = useEditorSurface();
  const onActiveEditorChange = useCallback(
    (editor: LexicalEditor | null) => activateEditor(surface, editor),
    [activateEditor, surface],
  );
  const [ready, setReady] = useState(false);
  // Layout registration finishes before the first editable DOM is created.
  // oxlint-disable-next-line react/set-state-in-effect -- deliberate two-pass mount: the surface must not render until sibling EditorSurfacePlugin layout registrations have committed
  useLayoutEffect(() => setReady(true), []);
  if (!ready) return null;
  const Surface = surface ?? StandardSurface;
  return (
    <Surface
      {...props}
      plugins={plugins}
      retainSurface={retainSurface}
      onActiveEditorChange={onActiveEditorChange}
    />
  );
}
