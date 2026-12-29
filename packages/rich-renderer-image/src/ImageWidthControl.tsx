import type { ImageDisplaySize } from '@haklex/rich-editor/nodes';
import {
  $isImageNode,
  computeImageDisplayPixels,
  convertImageDisplaySize,
  resolveImageDisplaySize,
  sanitizeImageDisplayWidth,
  sanitizeImageFixedPx,
} from '@haklex/rich-editor/nodes';
import { SegmentedControl, TextInput } from '@haklex/rich-editor-ui';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useAtomValue, useStore } from 'jotai';
import { $getNearestNodeFromDOMNode, HISTORY_MERGE_TAG } from 'lexical';
import type { CSSProperties } from 'react';
import { useCallback, useId, useMemo, useState } from 'react';

import {
  displayWidthAtom,
  fixedHeightAtom,
  fixedWidthAtom,
  heightAtom,
  layoutAtom,
  widthAtom,
  wrapperRefAtom,
} from './atoms';
import * as controls from './controls.css';
import type { ImageLabels } from './image-labels';
import { applyImageSizePreview, readImageDisplayContext } from './image-metrics';
import * as styles from './styles.css';

const SIZE_PRESETS = [25, 50, 75, 100] as const;
const SIZE_MIN = 10;
const SIZE_MAX = 100;
const SNAP_THRESHOLD = 3;

type WidthMode = 'auto' | 'percent' | 'px';

function snapToPreset(value: number): number {
  for (const preset of SIZE_PRESETS) {
    if (Math.abs(value - preset) <= SNAP_THRESHOLD) return preset;
  }
  return value;
}

export function formatImageSize(size: ImageDisplaySize, labels: ImageLabels): string {
  switch (size.mode) {
    case 'percent': {
      return `${size.value}%`;
    }
    case 'fixed-width':
    case 'fixed-height': {
      return `${size.px}px`;
    }
    default: {
      return labels.widthAuto;
    }
  }
}

export function useImageDisplaySize(): ImageDisplaySize {
  const displayWidth = useAtomValue(displayWidthAtom);
  const fixedWidth = useAtomValue(fixedWidthAtom);
  const fixedHeight = useAtomValue(fixedHeightAtom);
  return useMemo(
    () => resolveImageDisplaySize({ displayWidth, fixedWidth, fixedHeight }),
    [displayWidth, fixedWidth, fixedHeight],
  );
}

/** Writes a display size to the image; `merge` folds keystrokes of one typed value into one undo step. */
export function useApplyImageSize() {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  return useCallback(
    (size: ImageDisplaySize, merge = false) => {
      const wrapper = store.get(wrapperRefAtom).current;
      if (!wrapper) return;
      editor.update(
        () => {
          const node = $getNearestNodeFromDOMNode(wrapper);
          if ($isImageNode(node)) node.applyDisplaySize(size);
        },
        { tag: merge ? [HISTORY_MERGE_TAG, 'skip-scroll-into-view'] : 'skip-scroll-into-view' },
      );
    },
    [editor, store],
  );
}

interface ImageWidthControlProps {
  labels: ImageLabels;
  onChange: (size: ImageDisplaySize, merge?: boolean) => void;
  size: ImageDisplaySize;
}

export function ImageWidthControl({ labels, size, onChange }: ImageWidthControlProps) {
  const id = useId();
  const store = useStore();
  const intrinsicWidth = useAtomValue(widthAtom);
  const intrinsicHeight = useAtomValue(heightAtom);
  const [dragValue, setDragValue] = useState<number | null>(null);
  const [pxDraft, setPxDraft] = useState<string | null>(null);

  const [prevSize, setPrevSize] = useState(size);
  if (prevSize !== size) {
    setPrevSize(size);
    setDragValue(null);
    setPxDraft(null);
  }

  const readContext = () =>
    readImageDisplayContext(store.get(wrapperRefAtom).current, intrinsicWidth, intrinsicHeight);

  const mode: WidthMode =
    size.mode === 'auto' ? 'auto' : size.mode === 'percent' ? 'percent' : 'px';

  const switchMode = (to: WidthMode) => {
    if (to === mode) return;
    if (to === 'auto') {
      onChange({ mode: 'auto' });
      return;
    }
    const ctx = readContext();
    if (to === 'percent') {
      onChange(
        ctx ? convertImageDisplaySize(size, 'percent', ctx) : { mode: 'percent', value: 100 },
      );
      return;
    }
    if (ctx) {
      onChange(convertImageDisplaySize(size, 'fixed-width', ctx));
      return;
    }
    const px = sanitizeImageFixedPx(intrinsicWidth);
    if (px) onChange({ mode: 'fixed-width', px });
  };

  const preview = (next: ImageDisplaySize) => {
    const wrapper = store.get(wrapperRefAtom).current;
    if (wrapper) applyImageSizePreview(wrapper, store.get(layoutAtom), next);
  };

  const committedPercent = (() => {
    if (size.mode === 'percent') return size.value;
    const ctx = readContext();
    if (!ctx) return undefined;
    const { widthPx } = computeImageDisplayPixels(size, ctx);
    return widthPx ? sanitizeImageDisplayWidth((widthPx / ctx.containerWidth) * 100) : undefined;
  })();

  const percent = dragValue ?? committedPercent ?? SIZE_MAX;
  const fill = `${((percent - SIZE_MIN) / (SIZE_MAX - SIZE_MIN)) * 100}%`;

  const commitSlider = () => {
    if (dragValue === null || dragValue === committedPercent) return;
    onChange({ mode: 'percent', value: dragValue });
  };

  const fixedPx = size.mode === 'fixed-width' || size.mode === 'fixed-height' ? size.px : undefined;

  return (
    <div className={controls.panelSection}>
      <span className={controls.panelLabel} id={`${id}-label`}>
        {labels.width}
      </span>
      <div aria-labelledby={`${id}-label`} className={styles.widthRow} role="group">
        <SegmentedControl
          value={mode}
          items={[
            { value: 'auto', label: labels.widthAuto },
            { value: 'percent', label: '%' },
            { value: 'px', label: 'px' },
          ]}
          onChange={switchMode}
        />
        {mode === 'percent' && (
          <>
            <input
              aria-label={labels.widthPercent}
              className={styles.sizeSlider}
              max={SIZE_MAX}
              min={SIZE_MIN}
              step={1}
              style={{ '--fill': fill } as CSSProperties}
              type="range"
              value={percent}
              onBlur={commitSlider}
              onKeyUp={commitSlider}
              onPointerUp={commitSlider}
              onChange={(event) => {
                const next = snapToPreset(Number(event.target.value));
                setDragValue(next);
                preview({ mode: 'percent', value: next });
              }}
            />
            <span className={styles.widthReadout}>{`${percent}%`}</span>
          </>
        )}
        {mode === 'px' && (
          <span className={styles.pxField}>
            <TextInput
              aria-label={size.mode === 'fixed-height' ? labels.heightPx : labels.widthPx}
              autoComplete="off"
              inputMode="numeric"
              invalid={pxDraft !== null && sanitizeImageFixedPx(Number(pxDraft)) === undefined}
              spellCheck={false}
              value={pxDraft ?? String(fixedPx ?? '')}
              onChange={(event) => {
                setPxDraft(event.target.value);
                const px = sanitizeImageFixedPx(Number(event.target.value));
                if (px && (size.mode === 'fixed-width' || size.mode === 'fixed-height')) {
                  onChange({ mode: size.mode, px }, true);
                }
              }}
            />
            <span className={styles.pxSuffix}>px</span>
          </span>
        )}
        {mode === 'auto' && <span className={styles.widthHint}>{labels.widthNatural}</span>}
      </div>
    </div>
  );
}
