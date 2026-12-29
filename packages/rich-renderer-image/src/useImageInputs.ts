import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useStore } from 'jotai';
import {
  $getNearestNodeFromDOMNode,
  $getSelection,
  $isNodeSelection,
  COMMAND_PRIORITY_HIGH,
  KEY_DOWN_COMMAND,
  KEY_ENTER_COMMAND,
  PASTE_COMMAND,
} from 'lexical';
import { useEffect } from 'react';

import { dropTargetAtom, openPanelAtom, wrapperRefAtom } from './atoms';
import { useImageHost } from './ImageHostContext';
import { useReplaceImage } from './useReplaceImage';
import { useReplaceImageDialog } from './useReplaceImageDialog';

const imageFileOf = (list: FileList | null | undefined) =>
  [...(list ?? [])].find((file) => file.type.startsWith('image/')) ?? null;

const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') === true;

/**
 * The ways in that skip the toolbar: a file dropped on the image, a pasted image while the image
 * is selected, Enter for the Replace menu and Mod+O for the upload dialog.
 */
export function useImageInputs() {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  const { fileSourcesDisabled } = useImageHost();
  const { replaceWithFile } = useReplaceImage();
  const openReplaceDialog = useReplaceImageDialog();

  useEffect(() => {
    const wrapper = store.get(wrapperRefAtom).current;
    if (!wrapper) return;
    let depth = 0;
    const leave = () => {
      depth = 0;
      store.set(dropTargetAtom, false);
    };
    const onDragEnter = (event: DragEvent) => {
      if (!carriesFiles(event) || fileSourcesDisabled) return;
      depth += 1;
      store.set(dropTargetAtom, true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!carriesFiles(event) || fileSourcesDisabled) return;
      // Claims the drop for this image, before the editor's insert-on-drop sees it.
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth -= 1;
      if (depth <= 0) leave();
    };
    const onDrop = (event: DragEvent) => {
      if (!carriesFiles(event) || fileSourcesDisabled) return;
      const file = imageFileOf(event.dataTransfer?.files);
      leave();
      if (!file) return;
      event.preventDefault();
      event.stopPropagation();
      void replaceWithFile(file, 'drop');
    };
    wrapper.addEventListener('dragenter', onDragEnter);
    wrapper.addEventListener('dragover', onDragOver);
    wrapper.addEventListener('dragleave', onDragLeave);
    wrapper.addEventListener('drop', onDrop);
    return () => {
      wrapper.removeEventListener('dragenter', onDragEnter);
      wrapper.removeEventListener('dragover', onDragOver);
      wrapper.removeEventListener('dragleave', onDragLeave);
      wrapper.removeEventListener('drop', onDrop);
    };
  }, [fileSourcesDisabled, replaceWithFile, store]);

  useEffect(() => {
    // Only while this image alone is selected; text selections and other blocks keep the editor's own handling.
    const selectedHere = () => {
      const wrapper = store.get(wrapperRefAtom).current;
      if (!wrapper) return false;
      return editor.read(() => {
        const selection = $getSelection();
        if (!$isNodeSelection(selection) || selection.getNodes().length !== 1) return false;
        const node = $getNearestNodeFromDOMNode(wrapper);
        return node !== null && selection.has(node.getKey());
      });
    };
    const unregister = [
      editor.registerCommand(
        PASTE_COMMAND,
        (event) => {
          if (!(event instanceof ClipboardEvent) || fileSourcesDisabled || !selectedHere())
            return false;
          const file = imageFileOf(event.clipboardData?.files);
          if (!file) return false;
          event.preventDefault();
          void replaceWithFile(file, 'paste');
          return true;
        },
        COMMAND_PRIORITY_HIGH,
      ),
      editor.registerCommand(
        KEY_ENTER_COMMAND,
        (event) => {
          if (!selectedHere()) return false;
          event?.preventDefault();
          store.set(openPanelAtom, 'replace');
          return true;
        },
        COMMAND_PRIORITY_HIGH,
      ),
      editor.registerCommand(
        KEY_DOWN_COMMAND,
        (event) => {
          const mod = event.metaKey || event.ctrlKey;
          if (!mod || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'o')
            return false;
          if (fileSourcesDisabled || !selectedHere()) return false;
          event.preventDefault();
          void openReplaceDialog('keyboard');
          return true;
        },
        COMMAND_PRIORITY_HIGH,
      ),
    ];
    return () => {
      for (const off of unregister) off();
    };
  }, [editor, fileSourcesDisabled, openReplaceDialog, replaceWithFile, store]);
}
