import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect } from 'react';

import { registerClickBelowCommand } from './click-below-command';

export function ClickBelowPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return registerClickBelowCommand(editor);
  }, [editor]);

  return null;
}
