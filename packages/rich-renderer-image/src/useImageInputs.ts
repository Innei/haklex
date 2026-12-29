import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useStore } from 'jotai';
import {
  $getNearestNodeFromDOMNode,
  $getSelection,
  $isNodeSelection,
  COMMAND_PRIORITY_CRITICAL,
  COPY_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DELETE_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_ENTER_COMMAND,
  PASTE_COMMAND,
} from 'lexical';
import { useEffect } from 'react';

import { dropTargetAtom, openPanelAtom, wrapperRefAtom } from './atoms';
import { isImageDragData } from './image-drag-layout';
import { useImageHost } from './ImageHostContext';
import { useImageCommands } from './useImageCommands';
import { useReplaceImage } from './useReplaceImage';
import { useReplaceImageDialog } from './useReplaceImageDialog';

const imageFileOf = (list: FileList | null | undefined) =>
  [...(list ?? [])].find((file) => file.type.startsWith('image/')) ?? null;

// An image dragged within the page reports Files too; only files from outside replace.
const carriesFiles = (event: DragEvent) =>
  event.dataTransfer?.types.includes('Files') === true && !isImageDragData(event.dataTransfer);

// Keys pressed on the toolbar's own buttons and fields belong to them, not to the image.
const onControl = (event: Event | null | undefined) =>
  event?.target instanceof Element &&
  event.target.closest('button, input, textarea, select, [role="menuitem"]') !== null;

/**
 * The ways in that skip the toolbar: a file dropped on the image and, while the image alone is
 * selected, a pasted image, Enter for the Replace menu, Mod+O for the upload dialog, Mod+C to copy
 * the image and Backspace or Delete to delete it with an Undo toast.
 *
 * The commands run at critical priority: the editor's own image paste is registered first at high
 * priority and would otherwise insert a new image instead of replacing this one.
 */
export function useImageInputs() {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  const { fileSourcesDisabled } = useImageHost();
  const { replaceWithFile } = useReplaceImage();
  const openReplaceDialog = useReplaceImageDialog();
  const { copy, deleteImage } = useImageCommands();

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
        COMMAND_PRIORITY_CRITICAL,
      ),
      editor.registerCommand(
        KEY_ENTER_COMMAND,
        (event) => {
          if (onControl(event) || !selectedHere()) return false;
          event?.preventDefault();
          store.set(openPanelAtom, 'replace');
          return true;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
      editor.registerCommand(
        COPY_COMMAND,
        (event) => {
          if (onControl(event) || !selectedHere()) return false;
          event?.preventDefault();
          copy('keyboard');
          return true;
        },
        COMMAND_PRIORITY_CRITICAL,
      ),
      ...[KEY_BACKSPACE_COMMAND, KEY_DELETE_COMMAND].map((command) =>
        editor.registerCommand(
          command,
          (event: KeyboardEvent) => {
            if (onControl(event) || !selectedHere()) return false;
            event.preventDefault();
            deleteImage('keyboard');
            return true;
          },
          COMMAND_PRIORITY_CRITICAL,
        ),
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
        COMMAND_PRIORITY_CRITICAL,
      ),
    ];
    return () => {
      for (const off of unregister) off();
    };
  }, [copy, deleteImage, editor, fileSourcesDisabled, openReplaceDialog, replaceWithFile, store]);
}
