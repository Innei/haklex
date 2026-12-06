import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, type EditorState, type SerializedEditorState } from 'lexical';
import { useEffect, useLayoutEffect, useRef } from 'react';

import { normalizeSerializedEditorState } from '../utils/normalizeSerializedEditorState';

interface OnChangePluginProps {
  debounceMs?: number;
  onChange?: (state: SerializedEditorState) => void;
}

export function OnChangePlugin({ onChange, debounceMs }: OnChangePluginProps) {
  const [editor] = useLexicalComposerContext();
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: EditorState | null = null;

    const flush = () => {
      const state = pending;
      pending = null;
      const fn = onChangeRef.current;
      if (state && fn) fn(normalizeSerializedEditorState(state.toJSON()));
    };

    const unregister = editor.registerUpdateListener(
      ({ dirtyElements, dirtyLeaves, editorState, prevEditorState }) => {
        if (!onChangeRef.current) return;
        if (
          dirtyElements.size === 0 &&
          dirtyLeaves.size === 0 &&
          editorState.read($getRoot) === prevEditorState.read($getRoot)
        ) {
          return;
        }
        pending = editorState;
        if (debounceMs && debounceMs > 0) {
          clearTimeout(timer);
          timer = setTimeout(flush, debounceMs);
        } else {
          flush();
        }
      },
    );

    return () => {
      clearTimeout(timer);
      unregister();
    };
  }, [editor, debounceMs]);

  return null;
}
