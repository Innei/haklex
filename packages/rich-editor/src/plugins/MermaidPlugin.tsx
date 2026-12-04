import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodes, COMMAND_PRIORITY_EDITOR } from 'lexical';
import { useEffect } from 'react';

import { $createMermaidNode } from '../nodes/MermaidNode';
import { INSERT_MERMAID_COMMAND } from './insert-commands';

export function MermaidPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      INSERT_MERMAID_COMMAND,
      (diagram) => {
        const node = $createMermaidNode(diagram);
        $insertNodes([node]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );
  }, [editor]);

  return null;
}
