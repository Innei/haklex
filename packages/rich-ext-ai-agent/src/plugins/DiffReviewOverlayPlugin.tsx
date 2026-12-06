import type { AgentStore, ReviewBatch, ReviewEntry } from '@haklex/rich-agent-core';
import { blockIdState } from '@haklex/rich-editor';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $parseSerializedNode,
  $setSelection,
  $setState,
  type LexicalNode,
  type SerializedLexicalNode,
} from 'lexical';
import type { ReactElement } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { $createAgentDiffEditNode, AgentDiffEditNode } from '../nodes/AgentDiffEditNode';
import { $isAgentDiffNode } from '../nodes/AgentDiffNode';
import type { AgentDiffNodePayload } from '../nodes/diff-node-state';
import { setAgentDiffReviewController } from './diff-node-controller';
import { DiffReviewBar } from './DiffReviewBar';
import { stripBlockIdFromSerializedNode } from './sanitize-operation-node';
import { useReviewNavigation } from './use-review-navigation';

function getBlockId(node: SerializedLexicalNode | undefined | null): string | undefined {
  return (node as any)?.$?.blockId as string | undefined;
}

function getSnapshotChildren(batch: ReviewBatch): SerializedLexicalNode[] {
  return ((batch.baseSnapshot.root as any).children ?? []) as SerializedLexicalNode[];
}

function getOriginalNode(batch: ReviewBatch, blockId: string | undefined) {
  if (!blockId) return null;
  return getSnapshotChildren(batch).find((child) => getBlockId(child) === blockId) ?? null;
}

function getNodeBlockId(node: LexicalNode): string | undefined {
  return getBlockId(node.exportJSON() as SerializedLexicalNode);
}

function $findBlockByBlockId(blockId: string): LexicalNode | null {
  const root = $getRoot();
  return root.getChildren().find((child) => getNodeBlockId(child) === blockId) ?? null;
}

// An insert whose blockId the same batch deletes is a move; keeping the id
// lets the moved block stay addressable after accept. Any other inserted id
// is untrusted and stripped so BlockIdPlugin mints a unique one.
function isMovedBlock(batch: ReviewBatch, node: SerializedLexicalNode): boolean {
  const blockId = getBlockId(node);
  if (!blockId) return false;
  return batch.entries.some((entry) => entry.op.op === 'delete' && entry.op.blockId === blockId);
}

function getPayload(batch: ReviewBatch, entry: ReviewEntry): AgentDiffNodePayload {
  if (entry.op.op === 'insert') {
    const node = entry.op.node as SerializedLexicalNode;
    return {
      batchId: batch.id,
      diffEntryId: entry.id,
      opType: 'insert',
      originalNode: null,
      proposedNode: isMovedBlock(batch, node) ? node : stripBlockIdFromSerializedNode(node),
    };
  }

  if (entry.op.op === 'replace') {
    return {
      batchId: batch.id,
      diffEntryId: entry.id,
      opType: 'replace',
      originalNode: getOriginalNode(batch, entry.op.blockId),
      proposedNode: entry.op.node,
    };
  }

  return {
    batchId: batch.id,
    diffEntryId: entry.id,
    opType: 'delete',
    originalNode: getOriginalNode(batch, entry.op.blockId),
    proposedNode: null,
  };
}

function $parseMaterializedNode(
  payload: AgentDiffNodePayload,
  side: 'accepted' | 'rejected',
): LexicalNode | null {
  if (side === 'accepted') {
    if (payload.opType === 'delete') return null;
    if (!payload.proposedNode) return null;

    return $parseSerializedNode(payload.proposedNode);
  }

  if (payload.opType === 'insert') return null;
  return payload.originalNode ? $parseSerializedNode(payload.originalNode) : null;
}

// Replacing a block that holds the caret leaves a RangeSelection pointing at
// detached text nodes; Lexical then throws in dev and discards the whole
// update, so no diff node ever renders.
function $clearDetachedSelection() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;
  const anchor = $getNodeByKey(selection.anchor.key);
  const focus = $getNodeByKey(selection.focus.key);
  if (anchor?.isAttached() && focus?.isAttached()) return;
  $setSelection(null);
}

function $resolveDiffNode(node: LexicalNode, side: 'accepted' | 'rejected') {
  if (!$isAgentDiffNode(node)) return;

  const materialized = $parseMaterializedNode(node.getPayload(), side);
  if (materialized) {
    node.replace(materialized);
    return;
  }

  node.remove();
}

function isVisibleBatch(batch: ReviewBatch): boolean {
  return batch.status === 'pending' || batch.status === 'order_dependent';
}

function getPendingReviewSummary(store: AgentStore) {
  const reviewState = store.getState().reviewState;
  const batches = reviewState?.batches.filter(isVisibleBatch) ?? [];

  return {
    batchIds: batches.map((batch) => batch.id),
    hunkKeys: [] as string[],
    pendingCount: batches.reduce(
      (total, batch) => total + batch.entries.filter((entry) => entry.status === 'pending').length,
      0,
    ),
  };
}

function getDocumentDiffSummary() {
  const batchIds = new Set<string>();
  const hunkKeys: string[] = [];

  for (const child of $getRoot().getChildren()) {
    if (!$isAgentDiffNode(child)) continue;
    batchIds.add(child.getBatchId());
    hunkKeys.push(child.getKey());
  }

  return {
    batchIds: [...batchIds],
    hunkKeys,
    pendingCount: hunkKeys.length,
  };
}

function getBatchResolution(batch: ReviewBatch): 'accepted' | 'rejected' | null {
  if (batch.status === 'accepted') return 'accepted';
  if (batch.status === 'rejected') return 'rejected';
  return null;
}

function getEntryResolution(entry: ReviewEntry): 'accepted' | 'rejected' | null {
  if (entry.status === 'accepted') return 'accepted';
  if (entry.status === 'rejected') return 'rejected';
  return null;
}

function insertAfterAnchor(
  insertedByAnchor: Map<string, LexicalNode>,
  anchorKey: string,
  anchor: LexicalNode,
  node: LexicalNode,
) {
  const previous = insertedByAnchor.get(anchorKey);
  if (previous?.isAttached()) {
    previous.insertAfter(node);
  } else {
    anchor.insertAfter(node);
  }
  insertedByAnchor.set(anchorKey, node);
}

export function DiffReviewOverlayPlugin({ store }: { store: AgentStore }): ReactElement | null {
  const [editor] = useLexicalComposerContext();
  const [pendingSummary, setPendingSummary] = useState(() => getPendingReviewSummary(store));

  const refreshPendingSummary = useCallback(() => {
    editor.getEditorState().read(() => {
      const documentSummary = getDocumentDiffSummary();
      setPendingSummary(
        documentSummary.pendingCount > 0 ? documentSummary : getPendingReviewSummary(store),
      );
    });
  }, [editor, store]);

  const reconcileDiffNodes = useCallback(() => {
    const reviewState = store.getState().reviewState;
    if (!reviewState || !editor.hasNodes([AgentDiffEditNode])) return;

    editor.update(() => {
      const root = $getRoot();
      const batchesById = new Map(reviewState.batches.map((batch) => [batch.id, batch]));
      const entriesById = new Map<string, { batch: ReviewBatch; entry: ReviewEntry }>();
      const activeNodeIds = new Set<string>();

      for (const batch of reviewState.batches) {
        for (const entry of batch.entries) {
          entriesById.set(`${batch.id}:${entry.id}`, { batch, entry });
        }
      }

      for (const child of root.getChildren()) {
        if (!$isAgentDiffNode(child)) continue;

        const nodeBatchId = child.getBatchId();
        const nodeEntryId = child.getDiffEntryId();
        const batch = batchesById.get(nodeBatchId);
        const matched = entriesById.get(`${nodeBatchId}:${nodeEntryId}`);

        if (!batch || !matched) {
          $resolveDiffNode(child, 'rejected');
          continue;
        }

        const resolution = getEntryResolution(matched.entry) ?? getBatchResolution(batch);
        if (resolution) {
          $resolveDiffNode(child, resolution);
          continue;
        }

        activeNodeIds.add(`${nodeBatchId}:${nodeEntryId}`);
      }

      // blockId → live LexicalNode. Initialized AFTER resolving stale diff
      // nodes so we don't index orphans. Updated as we mutate so a diff node
      // that replaced an original block stays addressable by the old blockId,
      // letting chained inserts (e.g. replace `X` then N×insert after `X`)
      // still anchor instead of silently dropping.
      const blockIndex = new Map<string, LexicalNode>();
      for (const child of root.getChildren()) {
        const id = getNodeBlockId(child);
        if (id) blockIndex.set(id, child);
      }

      const resolveAnchor = (blockId: string): LexicalNode | null => {
        const cached = blockIndex.get(blockId);
        if (cached?.isAttached()) return cached;
        const found = $findBlockByBlockId(blockId);
        if (found) blockIndex.set(blockId, found);
        return found;
      };

      const insertedByAnchor = new Map<string, LexicalNode>();

      for (const batch of reviewState.batches) {
        if (!isVisibleBatch(batch)) continue;

        for (const entry of batch.entries) {
          if (entry.status !== 'pending') continue;
          const entryKey = `${batch.id}:${entry.id}`;
          if (activeNodeIds.has(entryKey)) continue;

          const diffNode = $createAgentDiffEditNode(getPayload(batch, entry));

          if (entry.op.op === 'replace' || entry.op.op === 'delete') {
            const target = resolveAnchor(entry.op.blockId);
            if (!target) {
              console.warn(
                '[DiffReviewOverlay] dropped diff entry: target block not found',
                entry.op,
              );
              continue;
            }
            // Carry the target's blockId on the diff node itself. While the
            // diff node occupies the block's position the id must stay
            // resolvable in the live document, or later ops anchored to it
            // (chained tool calls, follow-up turns) silently fail; without
            // this, BlockIdPlugin also assigns the node a fresh random id.
            $setState(diffNode, blockIdState, entry.op.blockId);
            target.replace(diffNode);
            blockIndex.set(entry.op.blockId, diffNode);
            continue;
          }

          if (entry.op.position.type === 'root') {
            const { index } = entry.op.position;
            if (index === undefined) {
              root.append(diffNode);
            } else {
              const rootKey = `root:${index}`;
              const previous = insertedByAnchor.get(rootKey);
              if (previous?.isAttached()) {
                previous.insertAfter(diffNode);
              } else {
                const liveChildren = root
                  .getChildren()
                  .filter((child) => !($isAgentDiffNode(child) && child.getOpType() === 'delete'));
                const clamped = Math.min(Math.max(index, 0), liveChildren.length);
                if (clamped >= liveChildren.length) {
                  root.append(diffNode);
                } else {
                  liveChildren[clamped].insertBefore(diffNode);
                }
              }
              insertedByAnchor.set(rootKey, diffNode);
            }
            continue;
          }

          if (entry.op.position.type === 'before') {
            if (entry.anchorAfterId) {
              const anchor = resolveAnchor(entry.anchorAfterId);
              if (anchor) {
                anchor.insertBefore(diffNode);
                continue;
              }
            }

            if (entry.anchorBeforeId) {
              const anchor = resolveAnchor(entry.anchorBeforeId);
              if (anchor) {
                insertAfterAnchor(
                  insertedByAnchor,
                  `after:${entry.anchorBeforeId}`,
                  anchor,
                  diffNode,
                );
                continue;
              }
            }
          } else {
            if (entry.anchorBeforeId) {
              const anchor = resolveAnchor(entry.anchorBeforeId);
              if (anchor) {
                insertAfterAnchor(
                  insertedByAnchor,
                  `after:${entry.anchorBeforeId}`,
                  anchor,
                  diffNode,
                );
                continue;
              }
            }

            if (entry.anchorAfterId) {
              const anchor = resolveAnchor(entry.anchorAfterId);
              if (anchor) {
                anchor.insertBefore(diffNode);
                continue;
              }
            }
          }

          console.warn(
            '[DiffReviewOverlay] dropped diff entry: no resolvable insert anchor',
            entry.op,
          );
        }
      }

      $clearDetachedSelection();
    });
  }, [editor, store]);

  useEffect(() => {
    reconcileDiffNodes();
    refreshPendingSummary();

    return store.subscribe(() => {
      reconcileDiffNodes();
      refreshPendingSummary();
    });
  }, [reconcileDiffNodes, refreshPendingSummary, store]);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const documentSummary = getDocumentDiffSummary();
        setPendingSummary(
          documentSummary.pendingCount > 0 ? documentSummary : getPendingReviewSummary(store),
        );
      });
    });
  }, [editor, store]);

  const resolveAllDiffNodes = useCallback(
    (side: 'accepted' | 'rejected') => {
      const batchIds = new Set<string>();

      editor.update(() => {
        for (const child of $getRoot().getChildren()) {
          if (!$isAgentDiffNode(child)) continue;
          batchIds.add(child.getBatchId());
          $resolveDiffNode(child, side);
        }
      });

      const targetBatchIds = batchIds.size > 0 ? [...batchIds] : pendingSummary.batchIds;
      for (const batchId of targetBatchIds) {
        if (side === 'accepted') {
          store.getState().acceptReviewBatch(batchId);
        } else {
          store.getState().rejectReviewBatch(batchId);
        }
      }
    },
    [editor, pendingSummary.batchIds, store],
  );

  const resolveBatchDiffNodes = useCallback(
    (batchId: string, side: 'accepted' | 'rejected') => {
      editor.update(() => {
        for (const child of $getRoot().getChildren()) {
          if (!$isAgentDiffNode(child)) continue;
          if (child.getBatchId() !== batchId) continue;
          $resolveDiffNode(child, side);
        }
      });

      if (side === 'accepted') {
        store.getState().acceptReviewBatch(batchId);
      } else {
        store.getState().rejectReviewBatch(batchId);
      }
    },
    [editor, store],
  );

  const actions = useMemo(
    () => ({
      acceptBatch: (batchId: string) => {
        resolveBatchDiffNodes(batchId, 'accepted');
      },
      acceptNode: (nodeKey: string, batchId: string, entryId: string) => {
        editor.update(() => {
          const node = $getNodeByKey(nodeKey);
          if (node) $resolveDiffNode(node, 'accepted');
        });
        store.getState().acceptReviewEntry(batchId, entryId);
      },
      rejectBatch: (batchId: string) => {
        resolveBatchDiffNodes(batchId, 'rejected');
      },
      rejectNode: (nodeKey: string, batchId: string, entryId: string) => {
        editor.update(() => {
          const node = $getNodeByKey(nodeKey);
          if (node) $resolveDiffNode(node, 'rejected');
        });
        store.getState().rejectReviewEntry(batchId, entryId);
      },
    }),
    [editor, resolveBatchDiffNodes, store],
  );

  useEffect(() => {
    setAgentDiffReviewController(editor, actions);
    return () => setAgentDiffReviewController(editor, null);
  }, [actions, editor]);

  const navigation = useReviewNavigation(editor, pendingSummary.hunkKeys, actions);

  if (pendingSummary.pendingCount === 0) return null;

  return (
    <DiffReviewBar
      canNavigate={navigation.total > 0}
      pendingCount={pendingSummary.pendingCount}
      position={navigation.position}
      ref={navigation.barRef}
      total={navigation.total}
      onAccept={navigation.accept}
      onAcceptAll={() => resolveAllDiffNodes('accepted')}
      onNext={navigation.next}
      onPrevious={navigation.previous}
      onReject={navigation.reject}
      onRejectAll={() => resolveAllDiffNodes('rejected')}
    />
  );
}
