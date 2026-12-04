import type { SerializedEditorState } from 'lexical';
import { createCommand } from 'lexical';

export const INSERT_NESTED_DOC_COMMAND = createCommand<SerializedEditorState | void>(
  'INSERT_NESTED_DOC',
);
