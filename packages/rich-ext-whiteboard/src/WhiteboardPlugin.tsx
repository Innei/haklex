import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodes, COMMAND_PRIORITY_EDITOR } from 'lexical';
import { useEffect } from 'react';

import { INSERT_WHITEBOARD_COMMAND } from './whiteboard-commands';
import { $createWhiteboardEditNode } from './WhiteboardEditNode';

export function WhiteboardPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      INSERT_WHITEBOARD_COMMAND,
      (snapshot) => {
        const node = $createWhiteboardEditNode(snapshot);
        $insertNodes([node]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );
  }, [editor]);

  return null;
}
