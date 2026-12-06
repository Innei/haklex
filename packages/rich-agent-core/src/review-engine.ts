import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';
import { nanoid } from 'nanoid';

import type { ReviewBatch, ReviewEntry, ReviewState } from './review-types';
import type { AgentOperation } from './types';

function getBlockId(node: SerializedLexicalNode): string | undefined {
  return (node as any).$?.blockId as string | undefined;
}

function resolveRootInsertIndex(index: number | undefined, length: number): number {
  const resolved = index ?? length;
  return Math.min(Math.max(resolved, 0), length);
}

function getChildBlockId(children: SerializedLexicalNode[], index: number): string | undefined {
  const child = children[index];
  return child ? getBlockId(child) : undefined;
}

type SnapshotBlockIndex = {
  children: SerializedLexicalNode[];
  blockMap: Map<string, SerializedLexicalNode>;
  indexMap: Map<string, number>;
  fingerprintCache: Map<string, string>;
};

function buildSnapshotBlockIndex(snapshot: SerializedEditorState): SnapshotBlockIndex {
  const children = snapshotChildren(snapshot);
  const blockMap = new Map<string, SerializedLexicalNode>();
  const indexMap = new Map<string, number>();

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    const id = getBlockId(child);
    if (id && !blockMap.has(id)) {
      blockMap.set(id, child);
      indexMap.set(id, i);
    }
  }

  return {
    children,
    blockMap,
    indexMap,
    fingerprintCache: new Map(),
  };
}

function getIndexedFingerprint(index: SnapshotBlockIndex, blockId: string): string | undefined {
  const cached = index.fingerprintCache.get(blockId);
  if (cached !== undefined) return cached;

  const node = index.blockMap.get(blockId);
  if (!node) return undefined;

  const fp = fingerprint(node);
  index.fingerprintCache.set(blockId, fp);
  return fp;
}

function getInsertAnchors(
  children: SerializedLexicalNode[],
  indexMap: Map<string, number>,
  position: Extract<AgentOperation, { op: 'insert' }>['position'],
): Pick<ReviewEntry, 'anchorAfterId' | 'anchorBeforeId' | 'targetBlockId'> {
  if (position.type === 'root') {
    const index = resolveRootInsertIndex(position.index, children.length);
    const anchorBeforeId = getChildBlockId(children, index - 1);
    const anchorAfterId = getChildBlockId(children, index);
    return {
      targetBlockId: anchorAfterId ?? anchorBeforeId,
      anchorBeforeId,
      anchorAfterId,
    };
  }

  const index = indexMap.get(position.blockId);
  if (index === undefined) {
    return {
      targetBlockId: position.blockId,
      anchorBeforeId: position.type === 'after' ? position.blockId : undefined,
      anchorAfterId: position.type === 'before' ? position.blockId : undefined,
    };
  }

  if (position.type === 'after') {
    return {
      targetBlockId: position.blockId,
      anchorBeforeId: getChildBlockId(children, index),
      anchorAfterId: getChildBlockId(children, index + 1),
    };
  }

  return {
    targetBlockId: position.blockId,
    anchorBeforeId: getChildBlockId(children, index - 1),
    anchorAfterId: getChildBlockId(children, index),
  };
}

function snapshotChildren(snapshot: SerializedEditorState): SerializedLexicalNode[] {
  return ((snapshot.root as any).children ?? []) as SerializedLexicalNode[];
}

export type AppliedBlock = {
  blockId: string | undefined;
  displayId: string;
  node: SerializedLexicalNode;
};

type BlockListNode = {
  blockId: string | undefined;
  value: AppliedBlock;
  prev: BlockListNode | null;
  next: BlockListNode | null;
  attached: boolean;
};

export function applyOpsToBlocks(
  initial: ReadonlyArray<{ blockId: string | undefined; node: SerializedLexicalNode }>,
  ops: AgentOperation[],
): AppliedBlock[] {
  const list: { head: BlockListNode | null; tail: BlockListNode | null; size: number } = {
    head: null,
    tail: null,
    size: 0,
  };
  let hasDuplicates = false;
  const byId = new Map<string, BlockListNode>();

  const appendNode = (node: BlockListNode) => {
    node.prev = list.tail;
    node.next = null;
    if (list.tail) {
      list.tail.next = node;
    } else {
      list.head = node;
    }
    list.tail = node;
    node.attached = true;
    list.size++;
  };

  const insertBeforeNode = (anchor: BlockListNode, node: BlockListNode) => {
    node.prev = anchor.prev;
    node.next = anchor;
    if (anchor.prev) {
      anchor.prev.next = node;
    } else {
      list.head = node;
    }
    anchor.prev = node;
    node.attached = true;
    list.size++;
  };

  const insertAfterNode = (anchor: BlockListNode, node: BlockListNode) => {
    node.prev = anchor;
    node.next = anchor.next;
    if (anchor.next) {
      anchor.next.prev = node;
    } else {
      list.tail = node;
    }
    anchor.next = node;
    node.attached = true;
    list.size++;
  };

  const unlinkNode = (node: BlockListNode) => {
    if (node.prev) {
      node.prev.next = node.next;
    } else {
      list.head = node.next;
    }
    if (node.next) {
      node.next.prev = node.prev;
    } else {
      list.tail = node.prev;
    }
    node.prev = null;
    node.next = null;
    node.attached = false;
    list.size--;
  };

  const nodeAt = (index: number): BlockListNode | null => {
    if (index <= 0) return list.head;
    if (index >= list.size) return null;
    if (index <= list.size >> 1) {
      let cur = list.head;
      for (let i = 0; i < index && cur; i++) cur = cur.next;
      return cur;
    }
    let cur = list.tail;
    for (let i = list.size - 1; i > index && cur; i--) cur = cur.prev;
    return cur;
  };

  const registerId = (id: string | undefined, node: BlockListNode) => {
    if (!id) return;
    if (byId.has(id)) {
      hasDuplicates = true;
    } else {
      byId.set(id, node);
    }
  };

  const refreshIdLookup = (id: string) => {
    for (let cur = list.head; cur; cur = cur.next) {
      if (cur.blockId === id) {
        byId.set(id, cur);
        return;
      }
    }
    byId.delete(id);
  };

  for (const item of initial) {
    const blockNode: BlockListNode = {
      blockId: item.blockId,
      value: {
        blockId: item.blockId,
        displayId: item.blockId ?? '',
        node: { ...item.node },
      },
      prev: null,
      next: null,
      attached: false,
    };
    appendNode(blockNode);
    registerId(item.blockId, blockNode);
  }

  const lastInsertedAfter = new Map<string, BlockListNode>();
  const lastInsertedAtRoot = new Map<number, BlockListNode>();
  let insertedCounter = 0;

  for (const op of ops) {
    if (op.op === 'insert') {
      if (!op.node?.type) continue;
      const pos = op.position;
      const nodeBlockId = getBlockId(op.node);

      if (pos.type === 'root') {
        const displayId = nodeBlockId ?? `staged-${++insertedCounter}`;
        const newNode: BlockListNode = {
          blockId: nodeBlockId,
          value: { blockId: nodeBlockId, displayId, node: op.node },
          prev: null,
          next: null,
          attached: false,
        };

        if (pos.index === undefined) {
          appendNode(newNode);
        } else {
          const prevInserted = lastInsertedAtRoot.get(pos.index);
          if (prevInserted?.attached) {
            insertAfterNode(prevInserted, newNode);
          } else {
            const idx = resolveRootInsertIndex(pos.index, list.size);
            const atIdx = nodeAt(idx);
            if (atIdx) {
              insertBeforeNode(atIdx, newNode);
            } else {
              appendNode(newNode);
            }
          }
          lastInsertedAtRoot.set(pos.index, newNode);
        }

        registerId(nodeBlockId, newNode);
      } else {
        const anchor = byId.get(pos.blockId);
        if (!anchor) continue;

        const displayId = nodeBlockId ?? `staged-${++insertedCounter}`;
        const newNode: BlockListNode = {
          blockId: nodeBlockId,
          value: { blockId: nodeBlockId, displayId, node: op.node },
          prev: null,
          next: null,
          attached: false,
        };

        if (pos.type === 'after') {
          const prevInserted = lastInsertedAfter.get(pos.blockId);
          if (prevInserted?.attached) {
            insertAfterNode(prevInserted, newNode);
          } else {
            insertAfterNode(anchor, newNode);
          }
          lastInsertedAfter.set(pos.blockId, newNode);
        } else {
          // For `before`, inserting immediately before `anchor` naturally preserves
          // FIFO order across consecutive inserts without advancing past `anchor`.
          insertBeforeNode(anchor, newNode);
        }

        registerId(nodeBlockId, newNode);
      }
    } else if (op.op === 'replace') {
      if (!op.node?.type) continue;
      const target = byId.get(op.blockId);
      if (!target) continue;

      const nextId = getBlockId(op.node);
      target.value = {
        blockId: nextId,
        displayId: nextId ?? op.blockId,
        node: op.node,
      };

      if (nextId !== target.blockId) {
        const oldId = target.blockId;
        target.blockId = nextId;
        if (oldId) {
          if (hasDuplicates) {
            refreshIdLookup(oldId);
          } else {
            byId.delete(oldId);
          }
        }
        registerId(nextId, target);
      }
    } else if (op.op === 'delete') {
      const target = byId.get(op.blockId);
      if (!target) continue;

      if (!hasDuplicates) {
        unlinkNode(target);
        byId.delete(op.blockId);
      } else {
        let cur = list.head;
        while (cur) {
          const next = cur.next;
          if (cur.blockId === op.blockId) {
            unlinkNode(cur);
          }
          cur = next;
        }
        byId.delete(op.blockId);
      }
    }
  }

  const result: AppliedBlock[] = Array.from({ length: list.size });
  let i = 0;
  for (let cur = list.head; cur; cur = cur.next) {
    result[i++] = cur.value;
  }
  return result;
}

export function applyOpsToSnapshot(
  base: SerializedEditorState,
  ops: AgentOperation[],
): SerializedEditorState {
  const baseChildren = snapshotChildren(base);
  const applied = applyOpsToBlocks(
    baseChildren.map((child) => ({ blockId: getBlockId(child), node: child })),
    ops,
  );
  const children = applied.map((block) => block.node);

  return {
    root: { ...base.root, children } as any,
  };
}

function fingerprint(node: SerializedLexicalNode): string {
  return JSON.stringify(node);
}

function extractTouchedBlockIds(entries: ReviewEntry[]): string[] {
  const ids = new Set<string>();
  for (const entry of entries) {
    if (entry.targetBlockId) ids.add(entry.targetBlockId);
  }
  return [...ids];
}

function isUnresolvedEntryStatus(status: ReviewEntry['status']): boolean {
  return status === 'pending' || status === 'conflicted';
}

function computeActivePreviewSnapshot(
  baseSnapshot: SerializedEditorState,
  entries: ReviewEntry[],
): SerializedEditorState {
  const activeOps: AgentOperation[] = [];
  for (const entry of entries) {
    if (entry.status !== 'rejected') {
      activeOps.push(entry.op);
    }
  }
  return applyOpsToSnapshot(baseSnapshot, activeOps);
}

function updateResolvedBatch(
  state: ReviewState,
  batchId: string,
  status: 'accepted' | 'rejected',
): ReviewState {
  return {
    ...state,
    batches: state.batches.map((batch) => {
      if (batch.id !== batchId || isFinalBatchStatus(batch.status)) {
        return batch;
      }

      const entries = batch.entries.map((entry) =>
        isUnresolvedEntryStatus(entry.status) ? { ...entry, status } : entry,
      );
      const acceptedOps: AgentOperation[] = [];
      let hasAccepted = false;
      for (const entry of entries) {
        if (entry.status === 'accepted') {
          hasAccepted = true;
          acceptedOps.push(entry.op);
        }
      }
      const nextStatus =
        status === 'accepted' && entries.length > 0 && !hasAccepted ? 'rejected' : status;

      return {
        ...batch,
        status: nextStatus,
        entries,
        previewSnapshot: applyOpsToSnapshot(batch.baseSnapshot, acceptedOps),
      };
    }),
  };
}

type BatchEntryIndex = {
  deletedIds: Set<string>;
  replacedIds: Set<string>;
  insertAnchorIds: Set<string>;
  insertGapKeys: Set<string>;
};

function makeInsertGapKey(entry: ReviewEntry): string {
  return `${entry.anchorBeforeId ?? '\u0001'}\u0000${entry.anchorAfterId ?? '\u0001'}`;
}

function buildBatchEntryIndex(entries: ReviewEntry[], pendingOnly: boolean): BatchEntryIndex {
  const deletedIds = new Set<string>();
  const replacedIds = new Set<string>();
  const insertAnchorIds = new Set<string>();
  const insertGapKeys = new Set<string>();

  for (const entry of entries) {
    if (pendingOnly && entry.status !== 'pending') continue;
    const { op } = entry;
    if (op.op === 'delete') {
      deletedIds.add(op.blockId);
    } else if (op.op === 'replace') {
      replacedIds.add(op.blockId);
    } else {
      if (entry.targetBlockId) insertAnchorIds.add(entry.targetBlockId);
      if (entry.anchorBeforeId) insertAnchorIds.add(entry.anchorBeforeId);
      if (entry.anchorAfterId) insertAnchorIds.add(entry.anchorAfterId);
      insertGapKeys.add(makeInsertGapKey(entry));
    }
  }

  return { deletedIds, replacedIds, insertAnchorIds, insertGapKeys };
}

function setsIntersect(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const item of small) {
    if (large.has(item)) return true;
  }
  return false;
}

function entryConflictsWithIndex(entry: ReviewEntry, index: BatchEntryIndex): boolean {
  const { op } = entry;
  if (op.op === 'delete') {
    return (
      index.deletedIds.has(op.blockId) ||
      index.replacedIds.has(op.blockId) ||
      index.insertAnchorIds.has(op.blockId)
    );
  }
  if (op.op === 'replace') {
    return index.deletedIds.has(op.blockId) || index.replacedIds.has(op.blockId);
  }
  return (
    (entry.targetBlockId !== undefined && index.deletedIds.has(entry.targetBlockId)) ||
    (entry.anchorBeforeId !== undefined && index.deletedIds.has(entry.anchorBeforeId)) ||
    (entry.anchorAfterId !== undefined && index.deletedIds.has(entry.anchorAfterId))
  );
}

function indexedBatchesConflict(left: BatchEntryIndex, right: BatchEntryIndex): boolean {
  return (
    setsIntersect(left.deletedIds, right.deletedIds) ||
    setsIntersect(left.deletedIds, right.replacedIds) ||
    setsIntersect(left.deletedIds, right.insertAnchorIds) ||
    setsIntersect(right.deletedIds, left.replacedIds) ||
    setsIntersect(right.deletedIds, left.insertAnchorIds) ||
    setsIntersect(left.replacedIds, right.replacedIds)
  );
}

function indexedBatchesAreOrderDependent(left: BatchEntryIndex, right: BatchEntryIndex): boolean {
  return setsIntersect(left.insertGapKeys, right.insertGapKeys);
}

function createReviewBatchWithIndex(
  ops: AgentOperation[],
  baseSnapshot: SerializedEditorState,
  baseRevision: number,
  index: SnapshotBlockIndex,
): ReviewBatch {
  const previewSnapshot = applyOpsToSnapshot(baseSnapshot, ops);
  const { children: baseChildren, indexMap } = index;

  const entries: ReviewEntry[] = [];
  for (const op of ops) {
    if ((op.op === 'insert' || op.op === 'replace') && !op.node?.type) {
      continue;
    }

    let targetBlockId: string | undefined;
    let anchorBeforeId: string | undefined;
    let anchorAfterId: string | undefined;
    let fp = '';
    if (op.op === 'replace' || op.op === 'delete') {
      targetBlockId = op.blockId;
      fp = getIndexedFingerprint(index, op.blockId) ?? '';
    } else if (op.op === 'insert') {
      ({ targetBlockId, anchorBeforeId, anchorAfterId } = getInsertAnchors(
        baseChildren,
        indexMap,
        op.position,
      ));
    }

    entries.push({
      id: nanoid(8),
      op,
      targetBlockId,
      anchorBeforeId,
      anchorAfterId,
      originalFingerprint: fp,
      status: 'pending' as const,
    });
  }

  return {
    id: nanoid(8),
    baseRevision,
    baseSnapshot,
    previewSnapshot,
    status: 'pending',
    entries,
    touchedBlockIds: extractTouchedBlockIds(entries),
  };
}

export function createReviewBatch(
  ops: AgentOperation[],
  baseSnapshot: SerializedEditorState,
  baseRevision: number,
): ReviewBatch {
  return createReviewBatchWithIndex(
    ops,
    baseSnapshot,
    baseRevision,
    buildSnapshotBlockIndex(baseSnapshot),
  );
}

function withEntries(batch: ReviewBatch, entries: ReviewEntry[]): ReviewBatch {
  const previewSnapshot = computeActivePreviewSnapshot(batch.baseSnapshot, entries);
  const allResolved = entries.every((e) => e.status === 'accepted' || e.status === 'rejected');
  if (!allResolved) return { ...batch, entries, previewSnapshot };
  const allRejected = entries.every((e) => e.status === 'rejected');
  return {
    ...batch,
    entries,
    previewSnapshot,
    status: allRejected ? 'rejected' : 'accepted',
  };
}

export function appendReviewBatch(state: ReviewState, incoming: ReviewBatch): ReviewState {
  const incomingIndex = buildBatchEntryIndex(incoming.entries, false);
  const batches = state.batches.map((batch) => {
    if (isFinalBatchStatus(batch.status)) return batch;
    let changed = false;
    const entries = batch.entries.map((entry) => {
      if (entry.status === 'pending' && entryConflictsWithIndex(entry, incomingIndex)) {
        changed = true;
        return { ...entry, status: 'rejected' as const };
      }
      return entry;
    });
    return changed ? withEntries(batch, entries) : batch;
  });
  return reconcileReviewBatches({ ...state, batches: [...batches, incoming] });
}

export function acceptBatch(state: ReviewState, batchId: string): ReviewState {
  return updateResolvedBatch(state, batchId, 'accepted');
}

export function rejectBatch(state: ReviewState, batchId: string): ReviewState {
  return updateResolvedBatch(state, batchId, 'rejected');
}

function isFinalBatchStatus(status: ReviewBatch['status']): boolean {
  return status === 'accepted' || status === 'rejected';
}

function getInitialBatchStatus(
  batch: ReviewBatch,
  documentRevision: number,
): ReviewBatch['status'] {
  if (
    batch.baseRevision < documentRevision ||
    batch.entries.some((entry) => entry.status === 'conflicted')
  ) {
    return 'conflicted';
  }
  return 'pending';
}

function updateStatusUnlessConflicted(
  statuses: Map<string, ReviewBatch['status']>,
  batchId: string,
  status: ReviewBatch['status'],
): void {
  if (statuses.get(batchId) === 'conflicted') {
    return;
  }

  statuses.set(batchId, status);
}

function entryConflictsWithBase(
  entry: ReviewEntry,
  baseIndex: SnapshotBlockIndex,
  modifiedBlockIds: Set<string>,
): boolean {
  if (entry.status === 'conflicted') {
    return true;
  }

  const { op } = entry;
  if (op.op === 'insert') {
    return op.position.type !== 'root' && !baseIndex.blockMap.has(op.position.blockId);
  }

  if (!baseIndex.blockMap.has(op.blockId)) {
    return true;
  }

  if (modifiedBlockIds.has(op.blockId)) {
    return true;
  }

  if (entry.originalFingerprint !== '') {
    const currentFp = getIndexedFingerprint(baseIndex, op.blockId);
    if (currentFp !== entry.originalFingerprint) {
      return true;
    }
  }

  return false;
}

function rebaseBatch(
  batch: ReviewBatch,
  baseSnapshot: SerializedEditorState,
  baseRevision: number,
  baseIndex: SnapshotBlockIndex,
  modifiedBlockIds: Set<string>,
): ReviewBatch {
  // Only pending/unresolved entries move to the new base. Entries the user already
  // accepted or rejected must keep their status and id, or a rebase
  // triggered by accepting a sibling batch resurrects them as pending.
  let hasConflict = false;
  const conflictFlags: boolean[] = Array.from({ length: batch.entries.length }, () => false);
  const pendingOps: AgentOperation[] = [];

  for (let i = 0; i < batch.entries.length; i++) {
    const entry = batch.entries[i];
    if (!isUnresolvedEntryStatus(entry.status)) continue;

    if (entryConflictsWithBase(entry, baseIndex, modifiedBlockIds)) {
      hasConflict = true;
      conflictFlags[i] = true;
    } else {
      pendingOps.push(entry.op);
    }
  }

  if (hasConflict) {
    const entries = batch.entries.map((entry, idx) =>
      conflictFlags[idx] && entry.status !== 'conflicted'
        ? { ...entry, status: 'conflicted' as const }
        : entry,
    );
    return {
      ...batch,
      status: 'conflicted',
      entries,
    };
  }

  const rebased = createReviewBatchWithIndex(pendingOps, baseSnapshot, baseRevision, baseIndex);
  let nextPendingIndex = 0;
  const entries = batch.entries.map((entry) => {
    if (!isUnresolvedEntryStatus(entry.status)) return entry;
    const next = rebased.entries[nextPendingIndex++];
    return { ...next, id: entry.id };
  });

  return {
    ...rebased,
    id: batch.id,
    entries,
    touchedBlockIds: extractTouchedBlockIds(entries),
  };
}

export function reconcileReviewBatches(state: ReviewState): ReviewState {
  const nextStatuses = new Map<string, ReviewBatch['status']>();
  const currentRevisionBatches: ReviewBatch[] = [];
  const currentRevisionIndices: BatchEntryIndex[] = [];

  for (const batch of state.batches) {
    if (isFinalBatchStatus(batch.status)) continue;
    const initialStatus = getInitialBatchStatus(batch, state.documentRevision);
    nextStatuses.set(batch.id, initialStatus);
    if (batch.baseRevision === state.documentRevision && initialStatus !== 'conflicted') {
      currentRevisionBatches.push(batch);
      currentRevisionIndices.push(buildBatchEntryIndex(batch.entries, true));
    }
  }

  for (let i = 0; i < currentRevisionBatches.length; i++) {
    const left = currentRevisionBatches[i];
    const leftIndex = currentRevisionIndices[i];
    for (let j = i + 1; j < currentRevisionBatches.length; j++) {
      const right = currentRevisionBatches[j];
      const rightIndex = currentRevisionIndices[j];

      if (indexedBatchesConflict(leftIndex, rightIndex)) {
        nextStatuses.set(left.id, 'conflicted');
        nextStatuses.set(right.id, 'conflicted');
        continue;
      }

      if (indexedBatchesAreOrderDependent(leftIndex, rightIndex)) {
        updateStatusUnlessConflicted(nextStatuses, left.id, 'order_dependent');
        updateStatusUnlessConflicted(nextStatuses, right.id, 'order_dependent');
      }
    }
  }

  return {
    ...state,
    batches: state.batches.map((batch) =>
      isFinalBatchStatus(batch.status)
        ? batch
        : { ...batch, status: nextStatuses.get(batch.id) ?? batch.status },
    ),
  };
}

export function acceptAndRebaseBatch(state: ReviewState, batchId: string): ReviewState {
  const targetBatch = state.batches.find((batch) => batch.id === batchId);
  if (!targetBatch || isFinalBatchStatus(targetBatch.status)) {
    return state;
  }

  const acceptedState = acceptBatch(state, batchId);
  const acceptedBatch = acceptedState.batches.find((batch) => batch.id === batchId);
  if (!acceptedBatch) {
    return state;
  }

  const modifiedBlockIds = new Set<string>();
  for (const entry of acceptedBatch.entries) {
    if (entry.status === 'accepted' && (entry.op.op === 'replace' || entry.op.op === 'delete')) {
      modifiedBlockIds.add(entry.op.blockId);
    }
  }

  const nextRevision = state.documentRevision + 1;
  const newBaseSnapshot = acceptedBatch.previewSnapshot;
  const newBaseIndex = buildSnapshotBlockIndex(newBaseSnapshot);

  const nextState: ReviewState = {
    ...acceptedState,
    documentRevision: nextRevision,
    batches: acceptedState.batches.map((batch) => {
      if (batch.id === batchId || isFinalBatchStatus(batch.status)) {
        return batch;
      }

      return rebaseBatch(batch, newBaseSnapshot, nextRevision, newBaseIndex, modifiedBlockIds);
    }),
  };

  return reconcileReviewBatches(nextState);
}

export function resolveReviewEntry(
  state: ReviewState,
  batchId: string,
  entryId: string,
  resolution: 'accepted' | 'rejected',
): ReviewState {
  return {
    ...state,
    batches: state.batches.map((batch) => {
      if (batch.id !== batchId || isFinalBatchStatus(batch.status)) return batch;

      let changed = false;
      const entries = batch.entries.map((entry) => {
        if (entry.id === entryId && isUnresolvedEntryStatus(entry.status)) {
          changed = true;
          return { ...entry, status: resolution };
        }
        return entry;
      });

      return changed ? withEntries(batch, entries) : batch;
    }),
  };
}

export function detectConflicts(state: ReviewState): ReviewState {
  return reconcileReviewBatches(state);
}
