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
