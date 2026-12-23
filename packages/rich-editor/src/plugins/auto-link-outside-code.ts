import { type LinkMatcher, registerAutoLink } from '@lexical/link';
import { $isTextNode, type LexicalEditor, mergeRegister, TextNode } from 'lexical';

interface Scan {
  code: boolean[];
  text: string;
}

// The text Lexical's transform matches for this node: the node and the plain text nodes after it, up to one with whitespace.
function scanFrom(node: TextNode): Scan | null {
  let text = '';
  const code: boolean[] = [];
  let hasCode = false;
  let current: TextNode | null = node;
  while (current) {
    const part = current.getTextContent();
    const isCode = current.hasFormat('code');
    hasCode ||= isCode;
    text += part;
    for (let i = 0; i < part.length; i++) code.push(isCode);
    if (current !== node && /\s/.test(part)) break;
    const next = current.getNextSibling();
    current = $isTextNode(next) && next.isSimpleText() ? next : null;
  }
  return hasCode ? { text, code } : null;
}

/**
 * Auto-links URLs and emails, but never inside inline code: a URL an author put in code stays literal text.
 * registerAutoLink cannot skip formatted text and its matchers see only text, so a transform registered first runs just
 * before Lexical's for the same node and records which characters of the text about to be matched are code; the matchers
 * read those characters as spaces. The text Lexical passes is always a suffix of that text.
 */
export function registerAutoLinkOutsideCode(editor: LexicalEditor, matchers: LinkMatcher[]) {
  let scan: Scan | null = null;
  const outsideCode = matchers.map<LinkMatcher>((matcher) => (text) => {
    if (!scan || !scan.text.endsWith(text)) return matcher(text);
    const offset = scan.text.length - text.length;
    const code = scan.code;
    return matcher(
      text.replaceAll(/[\s\S]/g, (char, i: number) => (code[offset + i] ? ' ' : char)),
    );
  });
  return mergeRegister(
    editor.registerNodeTransform(TextNode, (node) => {
      scan = scanFrom(node);
    }),
    registerAutoLink(editor, { matchers: outsideCode, changeHandlers: [], excludeParents: [] }),
  );
}
