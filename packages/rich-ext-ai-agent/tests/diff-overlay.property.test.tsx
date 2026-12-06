// @vitest-environment happy-dom
import type {
  AgentOperation,
  AgentStore,
  NodePosition,
  ReviewBatch,
} from '@haklex/rich-agent-core';
import { applyOpsToSnapshot, createAgentStore, createReviewBatch } from '@haklex/rich-agent-core';
import { blockIdState } from '@haklex/rich-editor';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import * as fc from 'fast-check';
import type { LexicalEditor, SerializedEditorState, SerializedLexicalNode } from 'lexical';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isTextNode,
  $setState,
  ParagraphNode,
  TextNode,
} from 'lexical';
import { act, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AgentDiffEditNode } from '../src/nodes/AgentDiffEditNode';
import { $isAgentDiffNode } from '../src/nodes/AgentDiffNode';
import { getAgentDiffReviewController } from '../src/plugins/diff-node-controller';
import { DiffReviewOverlayPlugin } from '../src/plugins/DiffReviewOverlayPlugin';
import { REVIEW_CURRENT_ATTR } from '../src/plugins/review-navigation';
import {
  getSanitizedOperationNode,
  stripBlockIdFromSerializedNode,
} from '../src/plugins/sanitize-operation-node';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

function makeParagraph(text: string, blockId?: string): SerializedLexicalNode {
  return {
    type: 'paragraph',
    ...(blockId ? { $: { blockId } } : {}),
    children: [
      {
        type: 'text',
        text,
        detail: 0,
        format: 0,
        mode: 'normal',
        style: '',
        version: 1,
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    textFormat: 0,
    textStyle: '',
    version: 1,
  } as unknown as SerializedLexicalNode;
}

function extractText(node: SerializedLexicalNode): string {
  const n = node as { text?: string; children?: SerializedLexicalNode[] };
  if (n.text) return n.text;
  if (n.children) return n.children.map(extractText).join('');
  return '';
}

function textsOfSnapshot(state: SerializedEditorState): string[] {
  const children = ((state.root as unknown as { children?: SerializedLexicalNode[] }).children ??
    []) as SerializedLexicalNode[];
  return children.map(extractText);
}

function readEditorTexts(editor: LexicalEditor): string[] {
  const json = editor.getEditorState().toJSON() as SerializedEditorState;
  return textsOfSnapshot(json);
}

function readEditorDiffCount(editor: LexicalEditor): number {
  let count = 0;
  editor.getEditorState().read(() => {
    for (const child of $getRoot().getChildren()) {
      if ($isAgentDiffNode(child)) count++;
    }
  });
  return count;
}

function readEditorBlockIds(editor: LexicalEditor): Array<string | undefined> {
  const json = editor.getEditorState().toJSON() as SerializedEditorState;
  const children = ((json.root as unknown as { children?: SerializedLexicalNode[] }).children ??
    []) as SerializedLexicalNode[];
  return children.map((c) => (c as unknown as { $?: { blockId?: string } }).$?.blockId);
}

type MountedHarness = {
  container: HTMLDivElement;
  editor: LexicalEditor;
  root: Root;
  store: AgentStore;
  unmount: () => Promise<void>;
};

const activeHarnesses: MountedHarness[] = [];

afterEach(async () => {
  while (activeHarnesses.length > 0) {
    const h = activeHarnesses.pop()!;
    await h.unmount();
  }
  document.body.innerHTML = '';
});

function CaptureEditor({ onEditor }: { onEditor: (editor: LexicalEditor) => void }) {
  const [editor] = useLexicalComposerContext();
  useLayoutEffect(() => {
    onEditor(editor);
  }, [editor, onEditor]);
  return null;
}

async function mountOverlay({
  initialBlocks,
  store = createAgentStore(),
  withContentEditable = true,
  rootStyle,
}: {
  initialBlocks: Array<{ blockId: string; text: string }>;
  store?: AgentStore;
  withContentEditable?: boolean;
  rootStyle?: Record<string, string>;
}): Promise<MountedHarness> {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  let capturedEditor: LexicalEditor | null = null;

  await act(async () => {
    root.render(
      <LexicalComposer
        initialConfig={{
          namespace: 'DiffOverlayPropertyTest',
          nodes: [ParagraphNode, TextNode, AgentDiffEditNode],
          onError: (error) => {
            throw error;
          },
          editorState: () => {
            const rootNode = $getRoot();
            rootNode.clear();
            for (const block of initialBlocks) {
              const p = $createParagraphNode();
              $setState(p, blockIdState, block.blockId);
              p.append($createTextNode(block.text));
              rootNode.append(p);
            }
          },
        }}
      >
        {withContentEditable && <ContentEditable aria-label="Test Editor" style={rootStyle} />}
        <DiffReviewOverlayPlugin store={store} />
        <CaptureEditor
          onEditor={(ed) => {
            capturedEditor = ed;
          }}
        />
      </LexicalComposer>,
    );
  });

  if (!capturedEditor) {
    throw new Error('Failed to capture LexicalEditor instance');
  }

  let unmounted = false;
  const harness: MountedHarness = {
    container,
    editor: capturedEditor,
    root,
    store,
    unmount: async () => {
      if (unmounted) return;
      unmounted = true;
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
  activeHarnesses.push(harness);
  return harness;
}

describe('DiffReviewOverlayPlugin — chained op anchor resolution', () => {
  it('keeps replace anchor addressable for N chained after/before inserts and follow-up turns', async () => {
    const tokenArb = fc.stringMatching(/^[A-Za-z0-9]{1,6}$/);

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 5 }),
        fc.nat(),
        fc.array(tokenArb, { minLength: 1, maxLength: 4 }),
        fc.array(tokenArb, { minLength: 1, maxLength: 4 }),
        async (blockCount, targetSeed, afterTokens, beforeTokens) => {
          const initialBlocks = Array.from({ length: blockCount }, (_, i) => ({
            blockId: `b${i}`,
            text: `Init${i}`,
          }));
          const harness = await mountOverlay({ initialBlocks });

          try {
            const targetId = `b${targetSeed % blockCount}`;
            const baseSnapshot = harness.editor.getEditorState().toJSON() as SerializedEditorState;

            await act(async () => {
              harness.editor.update(
                () => {
                  const targetNode = $getRoot().getChildAtIndex(targetSeed % blockCount);
                  const first =
                    targetNode && 'getFirstDescendant' in targetNode
                      ? (targetNode as ParagraphNode).getFirstDescendant()
                      : null;
                  if ($isTextNode(first)) {
                    first.select(0, first.getTextContentSize());
                  }
                },
                { discrete: true },
              );
            });

            const ops: AgentOperation[] = [
              {
                op: 'replace',
                blockId: targetId,
                node: makeParagraph(`Replaced_${targetId}`, targetId),
              },
              ...afterTokens.map<AgentOperation>((t) => ({
                op: 'insert',
                position: { type: 'after', blockId: targetId },
                node: makeParagraph(`After_${t}`),
              })),
              ...beforeTokens.map<AgentOperation>((t) => ({
                op: 'insert',
                position: { type: 'before', blockId: targetId },
                node: makeParagraph(`Before_${t}`),
              })),
            ];

            const batch = createReviewBatch(ops, baseSnapshot, 0);
            await act(async () => {
              harness.store.getState().addReviewBatch(batch);
            });

            expect(readEditorDiffCount(harness.editor)).toBe(ops.length);

            const followUpOp: AgentOperation = {
              op: 'insert',
              position: { type: 'after', blockId: targetId },
              node: makeParagraph('FollowUp'),
            };
            const followUpBatch = createReviewBatch([followUpOp], baseSnapshot, 0);
            await act(async () => {
              harness.store.getState().addReviewBatch(followUpBatch);
            });

            expect(readEditorDiffCount(harness.editor)).toBe(ops.length + 1);

            const controller = getAgentDiffReviewController(harness.editor)!;
            expect(controller).not.toBeNull();
            await act(async () => {
              controller.acceptBatch(batch.id);
              controller.acceptBatch(followUpBatch.id);
            });

            expect(readEditorDiffCount(harness.editor)).toBe(0);
            const finalTexts = readEditorTexts(harness.editor);
            expect(finalTexts).toContain(`Replaced_${targetId}`);
            expect(finalTexts).toContain('FollowUp');
            for (const t of afterTokens) expect(finalTexts).toContain(`After_${t}`);
            for (const t of beforeTokens) expect(finalTexts).toContain(`Before_${t}`);
          } finally {
            await harness.unmount();
          }
        },
      ),
      { numRuns: 20 },
    );
  });
});

describe('DiffReviewOverlayPlugin — accept-all equivalence to applyOpsToSnapshot', () => {
  type ValidStepSpec =
    | { kind: 'replace'; targetSeed: number; text: string }
    | { kind: 'delete'; targetSeed: number }
    | { kind: 'insert_after'; targetSeed: number; text: string }
    | { kind: 'insert_before'; targetSeed: number; text: string }
    | { kind: 'insert_root'; index: number | undefined; text: string };

  const tokenArb = fc.stringMatching(/^[A-Za-z0-9]{1,6}$/);
  const stepSpecArb: fc.Arbitrary<ValidStepSpec> = fc.oneof(
    fc.record({ kind: fc.constant('replace' as const), targetSeed: fc.nat(10), text: tokenArb }),
    fc.record({ kind: fc.constant('delete' as const), targetSeed: fc.nat(10) }),
    fc.record({
      kind: fc.constant('insert_after' as const),
      targetSeed: fc.nat(10),
      text: tokenArb,
    }),
    fc.record({
      kind: fc.constant('insert_before' as const),
      targetSeed: fc.nat(10),
      text: tokenArb,
    }),
    fc.record({
      kind: fc.constant('insert_root' as const),
      index: fc.option(fc.integer({ min: -1, max: 6 }), { nil: undefined }),
      text: tokenArb,
    }),
  );

  function buildValidOps(blockIds: string[], specs: ValidStepSpec[]): AgentOperation[] {
    const live = [...blockIds];
    const replacedOrDeleted = new Set<string>();
    const ops: AgentOperation[] = [];

    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      if (s.kind === 'insert_root' || live.length === 0) {
        const index = s.kind === 'insert_root' ? s.index : undefined;
        const pos: NodePosition = index === undefined ? { type: 'root' } : { type: 'root', index };
        ops.push({
          op: 'insert',
          position: pos,
          node: makeParagraph(`R_${i}_${s.kind === 'delete' ? 'x' : s.text}`),
        });
        continue;
      }

      const id = live[s.targetSeed % live.length];
      if (s.kind === 'delete') {
        if (replacedOrDeleted.has(id)) continue;
        replacedOrDeleted.add(id);
        live.splice(live.indexOf(id), 1);
        ops.push({ op: 'delete', blockId: id });
      } else if (s.kind === 'replace') {
        if (replacedOrDeleted.has(id)) continue;
        replacedOrDeleted.add(id);
        ops.push({ op: 'replace', blockId: id, node: makeParagraph(`U_${i}_${s.text}`, id) });
      } else if (s.kind === 'insert_after') {
        ops.push({
          op: 'insert',
          position: { type: 'after', blockId: id },
          node: makeParagraph(`A_${i}_${s.text}`),
        });
      } else {
        ops.push({
          op: 'insert',
          position: { type: 'before', blockId: id },
          node: makeParagraph(`B_${i}_${s.text}`),
        });
      }
    }

    return ops;
  }

  it('accepting a batch produces the exact same block sequence as applyOpsToSnapshot', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 5 }),
        fc.array(stepSpecArb, { minLength: 1, maxLength: 8 }),
        async (blockCount, specs) => {
          const initialBlocks = Array.from({ length: blockCount }, (_, i) => ({
            blockId: `b${i}`,
            text: `Init${i}`,
          }));
          const ops = buildValidOps(
            initialBlocks.map((b) => b.blockId),
            specs,
          );
          if (ops.length === 0) return;

          const harness = await mountOverlay({ initialBlocks });
          try {
            const baseSnapshot = harness.editor.getEditorState().toJSON() as SerializedEditorState;
            const expectedTexts = textsOfSnapshot(applyOpsToSnapshot(baseSnapshot, ops));

            const batch = createReviewBatch(ops, baseSnapshot, 0);
            await act(async () => {
              harness.store.getState().addReviewBatch(batch);
            });

            expect(readEditorDiffCount(harness.editor)).toBe(ops.length);

            const controller = getAgentDiffReviewController(harness.editor)!;
            await act(async () => {
              controller.acceptBatch(batch.id);
            });

            expect(readEditorDiffCount(harness.editor)).toBe(0);
            expect(readEditorTexts(harness.editor)).toEqual(expectedTexts);
          } finally {
            await harness.unmount();
          }
        },
      ),
      { numRuns: 35 },
    );
  });

  it('rejecting a batch restores the exact original document', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 5 }),
        fc.array(stepSpecArb, { minLength: 1, maxLength: 6 }),
        async (blockCount, specs) => {
          const initialBlocks = Array.from({ length: blockCount }, (_, i) => ({
            blockId: `b${i}`,
            text: `Orig${i}`,
          }));
          const ops = buildValidOps(
            initialBlocks.map((b) => b.blockId),
            specs,
          );
          if (ops.length === 0) return;

          const harness = await mountOverlay({ initialBlocks });
          try {
            const baseSnapshot = harness.editor.getEditorState().toJSON() as SerializedEditorState;
            const originalTexts = initialBlocks.map((b) => b.text);

            const batch = createReviewBatch(ops, baseSnapshot, 0);
            await act(async () => {
              harness.store.getState().addReviewBatch(batch);
            });

            const controller = getAgentDiffReviewController(harness.editor)!;
            await act(async () => {
              controller.rejectBatch(batch.id);
            });

            expect(readEditorDiffCount(harness.editor)).toBe(0);
            expect(readEditorTexts(harness.editor)).toEqual(originalTexts);
          } finally {
            await harness.unmount();
          }
        },
      ),
      { numRuns: 25 },
    );
  });
});

describe('DiffReviewOverlayPlugin — entry resolution without resurrection', () => {
  it('never resurrects individually resolved entries when a sibling batch is accepted and triggers rebase', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.constantFrom<'accepted' | 'rejected' | 'pending'>('accepted', 'rejected', 'pending'),
          {
            minLength: 2,
            maxLength: 3,
          },
        ),
        async (entryDecisions) => {
          const initialBlocks = [
            { blockId: 'b0', text: 'Zero' },
            { blockId: 'b1', text: 'One' },
            { blockId: 'b2', text: 'Two' },
            { blockId: 'b3', text: 'Three' },
          ];
          const harness = await mountOverlay({ initialBlocks });

          try {
            const baseSnapshot = harness.editor.getEditorState().toJSON() as SerializedEditorState;

            const batch1 = createReviewBatch(
              [{ op: 'replace', blockId: 'b0', node: makeParagraph('Zero-B1', 'b0') }],
              baseSnapshot,
              0,
            );
            const batch2Ops: AgentOperation[] = entryDecisions.map((_, idx) => ({
              op: 'replace',
              blockId: `b${idx + 1}`,
              node: makeParagraph(`Edited-${idx + 1}`, `b${idx + 1}`),
            }));
            const batch2 = createReviewBatch(batch2Ops, baseSnapshot, 0);

            await act(async () => {
              harness.store.getState().addReviewBatch(batch1);
              harness.store.getState().addReviewBatch(batch2);
            });

            const controller = getAgentDiffReviewController(harness.editor)!;

            for (let i = 0; i < entryDecisions.length; i++) {
              const decision = entryDecisions[i];
              if (decision === 'pending') continue;
              const entry = batch2.entries[i];
              let nodeKey: string | null = null;
              harness.editor.getEditorState().read(() => {
                for (const child of $getRoot().getChildren()) {
                  if (
                    $isAgentDiffNode(child) &&
                    child.getBatchId() === batch2.id &&
                    child.getDiffEntryId() === entry.id
                  ) {
                    nodeKey = child.getKey();
                    break;
                  }
                }
              });
              expect(nodeKey).not.toBeNull();
              await act(async () => {
                if (decision === 'accepted') {
                  controller.acceptNode(nodeKey!, batch2.id, entry.id);
                } else {
                  controller.rejectNode(nodeKey!, batch2.id, entry.id);
                }
              });
            }

            await act(async () => {
              controller.acceptBatch(batch1.id);
            });

            const expectedPending = entryDecisions.filter((d) => d === 'pending').length;
            expect(readEditorDiffCount(harness.editor)).toBe(expectedPending);

            const updatedBatch2 = harness.store
              .getState()
              .reviewState?.batches.find((b: ReviewBatch) => b.id === batch2.id);
            expect(updatedBatch2).toBeDefined();
            expect(updatedBatch2!.entries.map((e) => e.status)).toEqual(entryDecisions);
          } finally {
            await harness.unmount();
          }
        },
      ),
      { numRuns: 20 },
    );
  });

  it('preserves blockId for moved blocks (delete + insert same id) while stripping untrusted insert blockIds', async () => {
    const initialBlocks = [
      { blockId: 'b1', text: 'First' },
      { blockId: 'b2', text: 'Second' },
    ];
    const harness = await mountOverlay({ initialBlocks });
    const baseSnapshot = harness.editor.getEditorState().toJSON() as SerializedEditorState;

    const batch = createReviewBatch(
      [
        { op: 'delete', blockId: 'b1' },
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b2' },
          node: makeParagraph('First-moved', 'b1'),
        },
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b2' },
          node: makeParagraph('Fresh-untrusted', 'spoofed-id'),
        },
      ],
      baseSnapshot,
      0,
    );

    await act(async () => {
      harness.store.getState().addReviewBatch(batch);
    });

    const controller = getAgentDiffReviewController(harness.editor)!;
    await act(async () => {
      controller.acceptBatch(batch.id);
    });

    expect(readEditorTexts(harness.editor)).toEqual(['Second', 'First-moved', 'Fresh-untrusted']);
    const blockIds = readEditorBlockIds(harness.editor);
    expect(blockIds[0]).toBe('b2');
    expect(blockIds[1]).toBe('b1');
    expect(blockIds[2]).toBeUndefined();
  });
});

describe('DiffReviewOverlayPlugin — teardown and null rootEl safety', () => {
  it('cleans up controller, data-review-current attribute, keyboard listener, and preserves root element margins on unmount', async () => {
    const harness = await mountOverlay({
      initialBlocks: [
        { blockId: 'b1', text: 'One' },
        { blockId: 'b2', text: 'Two' },
      ],
      rootStyle: { marginTop: '12px', marginBottom: '24px' },
    });

    const rootEl = harness.editor.getRootElement()!;
    expect(rootEl).not.toBeNull();
    expect(rootEl.style.marginTop).toBe('12px');
    expect(rootEl.style.marginBottom).toBe('24px');

    const baseSnapshot = harness.editor.getEditorState().toJSON() as SerializedEditorState;
    const batch = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('One-edited', 'b1') }],
      baseSnapshot,
      0,
    );

    await act(async () => {
      harness.store.getState().addReviewBatch(batch);
    });

    expect(getAgentDiffReviewController(harness.editor)).not.toBeNull();
    const highlighted = harness.container.querySelector(`[${REVIEW_CURRENT_ATTR}="true"]`);
    expect(highlighted).not.toBeNull();

    await harness.unmount();

    expect(getAgentDiffReviewController(harness.editor)).toBeNull();
    expect(highlighted?.getAttribute(REVIEW_CURRENT_ATTR)).toBeNull();
    expect(rootEl.style.marginTop).toBe('12px');
    expect(rootEl.style.marginBottom).toBe('24px');

    const beforeStatuses = harness.store
      .getState()
      .reviewState?.batches[0]?.entries.map((e) => e.status);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, metaKey: true, bubbles: true }),
    );
    const afterStatuses = harness.store
      .getState()
      .reviewState?.batches[0]?.entries.map((e) => e.status);
    expect(afterStatuses).toEqual(beforeStatuses);
  });

  it('operates and unmounts cleanly without throwing when editor.getRootElement() === null', async () => {
    const harness = await mountOverlay({
      initialBlocks: [{ blockId: 'b1', text: 'Detached' }],
      withContentEditable: false,
    });

    expect(harness.editor.getRootElement()).toBeNull();

    const baseSnapshot = harness.editor.getEditorState().toJSON() as SerializedEditorState;
    const batch = createReviewBatch(
      [
        { op: 'replace', blockId: 'b1', node: makeParagraph('Detached-new', 'b1') },
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b1' },
          node: makeParagraph('Appended'),
        },
      ],
      baseSnapshot,
      0,
    );

    await act(async () => {
      harness.store.getState().addReviewBatch(batch);
    });

    expect(readEditorDiffCount(harness.editor)).toBe(2);

    expect(() => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
      );
    }).not.toThrow();

    const controller = getAgentDiffReviewController(harness.editor)!;
    await act(async () => {
      controller.acceptBatch(batch.id);
    });

    expect(readEditorTexts(harness.editor)).toEqual(['Detached-new', 'Appended']);
    await expect(harness.unmount()).resolves.toBeUndefined();
    expect(getAgentDiffReviewController(harness.editor)).toBeNull();
  });
});

describe('getSanitizedOperationNode / stripBlockIdFromSerializedNode (property)', () => {
  type ArbitraryNode = {
    type: string;
    version: number;
    text?: string;
    $?: Record<string, unknown>;
    children?: ArbitraryNode[];
  };

  const stateRecordArb: fc.Arbitrary<Record<string, unknown> | undefined> = fc.option(
    fc
      .record(
        {
          blockId: fc.option(fc.string({ minLength: 1, maxLength: 12 }), { nil: undefined }),
          tone: fc.option(fc.constantFrom('info', 'warn', 'error'), { nil: undefined }),
          customFlag: fc.option(fc.boolean(), { nil: undefined }),
        },
        { requiredKeys: [] },
      )
      .map((obj) => {
        const clean: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(obj)) {
          if (v !== undefined) clean[k] = v;
        }
        return clean;
      }),
    { nil: undefined },
  );

  const treeNodeArb: fc.Arbitrary<ArbitraryNode> = fc.letrec((tie) => ({
    node: fc
      .record({
        type: fc.constantFrom('paragraph', 'heading', 'list', 'listitem', 'text'),
        version: fc.constant(1),
        text: fc.option(fc.string({ maxLength: 16 }), { nil: undefined }),
        $: stateRecordArb,
        children: fc.option(
          fc.array(tie('node') as fc.Arbitrary<ArbitraryNode>, { minLength: 0, maxLength: 3 }),
          { nil: undefined },
        ),
      })
      .map((raw) => {
        const out: ArbitraryNode = { type: raw.type, version: raw.version };
        if (raw.text !== undefined) out.text = raw.text;
        if (raw.$ !== undefined) out.$ = raw.$;
        if (raw.children !== undefined) out.children = raw.children;
        return out;
      }),
  })).node;

  function assertNoBlockIdAnywhere(node: ArbitraryNode) {
    if (node.$ !== undefined) {
      expect('blockId' in node.$).toBe(false);
      expect(Object.keys(node.$).length).toBeGreaterThan(0);
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        assertNoBlockIdAnywhere(child);
      }
    }
  }

  function assertNonBlockIdMetadataPreserved(original: ArbitraryNode, sanitized: ArbitraryNode) {
    expect(sanitized.type).toBe(original.type);
    expect(sanitized.text).toBe(original.text);
    const expectedRest = original.$
      ? Object.fromEntries(Object.entries(original.$).filter(([k]) => k !== 'blockId'))
      : {};
    if (Object.keys(expectedRest).length === 0) {
      expect(sanitized.$).toBeUndefined();
    } else {
      expect(sanitized.$).toEqual(expectedRest);
    }
    expect(sanitized.children?.length).toBe(original.children?.length);
    if (original.children && sanitized.children) {
      for (let i = 0; i < original.children.length; i++) {
        assertNonBlockIdMetadataPreserved(original.children[i], sanitized.children[i]);
      }
    }
  }

  it('recursively strips blockId at every depth while preserving other metadata and never mutating input', () => {
    fc.assert(
      fc.property(
        treeNodeArb,
        fc.constantFrom<'insert' | 'replace'>('insert', 'replace'),
        (tree, opKind) => {
          const snapshotBefore = JSON.stringify(tree);
          const op: AgentOperation =
            opKind === 'insert'
              ? {
                  op: 'insert',
                  position: { type: 'root', index: 0 },
                  node: tree as unknown as SerializedLexicalNode,
                }
              : {
                  op: 'replace',
                  blockId: 'b1',
                  node: tree as unknown as SerializedLexicalNode,
                };

          const sanitized = getSanitizedOperationNode(op) as unknown as ArbitraryNode;
          expect(sanitized).not.toBeNull();
          assertNoBlockIdAnywhere(sanitized);
          assertNonBlockIdMetadataPreserved(tree, sanitized);
          expect(JSON.stringify(tree)).toBe(snapshotBefore);

          const sanitizedTwice = stripBlockIdFromSerializedNode(sanitized);
          expect(sanitizedTwice).toEqual(sanitized);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('returns null for delete operations and nodes without type', () => {
    expect(getSanitizedOperationNode({ op: 'delete', blockId: 'b1' })).toBeNull();
    expect(
      getSanitizedOperationNode({
        op: 'insert',
        position: { type: 'root' },
        node: {} as SerializedLexicalNode,
      }),
    ).toBeNull();
  });
});
