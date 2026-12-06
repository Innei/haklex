import { FRAME_NAME_HEIGHT, getElementBounds } from '../../model/bounds';
import type { Point } from '../../model/geometry';
import type { ExcalidrawElement } from '../../scene/types';
import { deleteElements } from '../actions';
import { getContainerId, getHitElement, isSelectable, withBoundText } from '../selection-utils';
import type { ToolContext, ToolHandler } from './types';
import { HIT_TOLERANCE } from './types';

const SAMPLE_STEP = 4;

function collect(ctx: ToolContext, from: Point, to: Point) {
  const state = ctx.store.getState();
  const tol = HIT_TOLERANCE / state.viewport.zoom;
  const erasing = new Set(state.erasingIds);
  const segMinX = Math.min(from[0], to[0]);
  const segMinY = Math.min(from[1], to[1]);
  const segMaxX = Math.max(from[0], to[0]);
  const segMaxY = Math.max(from[1], to[1]);

  const candidates: ExcalidrawElement[] = [];
  let needsById = false;
  for (const el of state.elements) {
    if (erasing.has(el.id) || !isSelectable(el)) continue;
    const [minX, minY, maxX, maxY] = getElementBounds(el);
    const pad = tol + (Number.isFinite(el.strokeWidth) ? el.strokeWidth : 0) / 2;
    const frameExtra = el.type === 'frame' || el.type === 'magicframe' ? FRAME_NAME_HEIGHT : 0;
    if (
      maxX + pad < segMinX ||
      minX - pad > segMaxX ||
      maxY + pad < segMinY ||
      minY - pad - frameExtra > segMaxY
    ) {
      continue;
    }
    candidates.push(el);
    if (getContainerId(el)) needsById = true;
  }
  if (candidates.length === 0) return;

  const byId = needsById
    ? new Map(state.elements.filter((el) => !erasing.has(el.id)).map((el) => [el.id, el]))
    : undefined;
  const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / SAMPLE_STEP));
  for (let i = 0; i <= steps; i++) {
    const p: Point = [
      from[0] + ((to[0] - from[0]) * i) / steps,
      from[1] + ((to[1] - from[1]) * i) / steps,
    ];
    const hit = getHitElement(candidates, p, tol, byId);
    if (hit) erasing.add(hit.id);
  }
  if (erasing.size !== state.erasingIds.size) ctx.store.setState({ erasingIds: erasing });
}

export function createEraserTool(): ToolHandler {
  let last: Point | null = null;

  return {
    onPointerDown(ctx, e) {
      last = e.scene;
      ctx.store.setState({ erasingIds: new Set(), selectedIds: new Set() });
      collect(ctx, e.scene, e.scene);
    },
    onPointerMove(ctx, e) {
      if (!last) return;
      collect(ctx, last, e.scene);
      last = e.scene;
    },
    onPointerUp(ctx) {
      if (!last) return;
      last = null;
      const { store } = ctx;
      const ids = withBoundText(store.getState().elements, store.getState().erasingIds);
      store.setState({ erasingIds: new Set() });
      if (ids.size === 0) return;
      store.commit(({ elements }) => ({ elements: deleteElements(elements, ids) }));
    },
    cancel(ctx) {
      last = null;
      ctx.store.setState({ erasingIds: new Set() });
    },
  };
}
