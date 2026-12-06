import { createRequire } from 'node:module';

import { registerParseHTML } from '../src/parse-html';

const require = createRequire(import.meta.url);
let parse: typeof import('linkedom').parseHTML | undefined;

registerParseHTML((html) => {
  parse ??= (require('linkedom') as typeof import('linkedom')).parseHTML;
  return parse(html).document as unknown as Document;
});
