import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodes, COMMAND_PRIORITY_EDITOR } from 'lexical';
import { useEffect } from 'react';

import { $createAlertQuoteEditNode } from '../nodes/AlertQuoteEditNode';
import { INSERT_ALERT_COMMAND } from './insert-commands';

export function AlertPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      INSERT_ALERT_COMMAND,
      (alertType) => {
        $insertNodes([$createAlertQuoteEditNode(alertType)]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );
  }, [editor]);

  return null;
}
