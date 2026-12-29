import { chromeRadius, chromeText, vars } from '@haklex/rich-style-token/styles';
import { style } from '@vanilla-extract/css';

export const triggerButton = style({
  gap: 4,
  padding: '0 6px 0 8px',
  fontVariantNumeric: 'tabular-nums',
});

export const triggerIcon = style({ width: 16, height: 16, color: vars.color.textSecondary });

export const chevron = style({ width: 14, height: 14, color: vars.color.textTertiary });

export const altMissingDot = style({
  width: 6,
  height: 6,
  borderRadius: '50%',
  backgroundColor: vars.color.alertWarning,
});

export const panel = style({ zIndex: 30, padding: 6 });

export const panelSection = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  padding: '6px 8px',
});

export const panelLabel = style({ ...chromeText.label, color: vars.color.textSecondary });

export const panelHint = style({
  ...chromeText.label,
  fontWeight: 400,
  color: vars.color.textTertiary,
  padding: '4px 8px 2px',
});

export const panelRule = style({
  height: 1,
  margin: '6px 4px',
  backgroundColor: vars.color.borderSubtle,
});

export const tiles = style({ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 4 });

export const tile = style({
  all: 'unset',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
  padding: '8px 2px',
  borderRadius: chromeRadius.md,
  cursor: 'pointer',
  color: vars.color.textSecondary,
  ...chromeText.label,
  fontWeight: 400,
  whiteSpace: 'nowrap',
  selectors: {
    '&:hover': { backgroundColor: vars.color.fillTertiary },
    '&:focus-visible': { outline: `2px solid ${vars.color.accent}`, outlineOffset: 1 },
    '&[aria-pressed="true"]': { backgroundColor: vars.color.accentLight, color: vars.color.accent },
  },
});

export const mini = style({ position: 'relative', width: 44, height: 34 });

export const miniImage = style({
  position: 'absolute',
  backgroundColor: 'currentColor',
  opacity: 0.8,
  borderRadius: 2,
});

export const miniLine = style({
  position: 'absolute',
  height: 3,
  borderRadius: 2,
  backgroundColor: 'currentColor',
  opacity: 0.35,
});

export const menuHint = style({
  ...chromeText.label,
  fontWeight: 400,
  maxWidth: 260,
  padding: '6px 8px 4px',
  color: vars.color.textTertiary,
  whiteSpace: 'normal',
});

export const menuMeta = style({
  marginLeft: 'auto',
  paddingLeft: 12,
  ...chromeText.label,
  fontWeight: 400,
  color: vars.color.textTertiary,
  maxWidth: 140,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
