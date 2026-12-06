import { describe, expect, it } from 'vitest';

import { applyOpsToSnapshot } from '../src/apply-ops';
import {
  acceptAndRebaseBatch,
  appendReviewBatch,
  createReviewBatch,
  detectConflicts,
  resolveReviewEntry,
} from '../src/review-engine';
import type { AgentOperation } from '../src/types';

function makeDoc(children: any[]) {
  return {
    root: {
      type: 'root',
      children,
      direction: 'ltr' as const,
      format: '' as const,
      indent: 0,
      version: 1,
    },
  };
}

function makeParagraph(text: string, blockId: string) {
  return {
    type: 'paragraph',
    children: [{ type: 'text', text, detail: 0, format: 0, mode: 'normal', style: '', version: 1 }],
    direction: 'ltr',
    format: '',
    indent: 0,
    version: 1,
    textFormat: 0,
    textStyle: '',
    $: { blockId },
  };
}

describe('applyOpsToSnapshot', () => {
  const base = makeDoc([makeParagraph('Hello', 'b1'), makeParagraph('World', 'b2')]);

  it('inserts a node after a block', () => {
    const ops: AgentOperation[] = [
      {
        op: 'insert',
        position: { type: 'after', blockId: 'b1' },
        node: makeParagraph('Middle', 'new1') as any,
      },
    ];
    const result = applyOpsToSnapshot(base, ops);
    const children = (result.root as any).children;
    expect(children).toHaveLength(3);
    expect(children[1].children[0].text).toBe('Middle');
  });

  it('replaces a block', () => {
    const ops: AgentOperation[] = [
      {
        op: 'replace',
        blockId: 'b1',
        node: makeParagraph('Replaced', 'b1') as any,
      },
    ];
    const result = applyOpsToSnapshot(base, ops);
    const children = (result.root as any).children;
    expect(children).toHaveLength(2);
    expect(children[0].children[0].text).toBe('Replaced');
  });

  it('deletes a block', () => {
    const ops: AgentOperation[] = [{ op: 'delete', blockId: 'b1' }];
    const result = applyOpsToSnapshot(base, ops);
    const children = (result.root as any).children;
    expect(children).toHaveLength(1);
    expect(children[0].children[0].text).toBe('World');
  });

  it('handles multiple ops sequentially', () => {
    const ops: AgentOperation[] = [
      { op: 'delete', blockId: 'b1' },
      {
        op: 'insert',
        position: { type: 'after', blockId: 'b2' },
        node: makeParagraph('New', 'b3') as any,
      },
    ];
    const result = applyOpsToSnapshot(base, ops);
    const children = (result.root as any).children;
    expect(children).toHaveLength(2);
    expect(children[0].children[0].text).toBe('World');
    expect(children[1].children[0].text).toBe('New');
  });

  it('keeps replace anchors stable for a following insert-after op', () => {
    const ops: AgentOperation[] = [
      {
        op: 'replace',
        blockId: 'b1',
        node: makeParagraph('Replaced', 'b1') as any,
      },
      {
        op: 'insert',
        position: { type: 'after', blockId: 'b1' },
        node: makeParagraph('Trailing', 'n1') as any,
      },
    ];

    const result = applyOpsToSnapshot(base, ops);
    const children = (result.root as any).children;

    expect(children).toHaveLength(3);
    expect(children[0].children[0].text).toBe('Replaced');
    expect(children[1].children[0].text).toBe('Trailing');
    expect(children[0].$?.blockId).toBe('b1');
  });

  it('preserves FIFO order for multi-node inserts before a block (B20)', () => {
    const doc = makeDoc([
      makeParagraph('B1', 'b1'),
      makeParagraph('B2', 'b2'),
      makeParagraph('B3', 'b3'),
    ]);
    const ops: AgentOperation[] = [
      {
        op: 'insert',
        position: { type: 'before', blockId: 'b2' },
        node: makeParagraph('X', 'x') as any,
      },
      {
        op: 'insert',
        position: { type: 'before', blockId: 'b2' },
        node: makeParagraph('Y', 'y') as any,
      },
      {
        op: 'insert',
        position: { type: 'before', blockId: 'b2' },
        node: makeParagraph('Z', 'z') as any,
      },
    ];
    const result = applyOpsToSnapshot(doc, ops);
    const texts = (result.root as any).children.map((c: any) => c.children[0].text);
    expect(texts).toEqual(['B1', 'X', 'Y', 'Z', 'B2', 'B3']);
  });

  it('preserves FIFO order for multi-node inserts at root index 0 (B21)', () => {
    const doc = makeDoc([makeParagraph('B1', 'b1')]);
    const ops: AgentOperation[] = [
      {
        op: 'insert',
        position: { type: 'root', index: 0 },
        node: makeParagraph('First', 'n1') as any,
      },
      {
        op: 'insert',
        position: { type: 'root', index: 0 },
        node: makeParagraph('Second', 'n2') as any,
      },
      {
        op: 'insert',
        position: { type: 'root', index: 0 },
        node: makeParagraph('Third', 'n3') as any,
      },
    ];
    const result = applyOpsToSnapshot(doc, ops);
    const texts = (result.root as any).children.map((c: any) => c.children[0].text);
    expect(texts).toEqual(['First', 'Second', 'Third', 'B1']);
  });
});

describe('createReviewBatch', () => {
  const base = makeDoc([makeParagraph('Hello', 'b1'), makeParagraph('World', 'b2')]);

  it('captures an anchor after the insertion point for root prepends', () => {
    const ops: AgentOperation[] = [
      {
        op: 'insert',
        position: { type: 'root', index: 0 },
        node: makeParagraph('Intro', 'b0') as any,
      },
    ];

    const batch = createReviewBatch(ops, base, 3);
    const [entry] = batch.entries;

    expect(entry.anchorBeforeId).toBeUndefined();
    expect(entry.anchorAfterId).toBe('b1');
    expect(entry.targetBlockId).toBe('b1');
    expect(batch.touchedBlockIds).toEqual(['b1']);
  });

  it('captures an anchor before the insertion point for root appends', () => {
    const ops: AgentOperation[] = [
      {
        op: 'insert',
        position: { type: 'root', index: 99 },
        node: makeParagraph('Outro', 'b3') as any,
      },
    ];

    const batch = createReviewBatch(ops, base, 3);
    const [entry] = batch.entries;

    expect(entry.anchorBeforeId).toBe('b2');
    expect(entry.anchorAfterId).toBeUndefined();
    expect(entry.targetBlockId).toBe('b2');
    expect(batch.touchedBlockIds).toEqual(['b2']);
  });

  it('captures both adjacent anchors for between-block inserts', () => {
    const ops: AgentOperation[] = [
      {
        op: 'insert',
        position: { type: 'after', blockId: 'b1' },
        node: makeParagraph('Middle', 'b1-5') as any,
      },
    ];

    const batch = createReviewBatch(ops, base, 3);
    const [entry] = batch.entries;

    expect(entry.anchorBeforeId).toBe('b1');
    expect(entry.anchorAfterId).toBe('b2');
    expect(entry.targetBlockId).toBe('b1');
  });
});

describe('detectConflicts', () => {
  const base = makeDoc([makeParagraph('Hello', 'b1'), makeParagraph('World', 'b2')]);

  it('marks sequential inserts on the same anchor as order dependent', () => {
    const first = createReviewBatch(
      [
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b1' },
          node: makeParagraph('First insert', 'n1') as any,
        },
      ],
      base,
      0,
    );
    const second = createReviewBatch(
      [
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b1' },
          node: makeParagraph('Second insert', 'n2') as any,
        },
      ],
      base,
      0,
    );

    const result = detectConflicts({
      documentRevision: 0,
      batches: [first, second],
    });

    expect(result.batches[0].status).toBe('order_dependent');
    expect(result.batches[1].status).toBe('order_dependent');
  });

  it('marks delete and anchored insert as conflicted', () => {
    const deleting = createReviewBatch([{ op: 'delete', blockId: 'b1' }], base, 0);
    const inserting = createReviewBatch(
      [
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b1' },
          node: makeParagraph('Inserted after deleted block', 'n1') as any,
        },
      ],
      base,
      0,
    );

    const result = detectConflicts({
      documentRevision: 0,
      batches: [deleting, inserting],
    });

    expect(result.batches[0].status).toBe('conflicted');
    expect(result.batches[1].status).toBe('conflicted');
  });

  it('marks replace and replace on the same block as conflicted', () => {
    const first = createReviewBatch(
      [
        {
          op: 'replace',
          blockId: 'b1',
          node: makeParagraph('First rewrite', 'b1') as any,
        },
      ],
      base,
      0,
    );
    const second = createReviewBatch(
      [
        {
          op: 'replace',
          blockId: 'b1',
          node: makeParagraph('Second rewrite', 'b1') as any,
        },
      ],
      base,
      0,
    );

    const result = detectConflicts({
      documentRevision: 0,
      batches: [first, second],
    });

    expect(result.batches[0].status).toBe('conflicted');
    expect(result.batches[1].status).toBe('conflicted');
  });
});

describe('acceptAndRebaseBatch', () => {
  const base = makeDoc([makeParagraph('Hello', 'b1'), makeParagraph('World', 'b2')]);

  it('increments revision and rebases remaining inserts onto the accepted preview', () => {
    const first = createReviewBatch(
      [
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b1' },
          node: makeParagraph('First insert', 'n1') as any,
        },
      ],
      base,
      0,
    );
    const second = createReviewBatch(
      [
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b1' },
          node: makeParagraph('Second insert', 'n2') as any,
        },
      ],
      base,
      0,
    );

    const result = acceptAndRebaseBatch(
      detectConflicts({
        documentRevision: 0,
        batches: [first, second],
      }),
      first.id,
    );

    expect(result.documentRevision).toBe(1);
    const accepted = result.batches.find((batch) => batch.id === first.id)!;
    const rebased = result.batches.find((batch) => batch.id === second.id)!;

    expect(accepted.status).toBe('accepted');
    expect(rebased.baseRevision).toBe(1);
    expect(rebased.status).toBe('pending');
    expect((rebased.baseSnapshot.root as any).children ?? []).toHaveLength(3);
  });

  it('keeps already resolved entries resolved when a sibling batch is accepted', () => {
    const first = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('Hello!', 'b1') as any }],
      base,
      0,
    );
    const second = createReviewBatch(
      [
        { op: 'replace', blockId: 'b2', node: makeParagraph('World!', 'b2') as any },
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b2' },
          node: makeParagraph('Tail', 'n1') as any,
        },
      ],
      base,
      0,
    );
    const rejectedEntry = second.entries[0]!;
    const pendingEntry = second.entries[1]!;
    const state = {
      documentRevision: 0,
      batches: [
        first,
        { ...second, entries: [{ ...rejectedEntry, status: 'rejected' as const }, pendingEntry] },
      ],
    };

    const result = acceptAndRebaseBatch(detectConflicts(state), first.id);
    const rebased = result.batches.find((batch) => batch.id === second.id)!;

    expect(rebased.baseRevision).toBe(1);
    expect(rebased.entries.map((entry) => [entry.id, entry.status])).toEqual([
      [rejectedEntry.id, 'rejected'],
      [pendingEntry.id, 'pending'],
    ]);

    const accepted = acceptAndRebaseBatch(result, second.id);
    expect(
      accepted.batches.find((batch) => batch.id === second.id)!.entries.map((e) => e.status),
    ).toEqual(['rejected', 'accepted']);
    expect((rebased.previewSnapshot.root as any).children.map((c: any) => c.$.blockId)).toEqual([
      'b1',
      'b2',
      'n1',
    ]);
  });

  it('marks a batch as conflicted when rebase target no longer exists', () => {
    const deleting = createReviewBatch([{ op: 'delete', blockId: 'b1' }], base, 0);
    const inserting = createReviewBatch(
      [
        {
          op: 'insert',
          position: { type: 'after', blockId: 'b1' },
          node: makeParagraph('Inserted after deleted block', 'n1') as any,
        },
      ],
      base,
      0,
    );

    const result = acceptAndRebaseBatch(
      detectConflicts({
        documentRevision: 0,
        batches: [deleting, inserting],
      }),
      deleting.id,
    );

    const rebased = result.batches.find((batch) => batch.id === inserting.id)!;

    expect(result.documentRevision).toBe(1);
    expect(rebased.status).toBe('conflicted');
    expect(rebased.baseRevision).toBe(0);
  });

  it('preserves write-write conflict when accepted batch modifies the same block (B22)', () => {
    const first = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('Edit 1', 'b1') as any }],
      base,
      0,
    );
    const second = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('Edit 2', 'b1') as any }],
      base,
      0,
    );
    const originalFp = second.entries[0]!.originalFingerprint;

    const conflicted = detectConflicts({ documentRevision: 0, batches: [first, second] });
    const afterAccept = acceptAndRebaseBatch(conflicted, first.id);
    const sibling = afterAccept.batches.find((b) => b.id === second.id)!;

    expect(sibling.status).toBe('conflicted');
    expect(sibling.baseRevision).toBe(0);
    expect(sibling.entries[0]!.status).toBe('conflicted');
    expect(sibling.entries[0]!.originalFingerprint).toBe(originalFp);
  });

  it('excludes rejected entries from previewSnapshot and sibling rebase base (B23)', () => {
    const first = createReviewBatch(
      [
        { op: 'replace', blockId: 'b1', node: makeParagraph('B1-new', 'b1') as any },
        { op: 'delete', blockId: 'b2' },
      ],
      base,
      0,
    );
    const second = createReviewBatch(
      [{ op: 'replace', blockId: 'b2', node: makeParagraph('B2-edited', 'b2') as any }],
      base,
      0,
    );

    let state = resolveReviewEntry(
      { documentRevision: 0, batches: [first, second] },
      first.id,
      first.entries[1]!.id,
      'rejected',
    );
    const textsAfterReject = (state.batches[0]!.previewSnapshot.root as any).children.map(
      (c: any) => c.children[0].text,
    );
    expect(textsAfterReject).toEqual(['B1-new', 'World']);

    state = acceptAndRebaseBatch(state, first.id);
    const accepted = state.batches.find((b) => b.id === first.id)!;
    const sibling = state.batches.find((b) => b.id === second.id)!;

    expect(
      (accepted.previewSnapshot.root as any).children.map((c: any) => c.children[0].text),
    ).toEqual(['B1-new', 'World']);
    expect(sibling.status).toBe('pending');
    expect(sibling.baseRevision).toBe(1);
  });
});

describe('appendReviewBatch', () => {
  const base = makeDoc([makeParagraph('Hello', 'b1'), makeParagraph('World', 'b2')]);

  it('supersedes a pending entry on the same block instead of marking both conflicted', () => {
    const first = createReviewBatch(
      [
        { op: 'replace', blockId: 'b1', node: makeParagraph('First', 'b1') as any },
        { op: 'replace', blockId: 'b2', node: makeParagraph('Keep me', 'b2') as any },
      ],
      base,
      0,
    );
    const second = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('Second', 'b1') as any }],
      base,
      0,
    );

    const result = appendReviewBatch({ documentRevision: 0, batches: [first] }, second);
    const [older, newer] = result.batches;

    expect(older.status).toBe('pending');
    expect(older.entries.map((e) => e.status)).toEqual(['rejected', 'pending']);
    expect(newer.status).toBe('pending');
  });

  it('rejects the whole older batch when every entry is superseded', () => {
    const first = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('First', 'b1') as any }],
      base,
      0,
    );
    const second = createReviewBatch([{ op: 'delete', blockId: 'b1' }], base, 0);

    const result = appendReviewBatch({ documentRevision: 0, batches: [first] }, second);

    expect(result.batches[0].status).toBe('rejected');
    expect(result.batches[1].status).toBe('pending');
  });

  it('leaves already resolved entries alone', () => {
    const first = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('First', 'b1') as any }],
      base,
      0,
    );
    const accepted = {
      ...first,
      status: 'accepted' as const,
      entries: first.entries.map((e) => ({ ...e, status: 'accepted' as const })),
    };
    const second = createReviewBatch(
      [{ op: 'replace', blockId: 'b1', node: makeParagraph('Second', 'b1') as any }],
      base,
      0,
    );

    const result = appendReviewBatch({ documentRevision: 0, batches: [accepted] }, second);

    expect(result.batches[0].entries[0].status).toBe('accepted');
    expect(result.batches[1].status).toBe('pending');
  });
});
