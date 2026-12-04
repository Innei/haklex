import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $insertNodes, COMMAND_PRIORITY_EDITOR } from 'lexical';
import { useEffect } from 'react';

import { $createImageNode } from '../nodes/ImageNode';
import { $withAdaptiveImageDisplayWidth } from '../utils/image-insertion';
import { INSERT_IMAGE_COMMAND } from './insert-commands';

export function ImagePlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      INSERT_IMAGE_COMMAND,
      (payload) => {
        const imageNode = $createImageNode($withAdaptiveImageDisplayWidth(payload), {
          autoOpenOnMount: !payload.src,
        });
        $insertNodes([imageNode]);
        return true;
      },
      COMMAND_PRIORITY_EDITOR,
    );
  }, [editor]);

  return null;
}
