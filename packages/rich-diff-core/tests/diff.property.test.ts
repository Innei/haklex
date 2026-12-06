import fc from 'fast-check';
import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';
import { describe, expect, it } from 'vitest';

import {
  canonicalNodeKey,
  computeDeltaStats,
  computeDiff,
  computeInlineDiff,
  diffModifiedNode,
} from '../src';

function wrapDoc(children: SerializedLexicalNode[]): SerializedEditorState {
  return {
    root: {
      type: 'root',
      children,
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
    },
  } as SerializedEditorState;
}

function makeText(text: string, format = 0, style = ''): SerializedLexicalNode {
  return {
    type: 'text',
    text,
    detail: 0,
    format,
    mode: 'normal',
    style,
    version: 1,
  } as unknown as SerializedLexicalNode;
}

function makeParagraph(
  children: SerializedLexicalNode[],
  extra: Record<string, unknown> = {},
): SerializedLexicalNode {
  return {
    type: 'paragraph',
    children,
    direction: 'ltr',
    format: '',
    indent: 0,
    textFormat: 0,
    textStyle: '',
    version: 1,
    ...extra,
  } as unknown as SerializedLexicalNode;
}

function extractNodePlainText(node: SerializedLexicalNode): string {
  const n = node as Record<string, unknown>;
  if (typeof n.text === 'string') return n.text;
  if (Array.isArray(n.children)) {
    return (n.children as SerializedLexicalNode[]).map(extractNodePlainText).join('');
  }
  if (typeof n.code === 'string') return n.code;
  if (typeof n.equation === 'string') return n.equation;
  if (typeof n.diagram === 'string') return n.diagram;
  if (typeof n.spec === 'string') return n.spec;
  return '';
}

function permuteKeysDeep<T>(value: T, seed: number): T {
  let state = seed | 0 || 1;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 0x100000000;
  };

  const visit = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(visit);
    const rec = v as Record<string, unknown>;
    const keys = Object.keys(rec);
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      const tmp = keys[i];
      keys[i] = keys[j];
      keys[j] = tmp;
    }
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      out[key] = visit(rec[key]);
    }
    return out;
  };

  return visit(value) as T;
}

const richAlphabet = [
  'a',
  'b',
  'c',
  ' ',
  '\n',
  '!',
  '1',
  '世',
  '界',
  '中',
  '😀',
  '😃',
  '😂',
  '🚀',
  '🎉',
  'é',
];

const richStringArb = fc
  .array(fc.constantFrom(...richAlphabet), { minLength: 0, maxLength: 18 })
  .map((chars) => chars.join(''));

const singleLineRichStringArb = fc
  .array(
    fc.constantFrom('a', 'b', 'c', 'x', 'y', ' ', '!', '1', '世', '界', '😀', '😃', '🚀', '🎉'),
    { minLength: 0, maxLength: 16 },
  )
  .map((chars) => chars.join(''));

const textNodeArb: fc.Arbitrary<SerializedLexicalNode> = fc
  .record({
    text: singleLineRichStringArb,
    format: fc.constantFrom(0, 1, 2, 3, 16),
    style: fc.constantFrom('', 'color: red', 'color: blue;'),
  })
  .map(({ text, format, style }) => makeText(text, format, style));

const linkNodeArb: fc.Arbitrary<SerializedLexicalNode> = fc
  .record({
    url: fc.constantFrom('https://a.example', 'https://b.example', 'https://c.example'),
    children: fc.array(textNodeArb, { minLength: 1, maxLength: 2 }),
  })
  .map(
    ({ url, children }) =>
      ({
        type: 'link',
        url,
        children,
        version: 1,
      }) as unknown as SerializedLexicalNode,
  );

const mentionNodeArb: fc.Arbitrary<SerializedLexicalNode> = fc
  .constantFrom('alice', 'bob', 'carol')
  .map(
    (handle) =>
      ({
        type: 'mention',
        platform: 'github',
        handle,
        version: 1,
      }) as unknown as SerializedLexicalNode,
  );

const inlineChildArb: fc.Arbitrary<SerializedLexicalNode> = fc.oneof(
  { weight: 6, arbitrary: textNodeArb },
  { weight: 2, arbitrary: linkNodeArb },
  { weight: 1, arbitrary: mentionNodeArb },
);

const paragraphBlockArb: fc.Arbitrary<SerializedLexicalNode> = fc
  .record({
    indent: fc.constantFrom(0, 1, 2),
    children: fc.array(inlineChildArb, { minLength: 0, maxLength: 3 }),
  })
  .map(({ indent, children }) => makeParagraph(children, { indent }));

const headingBlockArb: fc.Arbitrary<SerializedLexicalNode> = fc
  .record({
    tag: fc.constantFrom('h1', 'h2', 'h3'),
    children: fc.array(textNodeArb, { minLength: 1, maxLength: 2 }),
  })
  .map(
    ({ tag, children }) =>
      ({
        type: 'heading',
        tag,
        children,
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      }) as unknown as SerializedLexicalNode,
  );

const codeBlockArb: fc.Arbitrary<SerializedLexicalNode> = fc
  .record({
    code: richStringArb,
    language: fc.constantFrom('ts', 'py', 'rust'),
  })
  .map(
    ({ code, language }) =>
      ({
        type: 'code-block',
        code,
        language,
        version: 1,
      }) as unknown as SerializedLexicalNode,
  );

const katexBlockArb: fc.Arbitrary<SerializedLexicalNode> = singleLineRichStringArb.map(
  (equation) =>
    ({
      type: 'katex-block',
      equation,
      version: 1,
    }) as unknown as SerializedLexicalNode,
);

const mermaidBlockArb: fc.Arbitrary<SerializedLexicalNode> = richStringArb.map(
  (diagram) =>
    ({
      type: 'mermaid',
      diagram,
      version: 1,
    }) as unknown as SerializedLexicalNode,
);

const listItemBlockArb: fc.Arbitrary<SerializedLexicalNode> = fc
  .record({
    checked: fc.boolean(),
    children: fc.array(textNodeArb, { minLength: 1, maxLength: 2 }),
  })
  .map(
    ({ checked, children }) =>
      ({
        type: 'listitem',
        checked,
        value: 1,
        children,
        version: 1,
      }) as unknown as SerializedLexicalNode,
  );

const blockArb: fc.Arbitrary<SerializedLexicalNode> = fc.oneof(
  { weight: 5, arbitrary: paragraphBlockArb },
  { weight: 2, arbitrary: headingBlockArb },
  { weight: 2, arbitrary: codeBlockArb },
  { weight: 1, arbitrary: katexBlockArb },
  { weight: 1, arbitrary: mermaidBlockArb },
  { weight: 1, arbitrary: listItemBlockArb },
);

const docArb: fc.Arbitrary<SerializedEditorState> = fc
  .array(blockArb, { minLength: 0, maxLength: 8 })
  .map(wrapDoc);

describe('rich-diff-core property tests', () => {
  it('reflexivity: computeDiff, computeInlineDiff, and computeDeltaStats report no changes for identical docs', () => {
    fc.assert(
      fc.property(docArb, (doc) => {
        const hunks = computeDiff(doc, doc);
        expect(hunks.every((h) => h.type === 'equal')).toBe(true);
        const totalEqualNodes = hunks.reduce((sum, h) => sum + h.nodes.length, 0);
        expect(totalEqualNodes).toBe(doc.root.children.length);

        const inlineBlocks = computeInlineDiff(doc, doc);
        expect(inlineBlocks).toHaveLength(doc.root.children.length);
        expect(inlineBlocks.every((b) => b.type === 'equal')).toBe(true);

        const stats = computeDeltaStats(doc, doc);
        expect(stats).toEqual({
          chars: { added: 0, removed: 0 },
          words: { added: 0, removed: 0 },
          lines: { added: 0, removed: 0 },
        });
      }),
      { numRuns: 100 },
    );
  });

  it('key-order invariance (B13): permuting object keys produces all-equal diffs and identical canonicalNodeKey', () => {
    fc.assert(
      fc.property(docArb, fc.integer({ min: 1, max: 1_000_000 }), (doc, seed) => {
        const permuted = permuteKeysDeep(doc, seed);

        for (let i = 0; i < doc.root.children.length; i++) {
          expect(canonicalNodeKey(doc.root.children[i])).toBe(
            canonicalNodeKey(permuted.root.children[i]),
          );
        }

        const hunks = computeDiff(doc, permuted);
        expect(hunks.every((h) => h.type === 'equal')).toBe(true);

        const inlineBlocks = computeInlineDiff(doc, permuted);
        expect(inlineBlocks.every((b) => b.type === 'equal')).toBe(true);

        const stats = computeDeltaStats(doc, permuted);
        expect(stats).toEqual({
          chars: { added: 0, removed: 0 },
          words: { added: 0, removed: 0 },
          lines: { added: 0, removed: 0 },
        });
      }),
      { numRuns: 100 },
    );
  });

  it('reconstruction soundness: projecting equal+delete recovers old text and equal+insert recovers new text (incl. unicode & emoji)', () => {
    fc.assert(
      fc.property(docArb, docArb, (docA, docB) => {
        const hunks = computeDiff(docA, docB);

        const oldFromHunks = hunks
          .filter((h) => h.type === 'equal' || h.type === 'delete')
          .flatMap((h) => h.nodes)
          .map(extractNodePlainText);
        const newFromHunks = hunks
          .filter((h) => h.type === 'equal' || h.type === 'insert')
          .flatMap((h) => h.nodes)
          .map(extractNodePlainText);

        const expectedOld = docA.root.children.map(extractNodePlainText);
        const expectedNew = docB.root.children.map(extractNodePlainText);

        expect(oldFromHunks).toEqual(expectedOld);
        expect(newFromHunks).toEqual(expectedNew);
      }),
      { numRuns: 150 },
    );
  });

  it('surrogate-pair safety: char diff never splits astral Unicode / emoji', () => {
    const emojiStrArb = fc
      .array(fc.constantFrom('😀', '😃', '😂', '🚀', '🎉', 'a', '中', ' '), {
        minLength: 0,
        maxLength: 20,
      })
      .map((chars) => chars.join(''));

    fc.assert(
      fc.property(emojiStrArb, emojiStrArb, (s1, s2) => {
        const oldP = makeParagraph([makeText(s1)]);
        const newP = makeParagraph([makeText(s2)]);
        const { oldNode, newNode } = diffModifiedNode(oldP, newP);
        expect(extractNodePlainText(oldNode)).toBe(s1);
        expect(extractNodePlainText(newNode)).toBe(s2);

        const hasUnpairedSurrogate = (str: string) =>
          /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(str);
        for (const child of (oldNode as any).children) {
          expect(hasUnpairedSurrogate(child.text)).toBe(false);
        }
        for (const child of (newNode as any).children) {
          expect(hasUnpairedSurrogate(child.text)).toBe(false);
        }
      }),
      { numRuns: 150 },
    );
  });

  it('non-child attribute change visibility (B12): link.url, listitem.checked, paragraph.indent never silently drop in computeInlineDiff', () => {
    fc.assert(
      fc.property(
        singleLineRichStringArb.filter((s) => s.length > 0),
        singleLineRichStringArb.filter((s) => s.length > 0),
        (t1, t2) => {
          const oldLinkDoc = wrapDoc([
            makeParagraph([
              {
                type: 'link',
                url: 'https://old.example',
                children: [makeText(t1)],
                version: 1,
              } as any,
            ]),
          ]);
          const newLinkDoc = wrapDoc([
            makeParagraph([
              {
                type: 'link',
                url: 'https://new.example',
                children: [makeText(t2)],
                version: 1,
              } as any,
            ]),
          ]);
          expect(computeInlineDiff(oldLinkDoc, newLinkDoc).map((b) => b.type)).toEqual([
            'delete',
            'insert',
          ]);

          const oldIndentDoc = wrapDoc([makeParagraph([makeText(t1)], { indent: 0 })]);
          const newIndentDoc = wrapDoc([makeParagraph([makeText(t2)], { indent: 1 })]);
          expect(computeInlineDiff(oldIndentDoc, newIndentDoc).map((b) => b.type)).toEqual([
            'delete',
            'insert',
          ]);

          const oldLiDoc = wrapDoc([
            { type: 'listitem', checked: false, children: [makeText(t1)], version: 1 } as any,
          ]);
          const newLiDoc = wrapDoc([
            { type: 'listitem', checked: true, children: [makeText(t2)], version: 1 } as any,
          ]);
          expect(computeInlineDiff(oldLiDoc, newLiDoc).map((b) => b.type)).toEqual([
            'delete',
            'insert',
          ]);
        },
      ),
      { numRuns: 80 },
    );
  });

  it('text format/style change visibility (B12): format or style changes never hide inside unmarked modify blocks', () => {
    fc.assert(
      fc.property(
        singleLineRichStringArb.filter((s) => s.length > 0),
        singleLineRichStringArb.filter((s) => s.length > 0),
        fc.integer({ min: 0, max: 15 }),
        fc.integer({ min: 0, max: 15 }),
        (baseText, siblingText, fmtA, fmtB) => {
          fc.pre(fmtA !== fmtB);

          const oldDoc = wrapDoc([
            makeParagraph([makeText(baseText, fmtA), makeText(`${siblingText} old`, 0)]),
          ]);
          const newDoc = wrapDoc([
            makeParagraph([makeText(baseText, fmtB), makeText(`${siblingText} new`, 0)]),
          ]);
          expect(computeInlineDiff(oldDoc, newDoc).map((b) => b.type)).toEqual([
            'delete',
            'insert',
          ]);

          const mod = diffModifiedNode(
            makeParagraph([makeText(baseText, fmtA)]),
            makeParagraph([makeText(baseText, fmtB)]),
          );
          expect((mod.oldNode as any).children[0].style).toContain('line-through');
          expect((mod.newNode as any).children[0].style).toContain('background-color');
        },
      ),
      { numRuns: 80 },
    );

    const existingMarkStyle =
      'background-color: color-mix(in srgb, var(--rc-alert-caution) 22%, transparent); text-decoration: line-through;';
    const oldMarkedDoc = wrapDoc([
      makeParagraph([makeText('Hello', 0, existingMarkStyle)], { indent: 0 }),
    ]);
    const newMarkedDoc = wrapDoc([
      makeParagraph([makeText('Hello', 0, existingMarkStyle)], { indent: 1 }),
    ]);
    expect(computeInlineDiff(oldMarkedDoc, newMarkedDoc).map((b) => b.type)).toEqual([
      'delete',
      'insert',
    ]);
  });

  it('delta-stats antisymmetry and non-negativity (B14): added(A, B) === removed(B, A) across all metrics', () => {
    fc.assert(
      fc.property(docArb, docArb, (docA, docB) => {
        const ab = computeDeltaStats(docA, docB);
        const ba = computeDeltaStats(docB, docA);

        expect(ab.chars.added).toBeGreaterThanOrEqual(0);
        expect(ab.chars.removed).toBeGreaterThanOrEqual(0);
        expect(ab.words.added).toBeGreaterThanOrEqual(0);
        expect(ab.words.removed).toBeGreaterThanOrEqual(0);
        expect(ab.lines.added).toBeGreaterThanOrEqual(0);
        expect(ab.lines.removed).toBeGreaterThanOrEqual(0);

        expect(ab.chars.added).toBe(ba.chars.removed);
        expect(ab.chars.removed).toBe(ba.chars.added);
        expect(ab.words.added).toBe(ba.words.removed);
        expect(ab.words.removed).toBe(ba.words.added);
        expect(ab.lines.added).toBe(ba.lines.removed);
        expect(ab.lines.removed).toBe(ba.lines.added);
      }),
      { numRuns: 150 },
    );
  });

  it('delta-stats accuracy (B14): replaced blocks report actual lines added/removed and code/math/diagram edits are counted', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 6 }), (count) => {
        const oldDoc = wrapDoc(
          Array.from({ length: count }, (_, i) => makeParagraph([makeText(`alpha-${i}`)])),
        );
        const newDoc = wrapDoc(
          Array.from({ length: count }, (_, i) => makeParagraph([makeText(`omega-${i}`)])),
        );
        const stats = computeDeltaStats(oldDoc, newDoc);
        expect(stats.lines.added).toBe(count);
        expect(stats.lines.removed).toBe(count);
      }),
      { numRuns: 20 },
    );

    const codeStats = computeDeltaStats(
      wrapDoc([{ type: 'code-block', code: 'const x = 1;', language: 'ts', version: 1 } as any]),
      wrapDoc([
        {
          type: 'code-block',
          code: 'function helloWorld() { return 42; }',
          language: 'ts',
          version: 1,
        } as any,
      ]),
    );
    expect(codeStats.chars.added).toBeGreaterThan(0);
    expect(codeStats.words.added).toBe(4);
    expect(codeStats.words.removed).toBe(3);
    expect(codeStats.lines).toEqual({ added: 1, removed: 1 });

    const katexStats = computeDeltaStats(
      wrapDoc([{ type: 'katex-block', equation: 'E = mc^2', version: 1 } as any]),
      wrapDoc([{ type: 'katex-block', equation: 'a^2 + b^2 = c^2', version: 1 } as any]),
    );
    expect(katexStats.chars.added).toBeGreaterThan(0);
    expect(katexStats.lines).toEqual({ added: 1, removed: 1 });

    const mermaidStats = computeDeltaStats(
      wrapDoc([{ type: 'mermaid', diagram: 'graph TD\nA-->B', version: 1 } as any]),
      wrapDoc([{ type: 'mermaid', diagram: 'graph TD\nA-->C\nC-->D', version: 1 } as any]),
    );
    expect(mermaidStats.lines).toEqual({ added: 2, removed: 1 });

    const wordStats = computeDeltaStats(
      wrapDoc([makeParagraph([makeText('cat dog')])]),
      wrapDoc([makeParagraph([makeText('c d')])]),
    );
    expect(wordStats.words.removed).toBe(2);
    expect(wordStats.words.added).toBe(2);
  });
});
