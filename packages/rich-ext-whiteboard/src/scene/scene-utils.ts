import { resolveRichTextHeights } from '../model/richtext-layout';
import type { ExcalidrawElement } from './types';

const SVG_PADDING = 32;

export interface SceneBounds {
  height: number;
  minX: number;
  minY: number;
  width: number;
}

export function computeSceneBounds(input: ExcalidrawElement[]): SceneBounds {
  const elements = resolveRichTextHeights(input);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    if (el.isDeleted) continue;
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.width);
    maxY = Math.max(maxY, el.y + el.height);
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, width: 100, height: 100 };
  return {
    minX: minX - SVG_PADDING,
    minY: minY - SVG_PADDING,
    width: maxX - minX + SVG_PADDING * 2,
    height: maxY - minY + SVG_PADDING * 2,
  };
}

export const DARK_SCENE_FILTER = 'invert(93%) hue-rotate(180deg)';

const LABEL_PAD = 4;
const LINE_PAD = 64;

export interface LabelCut {
  area: [number, number, number, number];
  hole: [number, number, number, number];
}

export function labelCuts(elements: readonly ExcalidrawElement[]): Map<string, LabelCut> {
  const lines = new Map(
    elements.filter((el) => el.type === 'arrow' || el.type === 'line').map((el) => [el.id, el]),
  );
  const cuts = new Map<string, LabelCut>();
  for (const el of elements) {
    if (el.type !== 'text' || !el.containerId || !el.text?.trim()) continue;
    const line = lines.get(el.containerId);
    if (!line) continue;
    const points = (line as { points?: [number, number][] }).points ?? [];
    const xs = [0, line.width, ...points.map(([x]) => x)];
    const ys = [0, line.height, ...points.map(([, y]) => y)];
    const left = line.x + Math.min(...xs) - LINE_PAD;
    const top = line.y + Math.min(...ys) - LINE_PAD;
    cuts.set(line.id, {
      area: [
        left,
        top,
        line.x + Math.max(...xs) + LINE_PAD - left,
        line.y + Math.max(...ys) + LINE_PAD - top,
      ],
      hole: [
        el.x - LABEL_PAD,
        el.y - LABEL_PAD,
        el.width + LABEL_PAD * 2,
        el.height + LABEL_PAD * 2,
      ],
    });
  }
  return cuts;
}
