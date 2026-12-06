import { describe, expect, it, vi } from 'vitest';

import { createNestedEditor } from '../src/nodes/shared';

const paragraph = (children: unknown[]) => ({
  children,
  direction: null,
  format: '',
  indent: 0,
  textFormat: 0,
  textStyle: '',
  type: 'paragraph',
  version: 1,
});

const text = (value: string) => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  text: value,
  type: 'text',
  version: 1,
});

const inlineNodes = {
  comment: { ...text('note'), type: 'comment' },
  file: {
    display: 'inline',
    name: 'a.pdf',
    src: 'https://example.com/a.pdf',
    type: 'file',
    version: 1,
  },
  ruby: {
    children: [text('漢')],
    direction: null,
    format: '',
    indent: 0,
    reading: 'kan',
    type: 'ruby',
    version: 1,
  },
};

describe('createNestedEditor without an active editor', () => {
  it.each(Object.entries(inlineNodes))('parses nested content holding a %s node', (type, node) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const editor = createNestedEditor('NestedNodesTest');
    const state = {
      root: {
        children: [paragraph([text('a '), node])],
        direction: null,
        format: '',
        indent: 0,
        type: 'root',
        version: 1,
      },
    };
    const parsed = editor.parseEditorState(JSON.stringify(state));
    expect(errors).not.toHaveBeenCalled();
    expect(JSON.stringify(parsed.toJSON())).toContain(`"type":"${type}"`);
    errors.mockRestore();
  });
});
