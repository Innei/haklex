import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodes, COMMAND_PRIORITY_EDITOR } from 'lexical';
import { useEffect } from 'react';

import { $createKaTeXBlockNode } from '../nodes/KaTeXBlockNode';
import { $createKaTeXInlineNode } from '../nodes/KaTeXInlineNode';
import { INSERT_KATEX_BLOCK_COMMAND, INSERT_KATEX_INLINE_COMMAND } from './insert-commands';

export function KaTeXPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const unregisterInline = editor.registerCommand(
      INSERT_KATEX_INLINE_COMMAND,
      (equation) => {
        const node = $createKaTeXInlineNode(equation, {
          autoOpenOnMount: !equation.trim(),
        });
        $insertNodes([node]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );

    const unregisterBlock = editor.registerCommand(
      INSERT_KATEX_BLOCK_COMMAND,
      (equation) => {
        const node = $createKaTeXBlockNode(equation, {
          autoOpenOnMount: !equation.trim(),
        });
        $insertNodes([node]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );

    return () => {
      unregisterInline();
      unregisterBlock();
    };
  }, [editor]);

  return null;
}
