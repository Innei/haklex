import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodes, COMMAND_PRIORITY_EDITOR } from 'lexical';
import { useEffect } from 'react';

import { INSERT_NESTED_DOC_COMMAND } from './commands';
import { $createNestedDocEditNode } from './NestedDocEditNode';

export function NestedDocPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      INSERT_NESTED_DOC_COMMAND,
      (contentState) => {
        $insertNodes([$createNestedDocEditNode(contentState || undefined)]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );
  }, [editor]);

  return null;
}
