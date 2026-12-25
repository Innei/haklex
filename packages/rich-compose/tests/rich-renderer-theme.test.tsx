import type { SerializedEditorState } from 'lexical';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { RichRenderer } from '../src/static-renderer';

const value = {
  root: {
    type: 'root',
    version: 1,
    direction: null,
    format: '',
    indent: 0,
    children: [
      {
        type: 'paragraph',
        version: 1,
        direction: null,
        format: '',
        indent: 0,
        children: [
          {
            type: 'text',
            version: 1,
            text: 'Hello',
            format: 0,
            detail: 0,
            mode: 'normal',
            style: '',
          },
        ],
      },
    ],
  },
} as unknown as SerializedEditorState;

describe('RichRenderer theme attribute', () => {
  it('inherits the ancestor theme when no theme is given', () => {
    const html = renderToStaticMarkup(<RichRenderer value={value} />);

    expect(html).toContain('class="rich-content');
    expect(html).not.toContain('data-theme');
  });

  it('pins the given theme on the host', () => {
    const html = renderToStaticMarkup(<RichRenderer theme="dark" value={value} />);

    expect(html).toContain('data-theme="dark"');
  });
});

describe('RichRenderer content language', () => {
  it('writes the content language on the host, so :lang(zh) rules reach it', () => {
    const html = renderToStaticMarkup(<RichRenderer lang="zh-CN" value={value} />);

    expect(html).toMatch(
      /<div[^>]*class="rich-content[^"]*"[^>]*lang="zh-CN"|<div[^>]*lang="zh-CN"[^>]*class="rich-content/,
    );
  });

  it('leaves the language to the page when none is given', () => {
    expect(renderToStaticMarkup(<RichRenderer value={value} />)).not.toContain('lang=');
  });
});
