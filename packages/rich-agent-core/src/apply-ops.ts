import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';

import type { ReviewEntry } from './review-types';
import type { AgentOperation } from './types';

export function getBlockId(node: SerializedLexicalNode): string | undefined {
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

export type SnapshotBlockIndex = {
  children: SerializedLexicalNode[];
  blockMap: Map<string, SerializedLexicalNode>;
  indexMap: Map<string, number>;
  fingerprintCache: Map<string, string>;
};

export function buildSnapshotBlockIndex(snapshot: SerializedEditorState): SnapshotBlockIndex {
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

export function getIndexedFingerprint(
  index: SnapshotBlockIndex,
  blockId: string,
): string | undefined {
  const cached = index.fingerprintCache.get(blockId);
  if (cached !== undefined) return cached;

  const node = index.blockMap.get(blockId);
  if (!node) return undefined;

  const fp = fingerprint(node);
  index.fingerprintCache.set(blockId, fp);
  return fp;
}

export function getInsertAnchors(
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
export function fingerprint(node: SerializedLexicalNode): string {
  return JSON.stringify(node);
}
