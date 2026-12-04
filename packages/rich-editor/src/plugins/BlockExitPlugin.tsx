import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';

import { registerBlockExitCommands } from './block-exit-commands';

export function BlockExitPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return registerBlockExitCommands(editor);
  }, [editor]);

  return null;
}
