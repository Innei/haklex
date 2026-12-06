import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';

export interface DeltaStats {
  chars: { added: number; removed: number };
  lines: { added: number; removed: number };
  words: { added: number; removed: number };
}

type NodeRecord = Record<string, unknown>;

const MAX_LCS_CELLS = 100_000;

const WORD_TOKEN_RE =
  /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]|(?:(?![\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF])[\p{L}\p{N}])+/gu;

const NON_CJK_WORD_CHAR_RE = /^(?![\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF])[\p{L}\p{N}]$/u;

const BLOCK_CHILD_CONTAINERS = new Set(['root', 'list', 'table', 'details']);

function isEditorStateLike(value: unknown): value is SerializedEditorState {
  if (!value || typeof value !== 'object') return false;
  const root = (value as { root?: unknown }).root;
  return Boolean(root && typeof root === 'object' && Array.isArray((root as NodeRecord).children));
}

function extractText(node: SerializedLexicalNode): string {
  const n = node as NodeRecord;

  if (typeof n.text === 'string') {
    return n.text;
  }

  if (n.type === 'linebreak') {
    return '\n';
  }

  if (n.type === 'tab') {
    return '\t';
  }

  if (Array.isArray(n.children)) {
    const sep = typeof n.type === 'string' && BLOCK_CHILD_CONTAINERS.has(n.type) ? '\n' : '';
    const childrenText = (n.children as SerializedLexicalNode[]).map(extractText).join(sep);
    if (typeof n.summary === 'string' && n.summary) {
      return childrenText ? `${n.summary}\n${childrenText}` : n.summary;
    }
    return childrenText;
  }

  if (typeof n.code === 'string') {
    return n.code;
  }

  if (typeof n.equation === 'string') {
    return n.equation;
  }

  if (typeof n.diagram === 'string') {
    return n.diagram;
  }

  if (typeof n.spec === 'string') {
    return n.spec;
  }

  if (isEditorStateLike(n.content)) {
    return extractTextFromState(n.content);
  }

  if (Array.isArray(n.cells)) {
    const parts: string[] = [];
    for (const cell of n.cells) {
      if (isEditorStateLike(cell)) {
        parts.push(extractTextFromState(cell));
      }
    }
    return parts.join('\n');
  }

  if (Array.isArray(n.files)) {
    const parts: string[] = [];
    for (const file of n.files) {
      if (file && typeof file === 'object' && typeof (file as NodeRecord).code === 'string') {
        parts.push((file as NodeRecord).code as string);
      }
    }
    return parts.join('\n');
  }

  if (n.definitions && typeof n.definitions === 'object' && !Array.isArray(n.definitions)) {
    const defs = n.definitions as Record<string, unknown>;
    const keys = Object.keys(defs).sort();
    const parts: string[] = [];
    for (const key of keys) {
      const val = defs[key];
      if (typeof val === 'string') parts.push(val);
    }
    return parts.join('\n');
  }

  if (n.type === 'link-card') {
    const parts: string[] = [];
    if (typeof n.title === 'string' && n.title) parts.push(n.title);
    if (typeof n.description === 'string' && n.description) parts.push(n.description);
    return parts.join('\n');
  }

  if (n.type === 'image') {
    const parts: string[] = [];
    if (typeof n.altText === 'string' && n.altText) parts.push(n.altText);
    if (typeof n.caption === 'string' && n.caption) parts.push(n.caption);
    return parts.join(' ');
  }

  if (n.type === 'mention') {
    if (typeof n.displayName === 'string' && n.displayName) return n.displayName;
    if (typeof n.handle === 'string' && n.handle) return n.handle;
    if (typeof n.name === 'string' && n.name) return n.name;
  }

  return '';
}

function extractTextFromState(state: SerializedEditorState): string {
  return state.root.children.map(extractText).join('\n');
}

function extractLinesFromState(state: SerializedEditorState): string[] {
  const lines: string[] = [];
  for (const child of state.root.children) {
    const text = extractText(child);
    if (text.includes('\n')) {
      for (const line of text.split('\n')) {
        lines.push(line);
      }
    } else {
      lines.push(text);
    }
  }
  return lines;
}

function tokenizeWords(text: string): string[] {
  if (!text) return [];
  const matches = text.match(WORD_TOKEN_RE);
  return matches ?? [];
}

function isHighSurrogate(code: number): boolean {
  return code >= 55_296 && code <= 56_319;
}

function isLowSurrogate(code: number): boolean {
  return code >= 56_320 && code <= 57_343;
}

function lcsDelta(
  oldItems: readonly string[],
  newItems: readonly string[],
  maxCells = MAX_LCS_CELLS,
): { added: number; removed: number } {
  const m = oldItems.length;
  const n = newItems.length;
  const minLen = Math.min(m, n);

  let prefix = 0;
  while (prefix < minLen && oldItems[prefix] === newItems[prefix]) {
    prefix++;
  }

  let oldEnd = m - 1;
  let newEnd = n - 1;
  while (oldEnd >= prefix && newEnd >= prefix && oldItems[oldEnd] === newItems[newEnd]) {
    oldEnd--;
    newEnd--;
  }

  const om = oldEnd - prefix + 1;
  const nm = newEnd - prefix + 1;

  if (om === 0 && nm === 0) return { added: 0, removed: 0 };
  if (om === 0) return { added: nm, removed: 0 };
  if (nm === 0) return { added: 0, removed: om };
  if (om * nm > maxCells) return { added: nm, removed: om };

  let shortSeq: readonly string[];
  let shortStart: number;
  let shortLen: number;
  let longSeq: readonly string[];
  let longStart: number;
  let longLen: number;

  if (om <= nm) {
    shortSeq = oldItems;
    shortStart = prefix;
    shortLen = om;
    longSeq = newItems;
    longStart = prefix;
    longLen = nm;
  } else {
    shortSeq = newItems;
    shortStart = prefix;
    shortLen = nm;
    longSeq = oldItems;
    longStart = prefix;
    longLen = om;
  }

  let prev = new Int32Array(shortLen + 1);
  let curr = new Int32Array(shortLen + 1);

  for (let i = 0; i < longLen; i++) {
    const longItem = longSeq[longStart + i];
    curr[0] = 0;
    for (let j = 1; j <= shortLen; j++) {
      if (longItem === shortSeq[shortStart + j - 1]) {
        curr[j] = prev[j - 1] + 1;
      } else {
        const up = prev[j];
        const left = curr[j - 1];
        curr[j] = up >= left ? up : left;
      }
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  const lcsLen = prev[shortLen];
  return {
    added: nm - lcsLen,
    removed: om - lcsLen,
  };
}

function findTrimmedUtf16Bounds(
  oldText: string,
  newText: string,
): { prefix: number; oldEnd: number; newEnd: number } {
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

  return { prefix, oldEnd, newEnd };
}

function readCodePointBefore(text: string, index: number): { char: string; start: number } {
  const prevIdx = index - 1;
  const code = text.charCodeAt(prevIdx);
  if (prevIdx > 0 && isLowSurrogate(code) && isHighSurrogate(text.charCodeAt(prevIdx - 1))) {
    return { char: text.slice(prevIdx - 1, index), start: prevIdx - 1 };
  }
  return { char: text[prevIdx], start: prevIdx };
}

function readCodePointAt(text: string, index: number): { char: string; end: number } {
  const code = text.charCodeAt(index);
  if (
    index + 1 < text.length &&
    isHighSurrogate(code) &&
    isLowSurrogate(text.charCodeAt(index + 1))
  ) {
    return { char: text.slice(index, index + 2), end: index + 2 };
  }
  return { char: text[index], end: index + 1 };
}

function computeCharAndWordDelta(
  oldText: string,
  newText: string,
): {
  chars: { added: number; removed: number };
  words: { added: number; removed: number };
} {
  if (oldText === newText) {
    return {
      chars: { added: 0, removed: 0 },
      words: { added: 0, removed: 0 },
    };
  }

  const { prefix, oldEnd, newEnd } = findTrimmedUtf16Bounds(oldText, newText);

  const oldMidChars = Array.from(oldText.slice(prefix, oldEnd));
  const newMidChars = Array.from(newText.slice(prefix, newEnd));
  const chars = lcsDelta(oldMidChars, newMidChars);

  // Expand UTF-16 slice outward to non-CJK word boundaries so word tokenization
  // on the trimmed slice matches full-document word tokenization exactly.
  let wordPrefix = prefix;
  while (wordPrefix > 0) {
    const { char, start } = readCodePointBefore(oldText, wordPrefix);
    if (!NON_CJK_WORD_CHAR_RE.test(char)) break;
    wordPrefix = start;
  }

  let wordOldEnd = oldEnd;
  let wordNewEnd = newEnd;
  while (wordOldEnd < oldText.length && wordNewEnd < newText.length) {
    const { char, end } = readCodePointAt(oldText, wordOldEnd);
    if (!NON_CJK_WORD_CHAR_RE.test(char)) break;
    const step = end - wordOldEnd;
    wordOldEnd += step;
    wordNewEnd += step;
  }

  const oldWords = tokenizeWords(oldText.slice(wordPrefix, wordOldEnd));
  const newWords = tokenizeWords(newText.slice(wordPrefix, wordNewEnd));
  const words = lcsDelta(oldWords, newWords);

  return { chars, words };
}

/**
 * Computes delta statistics between two Lexical editor states.
 *
 * Returns counts of added/removed characters, words, and lines.
 *
 * @example
 * ```ts
 * const stats = computeDeltaStats(oldState, newState);
 * console.log(`+${stats.chars.added} / -${stats.chars.removed} chars`);
 * console.log(`+${stats.words.added} / -${stats.words.removed} words`);
 * console.log(`+${stats.lines.added} / -${stats.lines.removed} lines`);
 * ```
 */
export function computeDeltaStats(
  oldState: SerializedEditorState,
  newState: SerializedEditorState,
): DeltaStats {
  const oldLines = extractLinesFromState(oldState);
  const newLines = extractLinesFromState(newState);
  const lines = lcsDelta(oldLines, newLines);

  const oldText = oldLines.join('\n');
  const newText = newLines.join('\n');
  const { chars, words } = computeCharAndWordDelta(oldText, newText);

  return {
    chars,
    words,
    lines,
  };
}

/**
 * Formats delta stats as a human-readable string.
 *
 * @example
 * ```ts
 * const stats = computeDeltaStats(oldState, newState);
 * console.log(formatDeltaStats(stats));
 * // "+91 lines, +2,122 words, +12,345 chars"
 * ```
 */
export function formatDeltaStats(stats: DeltaStats): string {
  const parts: string[] = [];

  const formatNumber = (n: number): string => n.toLocaleString();

  const formatDelta = (added: number, removed: number, unit: string): string => {
    if (added > 0 && removed > 0) {
      return `+${formatNumber(added)}/-${formatNumber(removed)} ${unit}`;
    }
    if (added > 0) {
      return `+${formatNumber(added)} ${unit}`;
    }
    if (removed > 0) {
      return `-${formatNumber(removed)} ${unit}`;
    }
    return '';
  };

  const linesStr = formatDelta(stats.lines.added, stats.lines.removed, 'lines');
  const wordsStr = formatDelta(stats.words.added, stats.words.removed, 'words');
  const charsStr = formatDelta(stats.chars.added, stats.chars.removed, 'chars');

  if (linesStr) parts.push(linesStr);
  if (wordsStr) parts.push(wordsStr);
  if (charsStr) parts.push(charsStr);

  return parts.join(', ') || 'No changes';
}
