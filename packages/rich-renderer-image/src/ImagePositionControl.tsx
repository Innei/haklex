import type { ImageLayout } from '@haklex/rich-editor/nodes';
import { ActionButton, Popover, PopoverPanel, PopoverTrigger } from '@haklex/rich-editor-ui';
import { useAtom, useAtomValue } from 'jotai';
import type { LucideIcon } from 'lucide-react';
import {
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartVertical,
  ChevronDown,
  WrapText,
} from 'lucide-react';

import { layoutAtom, openPanelAtom } from './atoms';
import * as controls from './controls.css';
import type { ImageLabels } from './image-labels';
import { useImageHost } from './ImageHostContext';
import {
  formatImageSize,
  ImageWidthControl,
  useApplyImageSize,
  useImageDisplaySize,
} from './ImageWidthControl';
import { stopMouseDown } from './stop-mouse-down';
import { useImageActions } from './useImageActions';

interface LayoutOption {
  Icon: LucideIcon;
  label: keyof Pick<ImageLabels, 'center' | 'left' | 'right' | 'wrapLeft' | 'wrapRight'>;
  value: ImageLayout | undefined;
}

const LAYOUT_OPTIONS: LayoutOption[] = [
  { value: undefined, label: 'center', Icon: AlignCenterVertical },
  { value: 'align-left', label: 'left', Icon: AlignStartVertical },
  { value: 'align-right', label: 'right', Icon: AlignEndVertical },
  { value: 'float-left', label: 'wrapLeft', Icon: WrapText },
  { value: 'float-right', label: 'wrapRight', Icon: WrapText },
];

const LINES = (from: number, to: number, ys: number[]) =>
  ys.map((y) => (
    <i
      className={controls.miniLine}
      key={`${from}-${y}`}
      style={{ left: from, right: to, top: y }}
    />
  ));

/** A small picture of the result: where the image sits and how text runs past it. */
function Mini({ layout }: { layout: ImageLayout | undefined }) {
  const image = (style: React.CSSProperties) => <b className={controls.miniImage} style={style} />;
  switch (layout) {
    case 'align-left': {
      return (
        <span aria-hidden className={controls.mini}>
          {image({ left: 2, width: 24, top: 6, height: 16 })}
          {LINES(2, 2, [26, 31])}
        </span>
      );
    }
    case 'align-right': {
      return (
        <span aria-hidden className={controls.mini}>
          {image({ right: 2, width: 24, top: 6, height: 16 })}
          {LINES(2, 2, [26, 31])}
        </span>
      );
    }
    case 'float-left': {
      return (
        <span aria-hidden className={controls.mini}>
          {image({ left: 2, width: 18, top: 4, height: 16 })}
          {LINES(24, 2, [5, 10, 15, 20])}
          {LINES(2, 2, [26, 31])}
        </span>
      );
    }
    case 'float-right': {
      return (
        <span aria-hidden className={controls.mini}>
          {image({ right: 2, width: 18, top: 4, height: 16 })}
          {LINES(2, 24, [5, 10, 15, 20])}
          {LINES(2, 2, [26, 31])}
        </span>
      );
    }
    default: {
      return (
        <span aria-hidden className={controls.mini}>
          {image({ left: 10, right: 10, top: 6, height: 16 })}
          {LINES(2, 2, [26, 31])}
        </span>
      );
    }
  }
}

export function ImagePositionControl() {
  const { labels, onAction } = useImageHost();
  const [panel, setPanel] = useAtom(openPanelAtom);
  const layout = useAtomValue(layoutAtom);
  const size = useImageDisplaySize();
  const applySize = useApplyImageSize();
  const { handleSetLayout } = useImageActions();
  const current = LAYOUT_OPTIONS.find((option) => option.value === layout) ?? LAYOUT_OPTIONS[0]!;
  const open = panel === 'position';

  return (
    <Popover open={open} onOpenChange={(next) => setPanel(next ? 'position' : null)}>
      <PopoverTrigger
        render={
          <ActionButton
            aria-label={`${labels.position}: ${labels[current.label]}, ${formatImageSize(size, labels)}`}
            className={controls.triggerButton}
            size="md"
            onMouseDown={stopMouseDown}
          >
            <current.Icon className={controls.triggerIcon} />
            <span>{formatImageSize(size, labels)}</span>
            <ChevronDown className={controls.chevron} />
          </ActionButton>
        }
      />
      <PopoverPanel className={controls.panel} side="bottom" size="lg">
        <div className={controls.panelSection}>
          <span className={controls.panelLabel}>{labels.position}</span>
          <div aria-label={labels.position} className={controls.tiles} role="group">
            {LAYOUT_OPTIONS.map((option) => (
              <button
                aria-pressed={layout === option.value}
                className={controls.tile}
                key={option.label}
                type="button"
                onMouseDown={stopMouseDown}
                onClick={() => {
                  if (layout === option.value) return;
                  handleSetLayout(option.value);
                  onAction?.('position', 'toolbar');
                }}
              >
                <Mini layout={option.value} />
                {labels[option.label]}
              </button>
            ))}
          </div>
        </div>
        <div className={controls.panelRule} />
        <ImageWidthControl
          labels={labels}
          size={size}
          onChange={(next, merge) => {
            applySize(next, merge);
            if (!merge) onAction?.('width', 'toolbar');
          }}
        />
      </PopoverPanel>
    </Popover>
  );
}
