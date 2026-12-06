import '@haklex/rich-litexml';

import * as fc from 'fast-check';
import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';
import { describe, expect, it } from 'vitest';

import { applyOpsToSnapshot } from '../src/apply-ops';
import { createDocumentTools } from '../src/document-tools';
import {
  acceptAndRebaseBatch,
  appendReviewBatch,
  createReviewBatch,
  reconcileReviewBatches,
  rejectBatch,
  resolveReviewEntry,
} from '../src/review-engine';
import type { ReviewBatch, ReviewEntryStatus, ReviewState } from '../src/review-types';
import { createSnapshot } from '../src/snapshot';
import type { AgentOperation, NodePosition } from '../src/types';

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

function makeDoc(children: SerializedLexicalNode[]): SerializedEditorState {
  return {
    root: {
      type: 'root',
      children,
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
    },
  } as unknown as SerializedEditorState;
}

function extractText(node: SerializedLexicalNode): string {
  const n = node as { text?: string; children?: SerializedLexicalNode[] };
  if (n.text) return n.text;
  if (n.children) return n.children.map(extractText).join('');
  return '';
}

function textsOf(state: SerializedEditorState): string[] {
  const children = ((state.root as unknown as { children?: SerializedLexicalNode[] }).children ??
    []) as SerializedLexicalNode[];
  return children.map(extractText);
}

function blockIdsOf(state: SerializedEditorState): string[] {
  const children = ((state.root as unknown as { children?: SerializedLexicalNode[] }).children ??
    []) as SerializedLexicalNode[];
  return children
    .map((c) => (c as unknown as { $?: { blockId?: string } }).$?.blockId)
    .filter((id): id is string => typeof id === 'string');
}

function xmlEscape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

describe('multi-node insert_node FIFO order (property)', () => {
  const tokenArb = fc.stringMatching(/^[A-Za-z0-9]{1,8}$/);
  const payloadsArb = fc.array(tokenArb, { minLength: 1, maxLength: 7 });

  it('preserves exact FIFO order immediately before blockId in applyOpsToSnapshot and search_document', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 6 }),
        fc.nat(),
        payloadsArb,
        async (blockCount, anchorSeed, payloads) => {
          const initialBlocks = Array.from({ length: blockCount }, (_, i) =>
            makeParagraph(`B${i}`, `b${i}`),
          );
          const base = makeDoc(initialBlocks);
          const anchorIdx = anchorSeed % blockCount;
          const anchorId = `b${anchorIdx}`;

          const ops: AgentOperation[] = [];
          const tools = createDocumentTools(createSnapshot(base), ops);
          const insertTool = tools.find((t) => t.name === 'insert_node')!;
          const searchTool = tools.find((t) => t.name === 'search_document')!;

          const xml = payloads.map((t) => `<p>${xmlEscape(t)}</p>`).join('');
          const res = await insertTool.execute({
            position: { type: 'before', blockId: anchorId },
            xml,
          });
          expect(res.ok).toBe(true);

          const expected = [
            ...Array.from({ length: anchorIdx }, (_, i) => `B${i}`),
            ...payloads,
            ...Array.from({ length: blockCount - anchorIdx }, (_, i) => `B${anchorIdx + i}`),
          ];

          const applied = applyOpsToSnapshot(base, ops);
          const searchRes = await searchTool.execute({ query: '' });
          expect(searchRes.ok).toBe(true);
          const searchTexts = JSON.parse((searchRes as { ok: true; content: string }).content).map(
            (m: { textContent: string }) => m.textContent,
          );

          expect(textsOf(applied)).toEqual(expected);
          expect(searchTexts).toEqual(expected);
        },
      ),
      { numRuns: 80 },
    );
  });

  it('preserves exact FIFO order immediately after blockId in applyOpsToSnapshot and search_document', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 6 }),
        fc.nat(),
        payloadsArb,
        async (blockCount, anchorSeed, payloads) => {
          const initialBlocks = Array.from({ length: blockCount }, (_, i) =>
            makeParagraph(`B${i}`, `b${i}`),
          );
          const base = makeDoc(initialBlocks);
          const anchorIdx = anchorSeed % blockCount;
          const anchorId = `b${anchorIdx}`;

          const ops: AgentOperation[] = [];
          const tools = createDocumentTools(createSnapshot(base), ops);
          const insertTool = tools.find((t) => t.name === 'insert_node')!;
          const searchTool = tools.find((t) => t.name === 'search_document')!;

          const xml = payloads.map((t) => `<p>${xmlEscape(t)}</p>`).join('');
          const res = await insertTool.execute({
            position: { type: 'after', blockId: anchorId },
            xml,
          });
          expect(res.ok).toBe(true);

          const expected = [
            ...Array.from({ length: anchorIdx + 1 }, (_, i) => `B${i}`),
            ...payloads,
            ...Array.from(
              { length: blockCount - anchorIdx - 1 },
              (_, i) => `B${anchorIdx + 1 + i}`,
            ),
          ];

          const applied = applyOpsToSnapshot(base, ops);
          const searchRes = await searchTool.execute({ query: '' });
          expect(searchRes.ok).toBe(true);
          const searchTexts = JSON.parse((searchRes as { ok: true; content: string }).content).map(
            (m: { textContent: string }) => m.textContent,
          );

          expect(textsOf(applied)).toEqual(expected);
          expect(searchTexts).toEqual(expected);
        },
      ),
      { numRuns: 80 },
    );
  });

  it('preserves exact FIFO order at arbitrary root indices (including empty doc, negative, 0, middle, past-end, undefined)', async () => {
    const indexArb = fc.option(fc.integer({ min: -3, max: 10 }), { nil: undefined });

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 6 }),
        indexArb,
        payloadsArb,
        async (blockCount, rootIndex, payloads) => {
          const initialBlocks = Array.from({ length: blockCount }, (_, i) =>
            makeParagraph(`B${i}`, `b${i}`),
          );
          const base = makeDoc(initialBlocks);

          const ops: AgentOperation[] = [];
          const tools = createDocumentTools(createSnapshot(base), ops);
          const insertTool = tools.find((t) => t.name === 'insert_node')!;
          const searchTool = tools.find((t) => t.name === 'search_document')!;

          const position: NodePosition =
            rootIndex === undefined ? { type: 'root' } : { type: 'root', index: rootIndex };
          const xml = payloads.map((t) => `<p>${xmlEscape(t)}</p>`).join('');
          const res = await insertTool.execute({ position, xml });
          expect(res.ok).toBe(true);

          const clamped = Math.min(Math.max(rootIndex ?? blockCount, 0), blockCount);
          const baseTexts = Array.from({ length: blockCount }, (_, i) => `B${i}`);
          const expected = [
            ...baseTexts.slice(0, clamped),
            ...payloads,
            ...baseTexts.slice(clamped),
          ];

          const applied = applyOpsToSnapshot(base, ops);
          const searchRes = await searchTool.execute({ query: '' });
          expect(searchRes.ok).toBe(true);
          const searchTexts = JSON.parse((searchRes as { ok: true; content: string }).content).map(
            (m: { textContent: string }) => m.textContent,
          );

          expect(textsOf(applied)).toEqual(expected);
          expect(searchTexts).toEqual(expected);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('stagedBlocks vs applyOpsToSnapshot equivalence (property)', () => {
  type ToolStep =
    | { kind: 'insert_before'; targetIdx: number; payloads: string[] }
    | { kind: 'insert_after'; targetIdx: number; payloads: string[] }
    | { kind: 'insert_root'; index: number | undefined; payloads: string[] }
    | { kind: 'replace'; targetIdx: number; payloads: string[] }
    | { kind: 'delete'; targetIdx: number };

  const tokenArb = fc.stringMatching(/^[A-Za-z0-9]{1,6}$/);
  const payloadsArb = fc.array(tokenArb, { minLength: 1, maxLength: 4 });
  const stepArb: fc.Arbitrary<ToolStep> = fc.oneof(
    fc.record({
      kind: fc.constant('insert_before' as const),
      targetIdx: fc.integer({ min: 0, max: 6 }),
      payloads: payloadsArb,
    }),
    fc.record({
      kind: fc.constant('insert_after' as const),
      targetIdx: fc.integer({ min: 0, max: 6 }),
      payloads: payloadsArb,
    }),
    fc.record({
      kind: fc.constant('insert_root' as const),
      index: fc.option(fc.integer({ min: -2, max: 10 }), { nil: undefined }),
      payloads: payloadsArb,
    }),
    fc.record({
      kind: fc.constant('replace' as const),
      targetIdx: fc.integer({ min: 0, max: 6 }),
      payloads: payloadsArb,
    }),
    fc.record({
      kind: fc.constant('delete' as const),
      targetIdx: fc.integer({ min: 0, max: 6 }),
    }),
  );

  it('tool staging validates deleted blocks and matches applyOpsToSnapshot at every step', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 5 }),
        fc.array(stepArb, { minLength: 1, maxLength: 14 }),
        async (blockCount, steps) => {
          const initialBlocks = Array.from({ length: blockCount }, (_, i) =>
            makeParagraph(`Init${i}`, `b${i}`),
          );
          const base = makeDoc(initialBlocks);
          const ops: AgentOperation[] = [];
          const tools = createDocumentTools(createSnapshot(base), ops);
          const insertTool = tools.find((t) => t.name === 'insert_node')!;
          const replaceTool = tools.find((t) => t.name === 'replace_node')!;
          const deleteTool = tools.find((t) => t.name === 'delete_node')!;
          const searchTool = tools.find((t) => t.name === 'search_document')!;

          const liveBlockIds = new Set(Array.from({ length: blockCount }, (_, i) => `b${i}`));

          for (const step of steps) {
            const opsBefore = ops.length;
            if (step.kind === 'insert_root') {
              const position: NodePosition =
                step.index === undefined ? { type: 'root' } : { type: 'root', index: step.index };
              const xml = step.payloads.map((t) => `<p>${xmlEscape(t)}</p>`).join('');
              const res = await insertTool.execute({ position, xml });
              expect(res.ok).toBe(true);
            } else {
              const blockId = `b${step.targetIdx}`;
              const shouldExist = liveBlockIds.has(blockId);
              if (step.kind === 'delete') {
                const res = await deleteTool.execute({ blockId });
                expect(res.ok).toBe(shouldExist);
                if (shouldExist) {
                  liveBlockIds.delete(blockId);
                } else {
                  expect(ops.length).toBe(opsBefore);
                }
              } else if (step.kind === 'replace') {
                const xml = step.payloads.map((t) => `<p>${xmlEscape(t)}</p>`).join('');
                const res = await replaceTool.execute({ blockId, xml });
                expect(res.ok).toBe(shouldExist);
                if (!shouldExist) {
                  expect(ops.length).toBe(opsBefore);
                }
              } else {
                const type = step.kind === 'insert_before' ? 'before' : 'after';
                const xml = step.payloads.map((t) => `<p>${xmlEscape(t)}</p>`).join('');
                const res = await insertTool.execute({ position: { type, blockId }, xml });
                expect(res.ok).toBe(shouldExist);
                if (!shouldExist) {
                  expect(ops.length).toBe(opsBefore);
                }
              }
            }

            const applied = applyOpsToSnapshot(base, ops);
            const searchRes = await searchTool.execute({ query: '' });
            expect(searchRes.ok).toBe(true);
            const searchTexts = JSON.parse(
              (searchRes as { ok: true; content: string }).content,
            ).map((m: { textContent: string }) => m.textContent);

            expect(searchTexts).toEqual(textsOf(applied));
          }
        },
      ),
      { numRuns: 70 },
    );
  });

  it('raw operation queues (even with missing or deleted anchors) produce identical sequences in search_document and applyOpsToSnapshot', async () => {
    const rawOpArb = (idPool: string[]): fc.Arbitrary<AgentOperation> =>
      fc.oneof(
        fc.record({
          op: fc.constant('insert' as const),
          position: fc.oneof(
            fc.record({
              type: fc.constant('before' as const),
              blockId: fc.constantFrom(...idPool),
            }),
            fc.record({ type: fc.constant('after' as const), blockId: fc.constantFrom(...idPool) }),
            fc.record({
              type: fc.constant('root' as const),
              index: fc.option(fc.integer({ min: -2, max: 8 }), { nil: undefined }),
            }),
          ),
          node: tokenArb.map((t) => makeParagraph(`I_${t}`)),
        }),
        fc.record({
          op: fc.constant('replace' as const),
          blockId: fc.constantFrom(...idPool),
          node: fc
            .tuple(fc.constantFrom(...idPool), tokenArb)
            .map(([id, t]) => makeParagraph(`R_${t}`, id)),
        }),
        fc.record({
          op: fc.constant('delete' as const),
          blockId: fc.constantFrom(...idPool),
        }),
      );

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 5 }).chain((n) => {
          const ids = [...Array.from({ length: n }, (_, i) => `b${i}`), 'missing'];
          return fc.tuple(fc.constant(n), fc.array(rawOpArb(ids), { minLength: 0, maxLength: 16 }));
        }),
        async ([blockCount, rawOps]) => {
          const ops: AgentOperation[] = rawOps.map((op) =>
            op.op === 'replace'
              ? { ...op, node: makeParagraph(extractText(op.node), op.blockId) }
              : op,
          );
          const base = makeDoc(
            Array.from({ length: blockCount }, (_, i) => makeParagraph(`B${i}`, `b${i}`)),
          );
          const tools = createDocumentTools(createSnapshot(base), ops);
          const searchTool = tools.find((t) => t.name === 'search_document')!;

          const applied = applyOpsToSnapshot(base, ops);
          const searchRes = await searchTool.execute({ query: '' });
          expect(searchRes.ok).toBe(true);
          const searchTexts = JSON.parse((searchRes as { ok: true; content: string }).content).map(
            (m: { textContent: string }) => m.textContent,
          );

          expect(searchTexts).toEqual(textsOf(applied));
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('review-engine state machine invariants (fc.commands)', () => {
  type MachineModel = {
    currentBase: SerializedEditorState;
    documentRevision: number;
    resolvedEntries: Map<string, 'accepted' | 'rejected'>;
    finalBatches: Map<string, 'accepted' | 'rejected'>;
    batchIds: string[];
    nextTag: number;
  };

  type MachineReal = {
    state: ReviewState;
  };

  type OpSpec =
    | { kind: 'replace'; targetSeed: number; tag: string }
    | { kind: 'delete'; targetSeed: number }
    | { kind: 'insert_after'; targetSeed: number; tag: string }
    | { kind: 'insert_before'; targetSeed: number; tag: string }
    | { kind: 'insert_root'; index: number | undefined; tag: string };

  function materializeOps(
    base: SerializedEditorState,
    specs: OpSpec[],
    tagPrefix: string,
  ): AgentOperation[] {
    const ids = blockIdsOf(base);
    const ops: AgentOperation[] = [];
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const text = `${tagPrefix}_${i}_${spec.kind === 'delete' ? '' : spec.tag}`;
      if (spec.kind === 'insert_root' || ids.length === 0) {
        const index = spec.kind === 'insert_root' ? spec.index : undefined;
        ops.push({
          op: 'insert',
          position: index === undefined ? { type: 'root' } : { type: 'root', index },
          node: makeParagraph(text, `ins_${tagPrefix}_${i}`),
        });
      } else {
        const targetId = ids[spec.targetSeed % ids.length];
        if (spec.kind === 'replace') {
          ops.push({ op: 'replace', blockId: targetId, node: makeParagraph(text, targetId) });
        } else if (spec.kind === 'delete') {
          ops.push({ op: 'delete', blockId: targetId });
        } else if (spec.kind === 'insert_after') {
          ops.push({
            op: 'insert',
            position: { type: 'after', blockId: targetId },
            node: makeParagraph(text, `ins_${tagPrefix}_${i}`),
          });
        } else {
          ops.push({
            op: 'insert',
            position: { type: 'before', blockId: targetId },
            node: makeParagraph(text, `ins_${tagPrefix}_${i}`),
          });
        }
      }
    }
    return ops;
  }

  function assertGlobalInvariants(m: MachineModel, r: MachineReal) {
    expect(r.state.documentRevision).toBe(m.documentRevision);

    for (const batch of r.state.batches) {
      const prevFinal = m.finalBatches.get(batch.id);
      if (prevFinal) {
        expect(batch.status).toBe(prevFinal);
      } else if (batch.status === 'accepted' || batch.status === 'rejected') {
        m.finalBatches.set(batch.id, batch.status);
      }

      for (const entry of batch.entries) {
        const key = `${batch.id}:${entry.id}`;
        const prevEntryStatus = m.resolvedEntries.get(key);
        if (prevEntryStatus) {
          expect(entry.status).toBe(prevEntryStatus);
        } else if (entry.status === 'accepted' || entry.status === 'rejected') {
          m.resolvedEntries.set(key, entry.status);
        }
      }

      if (batch.status === 'accepted' || batch.status === 'rejected') {
        const acceptedOps = batch.entries.filter((e) => e.status === 'accepted').map((e) => e.op);
        expect(textsOf(batch.previewSnapshot)).toEqual(
          textsOf(applyOpsToSnapshot(batch.baseSnapshot, acceptedOps)),
        );
      }
    }
  }

  class AddBatchCmd implements fc.Command<MachineModel, MachineReal> {
    constructor(
      readonly specs: OpSpec[],
      readonly useAppend: boolean,
    ) {}

    check(m: Readonly<MachineModel>) {
      return m.batchIds.length < 8;
    }

    run(m: MachineModel, r: MachineReal) {
      const tag = `t${m.nextTag++}`;
      const ops = materializeOps(m.currentBase, this.specs, tag);
      const batch = createReviewBatch(ops, m.currentBase, m.documentRevision);
      m.batchIds.push(batch.id);

      if (this.useAppend) {
        r.state = appendReviewBatch(r.state, batch);
      } else {
        r.state = reconcileReviewBatches({
          ...r.state,
          batches: [...r.state.batches, batch],
        });
      }

      assertGlobalInvariants(m, r);
    }

    toString() {
      return `${this.useAppend ? 'AppendBatch' : 'AddBatch'}(${this.specs.length})`;
    }
  }

  class ResolveEntryCmd implements fc.Command<MachineModel, MachineReal> {
    constructor(
      readonly batchSeed: number,
      readonly entrySeed: number,
      readonly resolution: 'accepted' | 'rejected',
    ) {}

    check(m: Readonly<MachineModel>) {
      return m.batchIds.length > 0;
    }

    run(m: MachineModel, r: MachineReal) {
      const batch = r.state.batches[this.batchSeed % r.state.batches.length];
      if (!batch || batch.entries.length === 0) return;
      const entry = batch.entries[this.entrySeed % batch.entries.length];

      r.state = resolveReviewEntry(r.state, batch.id, entry.id, this.resolution);

      const updatedBatch = r.state.batches.find((b) => b.id === batch.id)!;
      if (updatedBatch.status !== 'accepted' && updatedBatch.status !== 'rejected') {
        const hasAcceptedBeforeRebase = updatedBatch.entries.some(
          (e) => e.status === 'accepted' && updatedBatch.baseRevision > 0,
        );
        if (!hasAcceptedBeforeRebase) {
          const nonRejectedOps = updatedBatch.entries
            .filter((e) => e.status !== 'rejected')
            .map((e) => e.op);
          expect(textsOf(updatedBatch.previewSnapshot)).toEqual(
            textsOf(applyOpsToSnapshot(updatedBatch.baseSnapshot, nonRejectedOps)),
          );
        }
      }

      assertGlobalInvariants(m, r);
    }

    toString() {
      return `ResolveEntry(${this.resolution})`;
    }
  }

  class AcceptAndRebaseCmd implements fc.Command<MachineModel, MachineReal> {
    constructor(readonly batchSeed: number) {}

    check(m: Readonly<MachineModel>) {
      return m.batchIds.length > 0;
    }

    run(m: MachineModel, r: MachineReal) {
      const candidates = r.state.batches.filter(
        (b) => b.status !== 'accepted' && b.status !== 'rejected',
      );
      if (candidates.length === 0) return;

      const target = candidates[this.batchSeed % candidates.length];
      const preSiblings = new Map<
        string,
        {
          baseRevision: number;
          entries: Array<{
            id: string;
            op: AgentOperation;
            status: ReviewEntryStatus;
            originalFingerprint: string;
          }>;
        }
      >();
      for (const b of r.state.batches) {
        if (b.id !== target.id && b.status !== 'accepted' && b.status !== 'rejected') {
          preSiblings.set(b.id, {
            baseRevision: b.baseRevision,
            entries: b.entries.map((e) => ({
              id: e.id,
              op: e.op,
              status: e.status,
              originalFingerprint: e.originalFingerprint,
            })),
          });
        }
      }

      const effectiveTargetOps = target.entries
        .filter((e) => e.status !== 'rejected')
        .map((e) => e.op);
      const expectedAcceptedSnapshot = applyOpsToSnapshot(target.baseSnapshot, effectiveTargetOps);
      const effectiveModifiedIds = new Set<string>();
      for (const op of effectiveTargetOps) {
        if (op.op === 'replace' || op.op === 'delete') {
          effectiveModifiedIds.add(op.blockId);
        }
      }

      r.state = acceptAndRebaseBatch(r.state, target.id);
      m.documentRevision += 1;
      m.currentBase = expectedAcceptedSnapshot;

      const acceptedBatch = r.state.batches.find((b) => b.id === target.id)!;
      expect(textsOf(acceptedBatch.previewSnapshot)).toEqual(textsOf(expectedAcceptedSnapshot));

      for (const [sibId, pre] of preSiblings) {
        const post = r.state.batches.find((b) => b.id === sibId)!;
        const conflictingEntryIds = pre.entries
          .filter(
            (e) =>
              (e.status === 'pending' || e.status === 'conflicted') &&
              (e.op.op === 'replace' || e.op.op === 'delete') &&
              effectiveModifiedIds.has(e.op.blockId),
          )
          .map((e) => e.id);

        if (conflictingEntryIds.length > 0) {
          expect(post.status).toBe('conflicted');
          expect(post.baseRevision).toBe(pre.baseRevision);
          for (const entryId of conflictingEntryIds) {
            const preEntry = pre.entries.find((e) => e.id === entryId)!;
            const postEntry = post.entries.find((e) => e.id === entryId)!;
            expect(postEntry.status).toBe('conflicted');
            expect(postEntry.originalFingerprint).toBe(preEntry.originalFingerprint);
          }
        }
      }

      assertGlobalInvariants(m, r);
    }

    toString() {
      return 'AcceptAndRebase';
    }
  }

  class RejectBatchCmd implements fc.Command<MachineModel, MachineReal> {
    constructor(readonly batchSeed: number) {}

    check(m: Readonly<MachineModel>) {
      return m.batchIds.length > 0;
    }

    run(m: MachineModel, r: MachineReal) {
      const batch = r.state.batches[this.batchSeed % r.state.batches.length];
      if (!batch) return;
      r.state = reconcileReviewBatches(rejectBatch(r.state, batch.id));
      assertGlobalInvariants(m, r);
    }

    toString() {
      return 'RejectBatch';
    }
  }

  class ReconcileCmd implements fc.Command<MachineModel, MachineReal> {
    check() {
      return true;
    }

    run(m: MachineModel, r: MachineReal) {
      r.state = reconcileReviewBatches(r.state);
      assertGlobalInvariants(m, r);
    }

    toString() {
      return 'Reconcile';
    }
  }

  const tagArb = fc.stringMatching(/^[a-z]{1,4}$/);
  const opSpecArb: fc.Arbitrary<OpSpec> = fc.oneof(
    fc.record({ kind: fc.constant('replace' as const), targetSeed: fc.nat(10), tag: tagArb }),
    fc.record({ kind: fc.constant('delete' as const), targetSeed: fc.nat(10) }),
    fc.record({ kind: fc.constant('insert_after' as const), targetSeed: fc.nat(10), tag: tagArb }),
    fc.record({ kind: fc.constant('insert_before' as const), targetSeed: fc.nat(10), tag: tagArb }),
    fc.record({
      kind: fc.constant('insert_root' as const),
      index: fc.option(fc.integer({ min: 0, max: 6 }), { nil: undefined }),
      tag: tagArb,
    }),
  );

  const commandArb = fc.oneof(
    fc
      .tuple(fc.array(opSpecArb, { minLength: 1, maxLength: 3 }), fc.boolean())
      .map(([specs, useAppend]) => new AddBatchCmd(specs, useAppend)),
    fc
      .tuple(fc.nat(10), fc.nat(10), fc.constantFrom('accepted' as const, 'rejected' as const))
      .map(([b, e, res]) => new ResolveEntryCmd(b, e, res)),
    fc.nat(10).map((b) => new AcceptAndRebaseCmd(b)),
    fc.nat(10).map((b) => new RejectBatchCmd(b)),
    fc.constant(new ReconcileCmd()),
  );

  it('maintains all review-engine state machine invariants across arbitrary command sequences', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 5 }),
        fc.commands([commandArb], { maxCommands: 25 }),
        (blockCount, cmds) => {
          const initialDoc = makeDoc(
            Array.from({ length: blockCount }, (_, i) => makeParagraph(`Block${i}`, `b${i}`)),
          );
          const setup = () => ({
            model: {
              currentBase: initialDoc,
              documentRevision: 0,
              resolvedEntries: new Map<string, 'accepted' | 'rejected'>(),
              finalBatches: new Map<string, 'accepted' | 'rejected'>(),
              batchIds: [] as string[],
              nextTag: 0,
            },
            real: {
              state: { documentRevision: 0, batches: [] as ReviewBatch[] },
            },
          });

          fc.modelRun(setup, cmds);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('scales cleanly on large documents and op batches without losing accuracy', () => {
    const N = 500;
    const base = makeDoc(Array.from({ length: N }, (_, i) => makeParagraph(`P${i}`, `b${i}`)));
    const ops: AgentOperation[] = [];
    for (let i = 0; i < 100; i++) {
      ops.push({
        op: 'replace',
        blockId: `b${i * 2}`,
        node: makeParagraph(`R${i * 2}`, `b${i * 2}`),
      });
    }
    for (let i = 0; i < 50; i++) {
      ops.push({
        op: 'insert',
        position: { type: 'before', blockId: 'b250' },
        node: makeParagraph(`Before_${i}`),
      });
    }
    for (let i = 0; i < 50; i++) {
      ops.push({
        op: 'insert',
        position: { type: 'after', blockId: 'b300' },
        node: makeParagraph(`After_${i}`),
      });
    }
    for (let i = 400; i < 450; i++) {
      ops.push({ op: 'delete', blockId: `b${i}` });
    }

    const batch = createReviewBatch(ops, base, 0);
    const texts = textsOf(batch.previewSnapshot);
    expect(texts).toHaveLength(N + 50 + 50 - 50);
    expect(texts[0]).toBe('R0');
    const b250Idx = texts.indexOf('P250');
    expect(texts.slice(b250Idx - 50, b250Idx)).toEqual(
      Array.from({ length: 50 }, (_, i) => `Before_${i}`),
    );
    const b300Idx = texts.indexOf('P300');
    expect(texts.slice(b300Idx + 1, b300Idx + 51)).toEqual(
      Array.from({ length: 50 }, (_, i) => `After_${i}`),
    );
    expect(texts.includes('P400')).toBe(false);
    expect(texts.includes('P449')).toBe(false);
    expect(texts.includes('P450')).toBe(true);
  });
});
