// @vitest-environment happy-dom
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';
import { describe, expect, it } from 'vitest';

import { HANDLE_MARK, markHandledBlock } from '../src/handleMark';

function setup() {
  const editor = createEditor({
    onError: (error) => {
      throw error;
    },
  });
  const root = document.createElement('div');
  root.contentEditable = 'true';
  document.body.append(root);
  editor.setRootElement(root);
  let key = '';
  editor.update(
    () => {
      const block = $createParagraphNode().append($createTextNode('a'));
      $getRoot().append(block);
      key = block.getKey();
    },
    { discrete: true },
  );
  return { editor, key };
}

describe('markHandledBlock', () => {
  it('marks the block the handle sits beside until the handle moves on', () => {
    const { editor, key } = setup();
    const element = editor.getElementByKey(key)!;
    const unmark = markHandledBlock(editor, key);
    expect(element.hasAttribute(HANDLE_MARK)).toBe(true);
    unmark();
    expect(element.hasAttribute(HANDLE_MARK)).toBe(false);
  });

  it('does nothing for a block that is not rendered', () => {
    const { editor } = setup();
    expect(() => markHandledBlock(editor, 'missing')()).not.toThrow();
  });
});
