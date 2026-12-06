import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import fc from 'fast-check';
import type { SerializedEditorState } from 'lexical';
import { $getRoot, createEditor } from 'lexical';
import { describe, expect, it } from 'vitest';

import { normalizeSerializedEditorState } from '../src/utils/normalizeSerializedEditorState';
import { $serializeBlock, type SerializedBlock } from '../src/virtualization/document';
import { $syncChildren } from '../src/virtualization/sync';

const text = (value: string) => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  text: value,
  type: 'text',
  version: 1,
});
const element = (type: string, children: unknown[], extra: Record<string, unknown> = {}) => ({
  children,
  direction: null,
  format: '',
  indent: 0,
  type,
  version: 1,
  ...extra,
});

const wordArb = fc.string({
  minLength: 1,
  maxLength: 6,
  unit: fc.constantFrom('a', 'b', 'c', ' '),
});
const newlineArb = fc.constantFrom('\n', '\n\n', ' \n ', '\r\n');
const childArb = fc.oneof(
  wordArb.map((value) => text(value)),
  newlineArb.map((value) => text(value)),
);
const blockArb = fc.oneof(
  fc
    .array(childArb, { maxLength: 4 })
    .map((children) => element('paragraph', children, { textFormat: 0, textStyle: '' })),
  fc.array(childArb, { maxLength: 4 }).map((children) => element('quote', children)),
  newlineArb.map((value) => text(value)),
);
const stateArb = fc
  .array(blockArb, { minLength: 1, maxLength: 6 })
  .map((children) => ({ root: element('root', children) }) as unknown as SerializedEditorState);

function words(value: unknown): string[] {
  if (!value || typeof value !== 'object') return [];
  const node = value as { children?: unknown[]; text?: unknown };
  const own = typeof node.text === 'string' && node.text.trim() !== '' ? [node.text] : [];
  return [...own, ...(node.children ?? []).flatMap(words)];
}

describe('normalizeSerializedEditorState', () => {
  it('is idempotent and keeps every non-blank text run', () => {
    fc.assert(
      fc.property(stateArb, (state) => {
        const once = normalizeSerializedEditorState(state);
        expect(normalizeSerializedEditorState(once)).toEqual(once);
        expect(words(once.root)).toEqual(words(state.root));
      }),
      { numRuns: 300 },
    );
  });
});

const syncBlockArb = fc.oneof(
  wordArb.map((value) => element('paragraph', [text(value)], { textFormat: 0, textStyle: '' })),
  wordArb.map((value) => element('heading', [text(value)], { tag: 'h2' })),
  wordArb.map((value) => element('quote', [text(value)])),
);

function editor() {
  return createEditor({
    nodes: [HeadingNode, QuoteNode],
    onError: (error) => {
      throw error;
    },
  });
}

function shape(block: SerializedBlock): unknown {
  return { children: (block.children ?? []).map(shape), text: block.text, type: block.type };
}

describe('$syncChildren', () => {
  it('makes the root match any target block list, including permutations', () => {
    fc.assert(
      fc.property(
        fc.array(syncBlockArb, { minLength: 1, maxLength: 6 }),
        fc.array(syncBlockArb, { maxLength: 6 }),
        fc.boolean(),
        (initial, other, permute) => {
          const target = permute ? [...initial].reverse() : other;
          const instance = editor();
          instance.update(
            () => $syncChildren($getRoot(), initial as unknown as SerializedBlock[]),
            { discrete: true },
          );
          instance.update(() => $syncChildren($getRoot(), target as unknown as SerializedBlock[]), {
            discrete: true,
          });
          const result = instance
            .getEditorState()
            .read(() => $getRoot().getChildren().map($serializeBlock));
          expect(result.map(shape)).toEqual((target as unknown as SerializedBlock[]).map(shape));
        },
      ),
      { numRuns: 200 },
    );
  });
});
