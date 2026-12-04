import { createState } from 'lexical';

export const blockIdState = createState('blockId', {
  parse: (v: unknown) => (typeof v === 'string' ? v : ''),
});
