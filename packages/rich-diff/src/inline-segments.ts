import type { InlineDiffBlock, InlineDiffBlockType } from '@haklex/rich-diff-core';
import type { SerializedLexicalNode } from 'lexical';

/** `start` is the index of the segment's first block in the diff, a stable identity for the segment. */
export type InlineSegment =
  | { kind: 'blocks'; nodes: SerializedLexicalNode[]; start: number; type: InlineDiffBlockType }
  | { count: number; kind: 'collapsed'; start: number };

export interface InlineSegmentOptions {
  collapseUnchanged: boolean;
  context: number;
}

function pushBlock(segments: InlineSegment[], blocks: InlineDiffBlock[], index: number) {
  const block = blocks[index];
  const last = segments.at(-1);
  if (last?.kind === 'blocks' && last.type === block.type) {
    last.nodes.push(block.node);
  } else {
    segments.push({ kind: 'blocks', type: block.type, nodes: [block.node], start: index });
  }
}

function pushBlocks(
  segments: InlineSegment[],
  blocks: InlineDiffBlock[],
  from: number,
  to: number,
) {
  for (let index = from; index < to; index++) pushBlock(segments, blocks, index);
}

export function buildInlineSegments(
  blocks: InlineDiffBlock[],
  { collapseUnchanged, context }: InlineSegmentOptions,
): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let i = 0;
  while (i < blocks.length) {
    if (!collapseUnchanged || blocks[i].type !== 'equal') {
      pushBlock(segments, blocks, i);
      i++;
      continue;
    }

    let end = i;
    while (end < blocks.length && blocks[end].type === 'equal') end++;
    const runLength = end - i;
    const keepHead = i === 0 ? 0 : context;
    const keepTail = end === blocks.length ? 0 : context;

    if (runLength - keepHead - keepTail < 2) {
      pushBlocks(segments, blocks, i, end);
    } else {
      pushBlocks(segments, blocks, i, i + keepHead);
      segments.push({
        kind: 'collapsed',
        count: runLength - keepHead - keepTail,
        start: i + keepHead,
      });
      pushBlocks(segments, blocks, end - keepTail, end);
    }
    i = end;
  }
  return segments;
}
