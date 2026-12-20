import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';

import type { TimeDomain } from './waterfall';
import { panDomain, zoomDomain } from './waterfall';

export interface PlotFrame {
  left: number;
  right: number;
  width: number;
}

const BRUSH_MIN = 6;

function unitsOf(el: Element, clientX: number, width: number) {
  const rect = el.getBoundingClientRect();
  return ((clientX - rect.left) * width) / (rect.width || width);
}

function keptZoom(
  state: { bounds: TimeDomain; domain: TimeDomain },
  bounds: TimeDomain,
): TimeDomain {
  const [lo, hi] = state.domain;
  const wasZoomed = lo !== state.bounds[0] || hi !== state.bounds[1];
  if (!wasZoomed) return bounds;
  const from = Math.max(lo, bounds[0]);
  const to = Math.min(hi, bounds[1]);
  return to > from ? [from, to] : bounds;
}

export function useTimeZoom(
  bounds: TimeDomain,
  frame: PlotFrame,
  wrap: RefObject<HTMLDivElement | null>,
) {
  const [state, setState] = useState({ bounds, domain: bounds });
  const same = state.bounds[0] === bounds[0] && state.bounds[1] === bounds[1];
  const domain = same ? state.domain : keptZoom(state, bounds);
  const [brush, setBrush] = useState<{ from: number; to: number } | null>(null);
  const live = useRef({ domain, bounds, frame });
  live.current = { domain, bounds, frame };

  const set = (next: TimeDomain) => {
    live.current = { ...live.current, domain: next };
    setState({ bounds: live.current.bounds, domain: next });
  };
  const plotW = frame.right - frame.left;
  const fractionAt = (units: number) =>
    Math.min(1, Math.max(0, (units - frame.left) / (frame.right - frame.left)));

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const touches = new Map<number, number>();
    let pinch: { dist: number; mid: number } | null = null;
    const zoomAt = (clientX: number, factor: number) => {
      const { domain: d, bounds: b, frame: f } = live.current;
      const at = Math.min(
        1,
        Math.max(0, (unitsOf(el, clientX, f.width) - f.left) / (f.right - f.left)),
      );
      set(zoomDomain(d, at, factor, b));
    };
    const panPx = (px: number) => {
      const { domain: d, bounds: b, frame: f } = live.current;
      const rect = el.getBoundingClientRect();
      const units = (px * f.width) / (rect.width || f.width);
      set(panDomain(d, units / (f.right - f.left), b));
    };
    const zoomed = () => {
      const { domain: d, bounds: b } = live.current;
      return d[0] !== b[0] || d[1] !== b[1];
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) {
        event.preventDefault();
        zoomAt(event.clientX, Math.exp(event.deltaY * 0.01));
      } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && zoomed()) {
        event.preventDefault();
        panPx(event.deltaX);
      }
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      touches.set(event.pointerId, event.clientX);
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinch = { dist: Math.abs(a - b), mid: (a + b) / 2 };
      }
    };
    const onMove = (event: PointerEvent) => {
      if (!touches.has(event.pointerId)) return;
      touches.set(event.pointerId, event.clientX);
      if (touches.size !== 2 || !pinch) return;
      const [a, b] = [...touches.values()];
      const dist = Math.max(8, Math.abs(a - b));
      const mid = (a + b) / 2;
      zoomAt(mid, pinch.dist / dist);
      panPx(pinch.mid - mid);
      pinch = { dist, mid };
    };
    const onUp = (event: PointerEvent) => {
      touches.delete(event.pointerId);
      if (touches.size < 2) pinch = null;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  }, [wrap]);

  const clampUnits = (units: number) => Math.min(frame.right, Math.max(frame.left, units));
  const axisHandlers = {
    onPointerDown: (event: ReactPointerEvent<SVGSVGElement>) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const at = clampUnits(unitsOf(event.currentTarget, event.clientX, frame.width));
      setBrush({ from: at, to: at });
    },
    onPointerMove: (event: ReactPointerEvent<SVGSVGElement>) => {
      if (!brush) return;
      const at = clampUnits(unitsOf(event.currentTarget, event.clientX, frame.width));
      setBrush({ ...brush, to: at });
    },
    onPointerUp: () => {
      if (!brush) return;
      setBrush(null);
      const a = Math.min(brush.from, brush.to);
      const b = Math.max(brush.from, brush.to);
      if (b - a < BRUSH_MIN) return;
      const span = domain[1] - domain[0];
      const minSpan = (bounds[1] - bounds[0]) / 1e6;
      const from = domain[0] + fractionAt(a) * span;
      const to = Math.max(domain[0] + fractionAt(b) * span, from + minSpan);
      set(to > bounds[1] ? [bounds[1] - minSpan, bounds[1]] : [from, to]);
    },
    onDoubleClick: () => set(bounds),
  };

  return {
    domain,
    zoomed: domain[0] !== bounds[0] || domain[1] !== bounds[1],
    brush: brush && Math.abs(brush.to - brush.from) > 0 ? brush : null,
    axisHandlers,
    plotW,
    reset: () => set(bounds),
  };
}
