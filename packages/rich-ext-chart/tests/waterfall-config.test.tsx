// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ChartConfigPanel } from '../src/config/ChartConfigPanel';
import { setWaterfallField } from '../src/config/spec-edit';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

const SPEC = JSON.stringify({
  version: 1,
  type: 'waterfall',
  x: 'path',
  rowKey: 'id',
  series: [
    { key: 'start', label: 'Start' },
    { key: 'end', label: 'End' },
  ],
  data: [
    { id: 'a', path: '~/.claude', tid: 1, start: 0, end: 10, stop: 12 },
    { id: 'b', path: '~/.git', tid: 2, start: 4, end: 9, stop: 9 },
  ],
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
let current = '';

function Harness({ initial }: { initial: string }) {
  const [spec, setSpec] = useState(initial);
  return (
    <ChartConfigPanel
      spec={spec}
      onChange={(next) => {
        current = next;
        setSpec(next);
      }}
    />
  );
}

async function mount(spec = SPEC) {
  current = spec;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root!.render(<Harness initial={spec} />));
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

const spec = () => JSON.parse(current);

function trigger(el: HTMLElement, id: string) {
  const found = el.querySelector<HTMLElement>(`[data-waterfall-field="${id}"]`);
  if (!found) throw new Error(`field ${id} not found`);
  return found;
}

async function pick(el: HTMLElement, id: string, value: string) {
  await act(async () => trigger(el, id).click());
  const options = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')];
  const option = options.find((o) => o.textContent === value);
  if (!option) throw new Error(`option ${value} not in ${options.map((o) => o.textContent)}`);
  await act(async () => option.click());
}

describe('waterfall config', () => {
  it('replaces the series list with start and end field pickers', async () => {
    const el = await mount();
    expect([...el.querySelectorAll('button')].some((b) => b.textContent === 'Add series')).toBe(
      false,
    );
    await pick(el, 'end', 'stop');
    expect(spec().series.map((s: { key: string }) => s.key)).toEqual(['start', 'stop']);
  });

  it('sets the lane and the row key', async () => {
    const el = await mount();
    await pick(el, 'lane', 'tid');
    expect(spec().lane).toBe('tid');
    await pick(el, 'rowKey', 'path');
    expect(spec().rowKey).toBe('path');
  });
});

describe('setWaterfallField', () => {
  it('fills a missing end slot', () => {
    const draft = { type: 'waterfall' as const, x: 'p', series: [{ key: 'start' }], data: [] };
    expect(setWaterfallField(draft, 1, 'end').series).toEqual([{ key: 'start' }, { key: 'end' }]);
  });

  it('keeps the label of the slot it changes', () => {
    const draft = { x: 'p', series: [{ key: 'a', label: 'Start' }, { key: 'b' }], data: [] };
    expect(setWaterfallField(draft, 0, 'c').series[0]).toEqual({ key: 'c', label: 'Start' });
  });
});
