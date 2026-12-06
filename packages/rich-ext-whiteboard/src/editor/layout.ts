import type { WhiteboardStore } from './store';
import { useStore } from './store';

export const NARROW_WIDTH = 640;

export function useNarrowLayout(store: WhiteboardStore): boolean {
  return useStore(store, (s) => s.canvasSize.width > 0 && s.canvasSize.width < NARROW_WIDTH);
}

const BAR_WIDTH = 440;
const BAR_MARGIN = 8;
const BAR_HEIGHT = 36;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function formatBarPosition(
  left: number,
  top: number,
  canvas: { height: number; width: number },
): [number, number] {
  const maxLeft = Math.max(BAR_MARGIN, canvas.width - BAR_WIDTH - BAR_MARGIN);
  const minTop = BAR_HEIGHT + BAR_MARGIN;
  const maxTop = Math.max(minTop, canvas.height - BAR_MARGIN);
  return [clamp(left, BAR_MARGIN, maxLeft), clamp(top - BAR_MARGIN, minTop, maxTop)];
}
