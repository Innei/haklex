import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';

export type DiffOpType = 'equal' | 'insert' | 'delete';

export interface DiffHunk {
  nodes: SerializedLexicalNode[];
  type: DiffOpType;
}

type NodeRecord = Record<string, unknown>;

type SerializedTextNodeLike = SerializedLexicalNode & {
  type: 'text';
  text: string;
  style?: string;
};

export type MarkKind = 'insert' | 'delete';

type TextDiffKind = 'equal' | 'insert' | 'delete';

interface TextDiffOp {
  kind: TextDiffKind;
  text: string;
}

interface InlineChildrenDiffResult {
  changed: boolean;
  newChildren: SerializedLexicalNode[];
  oldChildren: SerializedLexicalNode[];
}

interface MergedDiffAttempt {
  marked: boolean;
  node: SerializedLexicalNode;
}

const CHAR_DIFF_MAX_MATRIX_CELLS = 50_000;

const DELETE_MARK_STYLE =
  'background-color: color-mix(in srgb, var(--rc-alert-caution) 22%, transparent); text-decoration: line-through;';
const INSERT_MARK_STYLE =
  'background-color: color-mix(in srgb, var(--rc-alert-tip) 22%, transparent);';

function isJsonOmitted(value: unknown): boolean {
  return value === undefined || typeof value === 'function' || typeof value === 'symbol';
}

function normalizeJsonPrimitive(value: unknown): unknown {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (isJsonOmitted(value)) {
    return null;
  }
  return value;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;

  const na = normalizeJsonPrimitive(a);
  const nb = normalizeJsonPrimitive(b);
  if (na === nb) return true;

  if (na === null || nb === null || typeof na !== 'object' || typeof nb !== 'object') {
    return false;
  }

  const aIsArr = Array.isArray(na);
  const bIsArr = Array.isArray(nb);
  if (aIsArr || bIsArr) {
    if (!aIsArr || !bIsArr || na.length !== nb.length) return false;
    for (let i = 0; i < na.length; i++) {
      if (!valuesEqual(na[i], nb[i])) return false;
    }
    return true;
  }

  const recA = na as NodeRecord;
  const recB = nb as NodeRecord;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);

  let countA = 0;
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i];
    const valA = recA[key];
    if (isJsonOmitted(valA)) continue;
    countA++;
    if (!Object.hasOwn(recB, key)) return false;
    const valB = recB[key];
    if (isJsonOmitted(valB) || !valuesEqual(valA, valB)) return false;
  }

  let countB = 0;
  for (let i = 0; i < keysB.length; i++) {
    if (!isJsonOmitted(recB[keysB[i]])) countB++;
  }

  return countA === countB;
}

function propsEqualExcluding(
  a: SerializedLexicalNode,
  b: SerializedLexicalNode,
  excludedKey: string,
): boolean {
  if (a === b) return true;
  const recA = a as NodeRecord;
  const recB = b as NodeRecord;
  const keysA = Object.keys(recA);
  const keysB = Object.keys(recB);

  let countA = 0;
  for (let i = 0; i < keysA.length; i++) {
    const key = keysA[i];
    if (key === excludedKey) continue;
    const valA = recA[key];
    if (isJsonOmitted(valA)) continue;
    countA++;
    if (!Object.hasOwn(recB, key)) return false;
    const valB = recB[key];
    if (isJsonOmitted(valB) || !valuesEqual(valA, valB)) return false;
  }

  let countB = 0;
  for (let i = 0; i < keysB.length; i++) {
    const key = keysB[i];
    if (key === excludedKey) continue;
    if (!isJsonOmitted(recB[key])) countB++;
  }

  return countA === countB;
}

function nonChildPropsEqual(a: SerializedLexicalNode, b: SerializedLexicalNode): boolean {
  return propsEqualExcluding(a, b, 'children');
}

function textPropsEqual(a: SerializedTextNodeLike, b: SerializedTextNodeLike): boolean {
  return propsEqualExcluding(a, b, 'text');
}

function canonicalSerialize(value: unknown): string {
  if (value === null || isJsonOmitted(value)) return 'null';
  const t = typeof value;
  if (t === 'string') return JSON.stringify(value);
  if (t === 'number') {
    return Number.isFinite(value as number) ? String(value === 0 ? 0 : value) : 'null';
  }
  if (t === 'boolean') return value ? 'true' : 'false';
  if (Array.isArray(value)) {
    let out = '[';
    for (let i = 0; i < value.length; i++) {
      if (i > 0) out += ',';
      out += canonicalSerialize(value[i]);
    }
    return `${out}]`;
  }
  const rec = value as NodeRecord;
  const keys = Object.keys(rec);
  if (keys.length > 1) keys.sort();
  let out = '{';
  let first = true;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const v = rec[key];
    if (isJsonOmitted(v)) continue;
    if (!first) out += ',';
    first = false;
    out += `${JSON.stringify(key)}:${canonicalSerialize(v)}`;
  }
  return `${out}}`;
}

export function canonicalNodeKey(node: SerializedLexicalNode): string {
  return canonicalSerialize(node);
}

function getNodeTypeKey(node: SerializedLexicalNode): string {
  const n = node as NodeRecord;
  if (n.type === 'heading') return `heading:${n.tag}`;
  if (n.type === 'list') return `list:${n.listType}`;
  return (n.type as string) || 'unknown';
}

function nodesEqual(a: SerializedLexicalNode, b: SerializedLexicalNode): boolean {
  return valuesEqual(a, b);
}

function isTextNode(node: SerializedLexicalNode): node is SerializedTextNodeLike {
  const n = node as NodeRecord;
  return n.type === 'text' && typeof n.text === 'string';
}

function getChildren(node: SerializedLexicalNode): SerializedLexicalNode[] | null {
  const n = node as NodeRecord;
  return Array.isArray(n.children) ? (n.children as SerializedLexicalNode[]) : null;
}

function appendStyle(baseStyle: unknown, extraStyle: string): string {
  const normalizedBase = typeof baseStyle === 'string' ? baseStyle.trim() : '';
  if (!normalizedBase) return extraStyle;
  return `${normalizedBase}${normalizedBase.endsWith(';') ? '' : ';'} ${extraStyle}`;
}

function cloneTextNode(
  node: SerializedTextNodeLike,
  text: string,
  markKind?: MarkKind,
): SerializedLexicalNode {
  let { style } = node;
  if (markKind === 'delete') {
    style = appendStyle(style, DELETE_MARK_STYLE);
  } else if (markKind === 'insert') {
    style = appendStyle(style, INSERT_MARK_STYLE);
  }

  const cloned: SerializedTextNodeLike = {
    ...node,
    text,
    style,
  };
  return cloned as SerializedLexicalNode;
}

function cloneNodeWithChildren(
  node: SerializedLexicalNode,
  children: SerializedLexicalNode[],
): SerializedLexicalNode {
  return {
    ...(node as NodeRecord),
    children,
  } as unknown as SerializedLexicalNode;
}

export function decorateSubtree(
  node: SerializedLexicalNode,
  kind: MarkKind,
): SerializedLexicalNode {
  if (isTextNode(node)) {
    return cloneTextNode(node, node.text, kind);
  }

  const children = getChildren(node);
  if (!children) return node;

  return cloneNodeWithChildren(
    node,
    children.map((child) => decorateSubtree(child, kind)),
  );
}

function decorateSubtreeChecked(
  node: SerializedLexicalNode,
  kind: MarkKind,
): MergedDiffAttempt | null {
  if (isTextNode(node)) {
    return {
      node: cloneTextNode(node, node.text, kind),
      marked: node.text.length > 0,
    };
  }

  const children = getChildren(node);
  if (!children || children.length === 0) return null;

  let marked = false;
  const decoratedChildren: SerializedLexicalNode[] = [];
  for (let i = 0; i < children.length; i++) {
    const childResult = decorateSubtreeChecked(children[i], kind);
    if (!childResult) return null;
    if (childResult.marked) marked = true;
    decoratedChildren.push(childResult.node);
  }

  return {
    node: cloneNodeWithChildren(node, decoratedChildren),
    marked,
  };
}

function mergeTextOps(ops: TextDiffOp[]): TextDiffOp[] {
  const merged: TextDiffOp[] = [];
  for (const op of ops) {
    if (!op.text) continue;
    const last = merged.at(-1);
    if (last && last.kind === op.kind) {
      last.text += op.text;
    } else {
      merged.push({ ...op });
    }
  }
  return merged;
}

function diffMiddleChars(oldChars: string[], newChars: string[]): TextDiffOp[] {
  const m = oldChars.length;
  const n = newChars.length;

  if (m === 0 && n === 0) return [];
  if (m === 0) return [{ kind: 'insert', text: newChars.join('') }];
  if (n === 0) return [{ kind: 'delete', text: oldChars.join('') }];

  if (m * n > CHAR_DIFF_MAX_MATRIX_CELLS) {
    return [
      { kind: 'delete', text: oldChars.join('') },
      { kind: 'insert', text: newChars.join('') },
    ];
  }

  const cols = n + 1;
  const dp = new Int32Array((m + 1) * cols);

  for (let i = 1; i <= m; i++) {
    const oldChar = oldChars[i - 1];
    const rowOffset = i * cols;
    const prevRowOffset = rowOffset - cols;
    for (let j = 1; j <= n; j++) {
      if (oldChar === newChars[j - 1]) {
        dp[rowOffset + j] = dp[prevRowOffset + j - 1] + 1;
      } else {
        const up = dp[prevRowOffset + j];
        const left = dp[rowOffset + j - 1];
        dp[rowOffset + j] = up >= left ? up : left;
      }
    }
  }

  const reversedOps: Array<{ kind: TextDiffKind; chars: string[] }> = [];
  let i = m;
  let j = n;

  const pushChar = (kind: TextDiffKind, ch: string) => {
    const last = reversedOps.at(-1);
    if (last && last.kind === kind) {
      last.chars.push(ch);
    } else {
      reversedOps.push({ kind, chars: [ch] });
    }
  };

  while (i > 0 && j > 0) {
    if (oldChars[i - 1] === newChars[j - 1]) {
      pushChar('equal', oldChars[i - 1]);
      i--;
      j--;
      continue;
    }

    if (dp[(i - 1) * cols + j] >= dp[i * cols + j - 1]) {
      pushChar('delete', oldChars[i - 1]);
      i--;
    } else {
      pushChar('insert', newChars[j - 1]);
      j--;
    }
  }

  while (i > 0) {
    pushChar('delete', oldChars[--i]);
  }

  while (j > 0) {
    pushChar('insert', newChars[--j]);
  }

  const forwardOps: TextDiffOp[] = [];
  for (let k = reversedOps.length - 1; k >= 0; k--) {
    const op = reversedOps[k];
    op.chars.reverse();
    forwardOps.push({ kind: op.kind, text: op.chars.join('') });
  }

  return mergeTextOps(forwardOps);
}

function isHighSurrogate(code: number): boolean {
  return code >= 55_296 && code <= 56_319;
}

function isLowSurrogate(code: number): boolean {
  return code >= 56_320 && code <= 57_343;
}

function diffTextByChar(oldText: string, newText: string): TextDiffOp[] {
  if (oldText === newText) {
    return oldText ? [{ kind: 'equal', text: oldText }] : [];
  }

  const oldLen = oldText.length;
  const newLen = newText.length;
  const minLen = Math.min(oldLen, newLen);

  let prefix = 0;
  while (prefix < minLen && oldText.charCodeAt(prefix) === newText.charCodeAt(prefix)) {
    prefix++;
  }
  if (prefix > 0 && isHighSurrogate(oldText.charCodeAt(prefix - 1))) {
    prefix--;
  }

  let oldEnd = oldLen;
  let newEnd = newLen;
  while (
    oldEnd > prefix &&
    newEnd > prefix &&
    oldText.charCodeAt(oldEnd - 1) === newText.charCodeAt(newEnd - 1)
  ) {
    oldEnd--;
    newEnd--;
  }
  if (oldEnd < oldLen && newEnd < newLen && isLowSurrogate(oldText.charCodeAt(oldEnd))) {
    oldEnd++;
    newEnd++;
  }

  const ops: TextDiffOp[] = [];
  if (prefix > 0) {
    ops.push({
      kind: 'equal',
      text: oldText.slice(0, prefix),
    });
  }

  const oldMidStr = oldText.slice(prefix, oldEnd);
  const newMidStr = newText.slice(prefix, newEnd);
  if (oldMidStr.length > 0 || newMidStr.length > 0) {
    ops.push(...diffMiddleChars(Array.from(oldMidStr), Array.from(newMidStr)));
  }

  if (oldEnd < oldLen) {
    ops.push({
      kind: 'equal',
      text: oldText.slice(oldEnd),
    });
  }

  return mergeTextOps(ops);
}

function splitTextNodeByCharDiff(
  oldNode: SerializedTextNodeLike,
  newNode: SerializedTextNodeLike,
): {
  oldNodes: SerializedLexicalNode[];
  newNodes: SerializedLexicalNode[];
  changed: boolean;
} {
  const ops = diffTextByChar(oldNode.text, newNode.text);
  const oldNodes: SerializedLexicalNode[] = [];
  const newNodes: SerializedLexicalNode[] = [];
  let changed = false;

  for (const op of ops) {
    if (!op.text) continue;

    if (op.kind === 'equal') {
      oldNodes.push(cloneTextNode(oldNode, op.text));
      newNodes.push(cloneTextNode(newNode, op.text));
      continue;
    }

    changed = true;
    if (op.kind === 'delete') {
      oldNodes.push(cloneTextNode(oldNode, op.text, 'delete'));
      continue;
    }

    newNodes.push(cloneTextNode(newNode, op.text, 'insert'));
  }

  return {
    oldNodes: oldNodes.length > 0 ? oldNodes : [oldNode],
    newNodes: newNodes.length > 0 ? newNodes : [newNode],
    changed,
  };
}

type AlignOp =
  | { kind: 'equal'; node: SerializedLexicalNode }
  | {
      kind: 'modify';
      oldNode: SerializedLexicalNode;
      newNode: SerializedLexicalNode;
    }
  | { kind: 'delete'; node: SerializedLexicalNode }
  | { kind: 'insert'; node: SerializedLexicalNode };

function internKey(map: Map<string, number>, key: string): number {
  const existing = map.get(key);
  if (existing !== undefined) return existing;
  const id = map.size;
  map.set(key, id);
  return id;
}

/**
 * LCS-based structural alignment.
 *
 * Scoring:
 *   exact match   → +2 (always align)
 *   type match    → +1 (prefer align over skip)
 *   type mismatch → not considered (never align different types)
 */
function alignNodes(
  oldNodes: SerializedLexicalNode[],
  newNodes: SerializedLexicalNode[],
): AlignOp[] {
  const m = oldNodes.length;
  const n = newNodes.length;
  const minLen = Math.min(m, n);

  let prefix = 0;
  while (prefix < minLen && nodesEqual(oldNodes[prefix], newNodes[prefix])) {
    prefix++;
  }

  let oldEnd = m - 1;
  let newEnd = n - 1;
  while (oldEnd >= prefix && newEnd >= prefix && nodesEqual(oldNodes[oldEnd], newNodes[newEnd])) {
    oldEnd--;
    newEnd--;
  }

  const midM = oldEnd - prefix + 1;
  const midN = newEnd - prefix + 1;
  const suffixLen = m - 1 - oldEnd;

  const ops: AlignOp[] = [];
  for (let i = 0; i < prefix; i++) {
    ops.push({ kind: 'equal', node: oldNodes[i] });
  }

  if (midM === 0) {
    for (let j = prefix; j <= newEnd; j++) {
      ops.push({ kind: 'insert', node: newNodes[j] });
    }
  } else if (midN === 0) {
    for (let i = prefix; i <= oldEnd; i++) {
      ops.push({ kind: 'delete', node: oldNodes[i] });
    }
  } else if (midM === 1 && midN === 1) {
    const oldSingle = oldNodes[prefix];
    const newSingle = newNodes[prefix];
    if (getNodeTypeKey(oldSingle) === getNodeTypeKey(newSingle)) {
      ops.push({ kind: 'modify', oldNode: oldSingle, newNode: newSingle });
    } else {
      ops.push({ kind: 'delete', node: oldSingle }, { kind: 'insert', node: newSingle });
    }
  } else {
    const typeIds = new Map<string, number>();
    const canonIds = new Map<string, number>();
    const oldTypeIds = new Int32Array(midM);
    const oldCanonIds = new Int32Array(midM);
    const newTypeIds = new Int32Array(midN);
    const newCanonIds = new Int32Array(midN);

    for (let i = 0; i < midM; i++) {
      const node = oldNodes[prefix + i];
      oldTypeIds[i] = internKey(typeIds, getNodeTypeKey(node));
      oldCanonIds[i] = internKey(canonIds, canonicalNodeKey(node));
    }
    for (let j = 0; j < midN; j++) {
      const node = newNodes[prefix + j];
      newTypeIds[j] = internKey(typeIds, getNodeTypeKey(node));
      newCanonIds[j] = internKey(canonIds, canonicalNodeKey(node));
    }

    const cols = midN + 1;
    const dp = new Int32Array((midM + 1) * cols);

    for (let i = 1; i <= midM; i++) {
      const oldType = oldTypeIds[i - 1];
      const oldCanon = oldCanonIds[i - 1];
      const rowOffset = i * cols;
      const prevRowOffset = rowOffset - cols;

      for (let j = 1; j <= midN; j++) {
        const up = dp[prevRowOffset + j];
        const left = dp[rowOffset + j - 1];
        let best = up >= left ? up : left;

        if (oldType === newTypeIds[j - 1]) {
          const diag = dp[prevRowOffset + j - 1] + (oldCanon === newCanonIds[j - 1] ? 2 : 1);
          if (diag > best) best = diag;
        }

        dp[rowOffset + j] = best;
      }
    }

    const midOps: AlignOp[] = [];
    let i = midM;
    let j = midN;

    while (i > 0 && j > 0) {
      if (oldTypeIds[i - 1] === newTypeIds[j - 1]) {
        const exact = oldCanonIds[i - 1] === newCanonIds[j - 1];
        const score = exact ? 2 : 1;

        if (dp[i * cols + j] === dp[(i - 1) * cols + j - 1] + score) {
          midOps.push(
            exact
              ? { kind: 'equal', node: oldNodes[prefix + i - 1] }
              : {
                  kind: 'modify',
                  oldNode: oldNodes[prefix + i - 1],
                  newNode: newNodes[prefix + j - 1],
                },
          );
          i--;
          j--;
          continue;
        }
      }

      if (dp[(i - 1) * cols + j] >= dp[i * cols + j - 1]) {
        midOps.push({ kind: 'delete', node: oldNodes[prefix + i - 1] });
        i--;
      } else {
        midOps.push({ kind: 'insert', node: newNodes[prefix + j - 1] });
        j--;
      }
    }

    while (i > 0) {
      midOps.push({ kind: 'delete', node: oldNodes[prefix + --i] });
    }
    while (j > 0) {
      midOps.push({ kind: 'insert', node: newNodes[prefix + --j] });
    }

    for (let k = midOps.length - 1; k >= 0; k--) {
      ops.push(midOps[k]);
    }
  }

  for (let i = 0; i < suffixLen; i++) {
    ops.push({ kind: 'equal', node: oldNodes[oldEnd + 1 + i] });
  }

  return ops;
}

function diffChildrenInline(
  oldChildren: SerializedLexicalNode[],
  newChildren: SerializedLexicalNode[],
): InlineChildrenDiffResult {
  const ops = alignNodes(oldChildren, newChildren);

  const nextOldChildren: SerializedLexicalNode[] = [];
  const nextNewChildren: SerializedLexicalNode[] = [];
  let changed = false;

  for (const op of ops) {
    switch (op.kind) {
      case 'equal': {
        nextOldChildren.push(op.node);
        nextNewChildren.push(op.node);
        break;
      }
      case 'delete': {
        changed = true;
        nextOldChildren.push(decorateSubtree(op.node, 'delete'));
        break;
      }
      case 'insert': {
        changed = true;
        nextNewChildren.push(decorateSubtree(op.node, 'insert'));
        break;
      }
      case 'modify': {
        changed = true;

        if (isTextNode(op.oldNode) && isTextNode(op.newNode)) {
          if (!textPropsEqual(op.oldNode, op.newNode)) {
            nextOldChildren.push(decorateSubtree(op.oldNode, 'delete'));
            nextNewChildren.push(decorateSubtree(op.newNode, 'insert'));
          } else {
            const textDiff = splitTextNodeByCharDiff(op.oldNode, op.newNode);
            nextOldChildren.push(...textDiff.oldNodes);
            nextNewChildren.push(...textDiff.newNodes);
          }
          break;
        }

        const nested = diffNodeInline(op.oldNode, op.newNode);
        if (nested) {
          nextOldChildren.push(nested.oldNode);
          nextNewChildren.push(nested.newNode);
        } else {
          nextOldChildren.push(decorateSubtree(op.oldNode, 'delete'));
          nextNewChildren.push(decorateSubtree(op.newNode, 'insert'));
        }
        break;
      }
    }
  }

  return {
    oldChildren: nextOldChildren,
    newChildren: nextNewChildren,
    changed,
  };
}

function diffNodeInline(
  oldNode: SerializedLexicalNode,
  newNode: SerializedLexicalNode,
): {
  oldNode: SerializedLexicalNode;
  newNode: SerializedLexicalNode;
  changed: boolean;
} | null {
  if (getNodeTypeKey(oldNode) !== getNodeTypeKey(newNode)) return null;
  if (nodesEqual(oldNode, newNode)) {
    return { oldNode, newNode, changed: false };
  }
  if (!nonChildPropsEqual(oldNode, newNode)) return null;

  const oldChildren = getChildren(oldNode);
  const newChildren = getChildren(newNode);
  if (!oldChildren || !newChildren) return null;

  const childDiff = diffChildrenInline(oldChildren, newChildren);
  if (!childDiff.changed) {
    return null;
  }

  return {
    oldNode: cloneNodeWithChildren(oldNode, childDiff.oldChildren),
    newNode: cloneNodeWithChildren(newNode, childDiff.newChildren),
    changed: true,
  };
}

export function diffModifiedNode(
  oldNode: SerializedLexicalNode,
  newNode: SerializedLexicalNode,
): {
  oldNode: SerializedLexicalNode;
  newNode: SerializedLexicalNode;
} {
  const nested = diffNodeInline(oldNode, newNode);
  if (nested) {
    return { oldNode: nested.oldNode, newNode: nested.newNode };
  }

  return {
    oldNode: decorateSubtree(oldNode, 'delete'),
    newNode: decorateSubtree(newNode, 'insert'),
  };
}

function mergeTextDiffNodes(
  oldNode: SerializedTextNodeLike,
  newNode: SerializedTextNodeLike,
): { nodes: SerializedLexicalNode[]; marked: boolean } {
  const ops = diffTextByChar(oldNode.text, newNode.text);
  const merged: SerializedLexicalNode[] = [];
  let marked = false;

  for (const op of ops) {
    if (!op.text) continue;
    if (op.kind === 'equal') {
      merged.push(cloneTextNode(newNode, op.text));
    } else if (op.kind === 'delete') {
      marked = true;
      merged.push(cloneTextNode(oldNode, op.text, 'delete'));
    } else {
      marked = true;
      merged.push(cloneTextNode(newNode, op.text, 'insert'));
    }
  }

  return { nodes: merged, marked };
}

function diffChildrenMerged(
  oldChildren: SerializedLexicalNode[],
  newChildren: SerializedLexicalNode[],
): SerializedLexicalNode[] {
  const ops = alignNodes(oldChildren, newChildren);
  const merged: SerializedLexicalNode[] = [];

  for (const op of ops) {
    switch (op.kind) {
      case 'equal': {
        merged.push(op.node);
        break;
      }
      case 'delete': {
        merged.push(decorateSubtree(op.node, 'delete'));
        break;
      }
      case 'insert': {
        merged.push(decorateSubtree(op.node, 'insert'));
        break;
      }
      case 'modify': {
        if (isTextNode(op.oldNode) && isTextNode(op.newNode)) {
          if (!textPropsEqual(op.oldNode, op.newNode)) {
            merged.push(decorateSubtree(op.oldNode, 'delete'));
            merged.push(decorateSubtree(op.newNode, 'insert'));
          } else {
            merged.push(...mergeTextDiffNodes(op.oldNode, op.newNode).nodes);
          }
          break;
        }

        const nestedOld = getChildren(op.oldNode);
        const nestedNew = getChildren(op.newNode);
        if (nestedOld && nestedNew && nonChildPropsEqual(op.oldNode, op.newNode)) {
          merged.push(cloneNodeWithChildren(op.newNode, diffChildrenMerged(nestedOld, nestedNew)));
        } else {
          merged.push(decorateSubtree(op.oldNode, 'delete'));
          merged.push(decorateSubtree(op.newNode, 'insert'));
        }
        break;
      }
    }
  }

  return merged;
}

/**
 * Produces a **single** merged node with both deletions (strikethrough) and
 * insertions (green highlight) interleaved inline – like VS Code's inline diff.
 */
export function diffMergedNode(
  oldNode: SerializedLexicalNode,
  newNode: SerializedLexicalNode,
): SerializedLexicalNode {
  if (getNodeTypeKey(oldNode) !== getNodeTypeKey(newNode)) {
    return decorateSubtree(newNode, 'insert');
  }

  if (nodesEqual(oldNode, newNode)) {
    return newNode;
  }

  const oldChildren = getChildren(oldNode);
  const newChildren = getChildren(newNode);
  if (!oldChildren || !newChildren || !nonChildPropsEqual(oldNode, newNode)) {
    return decorateSubtree(newNode, 'insert');
  }

  return cloneNodeWithChildren(newNode, diffChildrenMerged(oldChildren, newChildren));
}

function tryDiffMergedNode(
  oldNode: SerializedLexicalNode,
  newNode: SerializedLexicalNode,
): MergedDiffAttempt | null {
  if (getNodeTypeKey(oldNode) !== getNodeTypeKey(newNode)) return null;
  if (!nonChildPropsEqual(oldNode, newNode)) return null;

  const oldChildren = getChildren(oldNode);
  const newChildren = getChildren(newNode);
  if (!oldChildren || !newChildren) return null;

  const ops = alignNodes(oldChildren, newChildren);
  const mergedChildren: SerializedLexicalNode[] = [];
  let marked = false;

  for (const op of ops) {
    switch (op.kind) {
      case 'equal': {
        mergedChildren.push(op.node);
        break;
      }
      case 'delete': {
        const res = decorateSubtreeChecked(op.node, 'delete');
        if (!res) return null;
        if (res.marked) marked = true;
        mergedChildren.push(res.node);
        break;
      }
      case 'insert': {
        const res = decorateSubtreeChecked(op.node, 'insert');
        if (!res) return null;
        if (res.marked) marked = true;
        mergedChildren.push(res.node);
        break;
      }
      case 'modify': {
        if (isTextNode(op.oldNode) && isTextNode(op.newNode)) {
          if (!textPropsEqual(op.oldNode, op.newNode)) return null;
          const res = mergeTextDiffNodes(op.oldNode, op.newNode);
          if (res.marked) marked = true;
          mergedChildren.push(...res.nodes);
          break;
        }

        const nested = tryDiffMergedNode(op.oldNode, op.newNode);
        if (!nested) return null;
        if (nested.marked) marked = true;
        mergedChildren.push(nested.node);
        break;
      }
    }
  }

  if (!marked) return null;

  return {
    node: cloneNodeWithChildren(newNode, mergedChildren),
    marked: true,
  };
}

export function computeDiff(
  oldState: SerializedEditorState,
  newState: SerializedEditorState,
): DiffHunk[] {
  const ops = alignNodes(oldState.root.children, newState.root.children);

  const hunks: DiffHunk[] = [];

  for (const op of ops) {
    switch (op.kind) {
      case 'equal': {
        const last = hunks.at(-1);
        if (last && last.type === 'equal') {
          last.nodes.push(op.node);
        } else {
          hunks.push({ type: 'equal', nodes: [op.node] });
        }
        break;
      }
      case 'modify': {
        // Per-node delete+insert pair — do NOT merge with neighbors
        const inline = diffModifiedNode(op.oldNode, op.newNode);
        hunks.push(
          { type: 'delete', nodes: [inline.oldNode] },
          { type: 'insert', nodes: [inline.newNode] },
        );
        break;
      }
      case 'delete': {
        hunks.push({
          type: 'delete',
          nodes: [decorateSubtree(op.node, 'delete')],
        });
        break;
      }
      case 'insert': {
        hunks.push({
          type: 'insert',
          nodes: [decorateSubtree(op.node, 'insert')],
        });
        break;
      }
    }
  }

  return hunks;
}

export type InlineDiffBlockType = 'equal' | 'modify' | 'insert' | 'delete';

export interface InlineDiffBlock {
  node: SerializedLexicalNode;
  type: InlineDiffBlockType;
}

export function computeInlineDiff(
  oldState: SerializedEditorState,
  newState: SerializedEditorState,
): InlineDiffBlock[] {
  return alignNodes(oldState.root.children, newState.root.children).flatMap(
    (op): InlineDiffBlock[] => {
      switch (op.kind) {
        case 'equal': {
          return [{ type: 'equal', node: op.node }];
        }
        case 'modify': {
          const merged = tryDiffMergedNode(op.oldNode, op.newNode);
          if (merged) {
            return [{ type: 'modify', node: merged.node }];
          }
          return [
            { type: 'delete', node: decorateSubtree(op.oldNode, 'delete') },
            { type: 'insert', node: decorateSubtree(op.newNode, 'insert') },
          ];
        }
        case 'delete': {
          return [{ type: 'delete', node: decorateSubtree(op.node, 'delete') }];
        }
        case 'insert': {
          return [{ type: 'insert', node: decorateSubtree(op.node, 'insert') }];
        }
      }
    },
  );
}
