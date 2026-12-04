import { createCommand } from 'lexical';

import type { DynamicNodePayload } from './DynamicNode';

export const INSERT_DYNAMIC_COMMAND = createCommand<Partial<DynamicNodePayload> | undefined>(
  'INSERT_DYNAMIC',
);
