// @vitest-environment happy-dom
import fc from 'fast-check';
import { createEditor } from 'lexical';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import { EditableGate } from '../src/components/editable-gate';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe('EditableGate lifecycle', () => {
  it('always shows the view that matches the latest editable flag', () => {
    fc.assert(
      fc.property(fc.boolean(), fc.array(fc.boolean(), { maxLength: 12 }), (initial, flips) => {
        const editor = createEditor({ editable: initial });
        const container = document.createElement('div');
        document.body.append(container);
        const root = createRoot(container);
        act(() =>
          root.render(
            <EditableGate
              editable={<span>edit</span>}
              editor={editor}
              readOnly={<span>view</span>}
            />,
          ),
        );
        expect(container.textContent).toBe(initial ? 'edit' : 'view');
        for (const flag of flips) {
          act(() => editor.setEditable(flag));
          expect(container.textContent).toBe(flag ? 'edit' : 'view');
        }
        act(() => root.unmount());
        expect(container.childNodes).toHaveLength(0);
        container.remove();
      }),
      { numRuns: 60 },
    );
  });
});
