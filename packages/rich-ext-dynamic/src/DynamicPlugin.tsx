import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodes, COMMAND_PRIORITY_EDITOR } from 'lexical';
import { useEffect } from 'react';

import { INSERT_DYNAMIC_COMMAND } from './commands';
import { $createDynamicEditNode } from './DynamicEditNode';

export function DynamicPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      INSERT_DYNAMIC_COMMAND,
      (payload) => {
        const node = $createDynamicEditNode(payload ?? {});
        $insertNodes([node]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );
  }, [editor]);

  return null;
}
