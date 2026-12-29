import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isTextNode,
  HISTORIC_TAG,
  type LexicalNode,
} from 'lexical';
import { describe, expect, it } from 'vitest';

import { createPeer, type Peer, rootJSON, sync } from './helpers';

// Lexical's undo and redo put back a whole earlier editor state with setEditorState, which
// marks only the root dirty; the change still has to reach the document.
function write(peer: Peer, fn: () => void): void {
  peer.editor.update(fn, { discrete: true });
}

function paragraphs(peer: Peer): string[] {
  return peer.editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((node: LexicalNode) => node.getTextContent()),
  );
}

function undoTo(peer: Peer, state: ReturnType<Peer['editor']['getEditorState']>): void {
  peer.editor.setEditorState(state, { tag: HISTORIC_TAG });
}

function seeded(lines: string[]): Peer {
  const a = createPeer(1);
  write(a, () => {
    const root = $getRoot();
    root.clear();
    for (const line of lines) root.append($createParagraphNode().append($createTextNode(line)));
  });
  return a;
}

describe('undo and redo reach the document', () => {
  it('an undone text edit is written, so another peer sees the old text', () => {
    const a = seeded(['one', 'two']);
    const before = a.editor.getEditorState();
    write(a, () => {
      const second = $getRoot().getChildAtIndex(1);
      const text = $isElementNode(second) ? second.getFirstChild() : null;
      if ($isTextNode(text)) text.setTextContent('two QQQ');
    });
    const after = a.editor.getEditorState();
    undoTo(a, before);
    const b = createPeer(2, a);
    expect(paragraphs(b)).toEqual(['one', 'two']);

    undoTo(a, after);
    sync(a, b);
    expect(paragraphs(b)).toEqual(['one', 'two QQQ']);
  });

  it('an undone property change and an undone insert are written', () => {
    const a = seeded(['one', 'two']);
    const before = a.editor.getEditorState();
    write(a, () => {
      const first = $getRoot().getFirstChild();
      if ($isElementNode(first)) first.setFormat('center');
      $getRoot().append($createParagraphNode().append($createTextNode('three')));
    });
    undoTo(a, before);
    const b = createPeer(2, a);
    expect(paragraphs(b)).toEqual(['one', 'two']);
    expect(rootJSON(b)).toEqual(rootJSON(a));
  });

  it('an undone delete brings the paragraph back for other peers', () => {
    const a = seeded(['one', 'two', 'three']);
    const b = createPeer(2, a);
    const before = a.editor.getEditorState();
    write(a, () => $getRoot().getChildAtIndex(1)?.remove());
    sync(a, b);
    expect(paragraphs(b)).toEqual(['one', 'three']);
    undoTo(a, before);
    sync(a, b);
    expect(paragraphs(b)).toEqual(['one', 'two', 'three']);
    expect(rootJSON(b)).toEqual(rootJSON(a));
  });
});
