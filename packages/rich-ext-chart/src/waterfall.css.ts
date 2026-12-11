import { vars } from '@haklex/rich-style-token/styles';
import { style } from '@vanilla-extract/css';

const FADE = 24;

export const frame = style({ position: 'relative', touchAction: 'pan-y' });

export const axisBox = style({ overflow: 'hidden', scrollbarGutter: 'stable' });

export const axis = style({ cursor: 'col-resize', touchAction: 'pan-y' });

export const scroll = style({
  'overflowY': 'auto',
  'scrollbarGutter': 'stable',
  'borderTop': `1px solid ${vars.color.hrBorder}`,
  'selectors': {
    '&[data-fade="bottom"]': {
      maskImage: `linear-gradient(to bottom, #000 calc(100% - ${FADE}px), transparent)`,
    },
    '&[data-fade="top"]': {
      maskImage: `linear-gradient(to top, #000 calc(100% - ${FADE}px), transparent)`,
    },
    '&[data-fade="both"]': {
      maskImage: `linear-gradient(transparent, #000 ${FADE}px, #000 calc(100% - ${FADE}px), transparent)`,
    },
  },
  '@media': { print: { maxHeight: 'none !important', overflow: 'visible', maskImage: 'none' } },
});

export const hint = style({
  'display': 'flex',
  'alignItems': 'center',
  'gap': 8,
  'height': 18,
  'boxSizing': 'border-box',
  'fontSize': 12,
  'lineHeight': '18px',
  'whiteSpace': 'nowrap',
  'fontVariantNumeric': 'tabular-nums',
  'color': vars.color.textTertiary,
  '@media': { print: { visibility: 'hidden' } },
});

export const idleHint = style({
  '@media': {
    '(hover: hover)': { opacity: 0 },
    '(hover: hover) and (prefers-reduced-motion: no-preference)': {
      transition: 'opacity 160ms ease',
    },
  },
  'selectors': { [`${frame}:hover &`]: { opacity: 1 } },
});

export const pointerHint = style({ '@media': { '(hover: none)': { display: 'none' } } });

export const touchHint = style({ '@media': { '(hover: hover)': { display: 'none' } } });

export const reset = style({
  padding: 0,
  border: 'none',
  background: 'none',
  font: 'inherit',
  color: vars.color.textSecondary,
  cursor: 'pointer',
  textDecoration: 'underline',
  textDecorationColor: vars.color.hrBorder,
  textUnderlineOffset: 3,
  selectors: {
    '&:hover': { color: vars.color.text, textDecorationColor: 'currentColor' },
    '&:focus-visible': {
      outline: `2px solid ${vars.color.accent}`,
      outlineOffset: 2,
      borderRadius: 2,
    },
  },
});

export const label = style({
  fill: vars.color.textSecondary,
  selectors: { '&[data-hot]': { fill: vars.color.text } },
});

export const printMore = style({ marginTop: 6, fontSize: 12, color: vars.color.textTertiary });
