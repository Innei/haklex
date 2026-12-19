// @vitest-environment happy-dom
import {
  $getRoot,
  createEditor,
  DecoratorNode,
  type LexicalEditor,
  type SerializedLexicalNode,
} from 'lexical';
import { afterEach, describe, expect, it } from 'vitest';

import { CodeBlockNode } from '../src/nodes/CodeBlockNode';
import { MermaidNode } from '../src/nodes/MermaidNode';
import type { SerializedBlock } from '../src/virtualization/document';
import { $syncChildren } from '../src/virtualization/sync';

class ChartNode extends DecoratorNode<null> {
  static getType() {
    return 'chart';
  }
  static clone(node: ChartNode) {
    return new ChartNode(node.__key);
  }
  static importJSON(data: SerializedLexicalNode) {
    return new ChartNode().updateFromJSON(data);
  }
  exportJSON() {
    return { ...super.exportJSON(), type: 'chart', version: 1 };
  }
  createDOM() {
    return document.createElement('div');
  }
  updateDOM() {
    return false;
  }
  decorate() {
    return null;
  }
}

const block = (type: string, fields: Record<string, unknown>): SerializedBlock => ({
  type,
  version: 1,
  $: { blockId: 'b0' },
  ...fields,
});

let editor: LexicalEditor | undefined;
afterEach(() => {
  editor?.setRootElement(null);
  document.body.innerHTML = '';
});

/** Mount an island-like editor holding `initial`, sync `next` into it, and report what survived. */
function syncOnce(initial: SerializedBlock, next: SerializedBlock) {
  editor = createEditor({
    nodes: [CodeBlockNode, MermaidNode, ChartNode],
    onError: (error) => {
      throw error;
    },
  });
  const root = document.createElement('div');
  root.contentEditable = 'true';
  document.body.append(root);
  editor.setRootElement(root);
  editor.update(() => $syncChildren($getRoot(), [initial]), { discrete: true });
  const before = editor.read(() => $getRoot().getFirstChild()!.getKey());
  const element = editor.getElementByKey(before);
  editor.update(() => $syncChildren($getRoot(), [next]), { discrete: true });
  const after = editor.read(() => $getRoot().getFirstChild()!.getKey());
  return {
    sameKey: after === before,
    sameElement: editor.getElementByKey(after) === element && element !== null,
    json: editor.getEditorState().toJSON().root.children[0] as unknown as SerializedBlock,
  };
}

describe('remote changes to mounted custom blocks', () => {
  it('updates a code block in place, keeping its node and mounted element', () => {
    const result = syncOnce(
      block('code-block', { code: 'let a = 1;', language: 'ts' }),
      block('code-block', { code: 'let a = 2;\nlet b = 3;', language: 'js' }),
    );
    expect(result.json).toMatchObject({ code: 'let a = 2;\nlet b = 3;', language: 'js' });
    expect(result.sameKey).toBe(true);
    expect(result.sameElement).toBe(true);
  });

  it('updates a mermaid diagram in place, keeping its node and mounted element', () => {
    const result = syncOnce(
      block('mermaid', { diagram: 'graph TD\n  A --> B' }),
      block('mermaid', { diagram: 'graph LR\n  A --> C' }),
    );
    expect(result.json).toMatchObject({ diagram: 'graph LR\n  A --> C' });
    expect(result.sameKey).toBe(true);
    expect(result.sameElement).toBe(true);
  });

  it('still remounts custom blocks without a rebinding adapter', () => {
    const result = syncOnce(block('chart', {}), block('chart', { $: { blockId: 'b1' } }));
    expect(result.sameKey).toBe(false);
    expect(result.sameElement).toBe(false);
  });
});
