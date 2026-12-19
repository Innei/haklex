import { createDefaultRegistry, deserializeFromXml } from '@haklex/rich-litexml';
import { describe, expect, it } from 'vitest';

import { createPeer, rootJSON } from './helpers';

const SECTIONS = Number(process.env.LARGE_SECTIONS ?? 150);
const ITEMS = 12;

// A long report: sections of a heading and a list whose items mix code, bold and links,
// about 20k Loro tree nodes in all — the size where reading node data with
// LoroMap.toJSON() went from microseconds to tens of milliseconds a call.
function longReport(): string {
  const sections: string[] = [];
  for (let s = 0; s < SECTIONS; s++) {
    const items: string[] = [];
    for (let i = 0; i < ITEMS; i++)
      items.push(
        `<li>Item ${s}.${i}: <code>route/${s}/${i}.ts</code> calls <code>handler()</code> ` +
          `without a check, <b>severity high</b>, see <a href="https://example.test/${s}/${i}">advisory ${i}</a> ` +
          `and <code>fix-${i}</code> in <b>canary</b>.</li>`,
      );
    sections.push(`<h3>Section ${s}</h3><ul>${items.join('')}</ul>`);
  }
  return `<doc>${sections.join('')}</doc>`;
}

describe('large snapshots', () => {
  it('binds a 20k-node snapshot in seconds', () => {
    const state = deserializeFromXml(longReport(), createDefaultRegistry());
    const a = createPeer(1);
    a.editor.setEditorState(a.editor.parseEditorState(state), { tag: 'test' } as never);
    a.editor.update(() => {}, { discrete: true });
    a.doc.commit();
    const tree = a.doc.getTree('lexical');
    expect(tree.getNodes().length).toBeGreaterThan(SECTIONS * ITEMS * 10);

    const started = performance.now();
    const b = createPeer(2, a);
    const elapsed = performance.now() - started;

    expect(rootJSON(b)).toEqual(rootJSON(a));
    expect(elapsed).toBeLessThan(10_000);
  }, 120_000);
});
