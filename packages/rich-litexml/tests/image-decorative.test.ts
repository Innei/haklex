import { describe, expect, it } from 'vitest';

import { createDefaultRegistry } from '../src/default-registry';
import { deserializeFromXml } from '../src/deserializer';
import { serializeToXml } from '../src/serializer';

const registry = createDefaultRegistry();
const roundtrip = (xml: string) =>
  serializeToXml(deserializeFromXml(`<doc>${xml}</doc>`, registry), registry);

describe('decorative images', () => {
  it('keeps decorative="true" through a read and write', () => {
    expect(roundtrip('<img id="i1" src="/a.jpg" alt="" decorative="true" />')).toContain(
      'decorative="true"',
    );
  });

  it('writes nothing for an image that is not decorative', () => {
    expect(roundtrip('<img id="i1" src="/a.jpg" alt="Photo" />')).not.toContain('decorative');
  });
});
