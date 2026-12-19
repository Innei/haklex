// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { Popover, PopoverPanel, PopoverPortal, PopoverPositioner, PopoverTrigger } from '../src';
import * as css from '../src/components/popover/styles.css';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

async function renderOpen(ui: React.ReactNode) {
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(ui);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function positionerOf(testId: string) {
  const popup = document.body.querySelector(`[data-testid="${testId}"]`);
  expect(popup).toBeTruthy();
  return popup!.parentElement!;
}

describe('Popover positioner', () => {
  it('stacks the PopoverPanel positioner above positioned page content', async () => {
    await renderOpen(
      <Popover open>
        <PopoverTrigger>open</PopoverTrigger>
        <PopoverPanel data-testid="panel">content</PopoverPanel>
      </Popover>,
    );
    expect(positionerOf('panel').classList.contains(css.positioner)).toBe(true);
  });

  it('keeps the stacking when a caller passes its own positioner className', async () => {
    await renderOpen(
      <Popover open>
        <PopoverTrigger>open</PopoverTrigger>
        <PopoverPortal>
          <PopoverPositioner className="caller">
            <div data-testid="custom">content</div>
          </PopoverPositioner>
        </PopoverPortal>
      </Popover>,
    );
    const positioner = positionerOf('custom');
    expect(positioner.classList.contains('caller')).toBe(true);
    expect(positioner.classList.contains(css.positioner)).toBe(true);
  });
});
