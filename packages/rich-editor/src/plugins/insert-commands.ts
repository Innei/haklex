import { createCommand } from 'lexical';

import type { AlertType } from '../nodes/AlertQuoteNode';
import type { ImageNodePayload } from '../nodes/ImageNode';

export const INSERT_ALERT_COMMAND = createCommand<AlertType>('INSERT_ALERT');

export type InsertImagePayload = ImageNodePayload;

export const INSERT_IMAGE_COMMAND = createCommand<InsertImagePayload>('INSERT_IMAGE_COMMAND');

export const INSERT_KATEX_INLINE_COMMAND = createCommand<string>('INSERT_KATEX_INLINE');
export const INSERT_KATEX_BLOCK_COMMAND = createCommand<string>('INSERT_KATEX_BLOCK');

export const INSERT_MERMAID_COMMAND = createCommand<string>('INSERT_MERMAID');
