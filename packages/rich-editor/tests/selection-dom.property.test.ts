// @vitest-environment happy-dom
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { findDOMPointByTextOffset, getTextOffsetFromDOMPoint } from '../src/utils/text-selection';

type Segment =
  { kind: 'text'; text: string } | { kind: 'decorator'; text: string } | { kind: 'br' };

const wordArb = fc.string({
  minLength: 1,
  maxLength: 5,
  unit: fc.constantFrom('a', 'b', '中', ' '),
});
const segmentArb: fc.Arbitrary<Segment> = fc.oneof(
  { weight: 4, arbitrary: wordArb.map((text) => ({ kind: 'text' as const, text })) },
  { weight: 1, arbitrary: wordArb.map((text) => ({ kind: 'decorator' as const, text })) },
  { weight: 1, arbitrary: fc.constant({ kind: 'br' as const }) },
);

function build(segments: Segment[]): { block: HTMLElement; text: string } {
  const block = document.createElement('p');
  let text = '';
  for (const segment of segments) {
    if (segment.kind === 'br') {
      block.append(document.createElement('br'));
      text += '\n';
    } else if (segment.kind === 'decorator') {
      const span = document.createElement('span');
      span.contentEditable = 'false';
      span.textContent = segment.text;
      block.append(span);
    } else {
      const span = document.createElement('span');
      span.dataset.lexicalText = 'true';
      span.textContent = segment.text;
      block.append(span);
      text += segment.text;
    }
  }
  return { block, text };
}

describe('DOM text offsets', () => {
  it('map every text offset to a DOM point and back', () => {
    fc.assert(
      fc.property(
        fc.array(segmentArb, { minLength: 1, maxLength: 8 }),
        fc.constantFrom<'backward' | 'forward'>('backward', 'forward'),
        (segments, affinity) => {
          const { block, text } = build(segments);
          for (let offset = 0; offset <= text.length; offset++) {
            const point = findDOMPointByTextOffset(block, offset, affinity);
            expect(point).not.toBeNull();
            expect(getTextOffsetFromDOMPoint(block, point!.node, point!.offset)).toBe(offset);
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it('never resolves a point inside non-editable content', () => {
    fc.assert(
      fc.property(fc.array(segmentArb, { minLength: 1, maxLength: 8 }), (segments) => {
        const { block, text } = build(segments);
        for (let offset = 0; offset <= text.length; offset++) {
          const point = findDOMPointByTextOffset(block, offset, 'forward')!;
          const host = point.node instanceof Element ? point.node : point.node.parentElement;
          expect(host?.closest('[contenteditable="false"]')).toBeNull();
        }
      }),
      { numRuns: 200 },
    );
  });
});
