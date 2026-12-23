import {
  $isAutoLinkNode,
  AutoLinkNode,
  createLinkMatcherWithRegExp,
  LinkNode,
} from '@lexical/link';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isTextNode,
  createEditor,
  type LexicalNode,
} from 'lexical';
import { expect, it } from 'vitest';

import { registerAutoLinkOutsideCode } from '../src/plugins/auto-link-outside-code';

const URL_MATCHER = createLinkMatcherWithRegExp(
  /https?:\/\/[\w#%+.:=@~-]+\.[A-Za-z]{2}[\w#%&()+./:=?@~-]*/,
);

type Part = string | { code: string };

function render(parts: Part[]) {
  const editor = createEditor({
    nodes: [AutoLinkNode, LinkNode],
    onError: (error) => {
      throw error;
    },
  });
  registerAutoLinkOutsideCode(editor, [URL_MATCHER]);
  editor.update(
    () => {
      const paragraph = $createParagraphNode();
      for (const part of parts) {
        paragraph.append(
          typeof part === 'string'
            ? $createTextNode(part)
            : $createTextNode(part.code).toggleFormat('code'),
        );
      }
      $getRoot().append(paragraph);
    },
    { discrete: true },
  );
  return editor.getEditorState().read(() => {
    const describe = (node: LexicalNode): string => {
      if ($isAutoLinkNode(node))
        return `[link ${node.getURL()}: ${node.getChildren().map(describe).join('')}]`;
      if ($isTextNode(node))
        return node.hasFormat('code') ? `\`${node.getTextContent()}\`` : node.getTextContent();
      if ($isElementNode(node)) return node.getChildren().map(describe).join('');
      return '';
    };
    return describe($getRoot());
  });
}

it('leaves a url in inline code as code', () => {
  expect(
    render([
      'Calls ',
      { code: 'https://example.com/api/v1/token' },
      ' and ',
      { code: 'https://example.com/cb' },
      ' directly.',
    ]),
  ).toBe('Calls `https://example.com/api/v1/token` and `https://example.com/cb` directly.');
});

it('still links a plain url beside inline code', () => {
  expect(
    render(['Visit https://example.com/a and ', { code: 'x' }, ' then https://example.com/b now']),
  ).toBe(
    'Visit [link https://example.com/a: https://example.com/a] and `x` then [link https://example.com/b: https://example.com/b] now',
  );
});

it('leaves a url in code that touches plain text as code', () => {
  expect(render(['url:', { code: 'https://example.com/a' }, 'x'])).toBe(
    'url:`https://example.com/a`x',
  );
});

it('links a plain url', () => {
  expect(render(['see https://example.com/a now'])).toBe(
    'see [link https://example.com/a: https://example.com/a] now',
  );
});
