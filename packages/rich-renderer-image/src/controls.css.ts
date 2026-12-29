import { chromeRadius, chromeText, vars } from '@haklex/rich-style-token/styles';
import { globalStyle, keyframes, style } from '@vanilla-extract/css';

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

export const overlay = style({
  position: 'absolute',
  inset: 0,
  zIndex: 15,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 10,
  padding: 16,
  textAlign: 'center',
  backgroundColor: `color-mix(in srgb, ${vars.color.bg} 55%, transparent)`,
});

export const overlayActions = style({ display: 'inline-flex', gap: 8 });

export const chip = style({
  ...chromeText.label,
  fontWeight: 500,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  maxWidth: '100%',
  padding: '6px 12px',
  borderRadius: 999,
  color: vars.color.text,
  backgroundColor: vars.color.bgElevated,
  boxShadow: `0 0 0 1px ${vars.color.borderSubtle}`,
});

export const chipError = style({ color: vars.color.alertCaution });

export const chipIcon = style({ width: 14, height: 14, flexShrink: 0 });

const spinning = keyframes({ to: { transform: 'rotate(360deg)' } });

export const spin = style({
  'width': 14,
  'height': 14,
  'flexShrink': 0,
  'animation': `${spinning} 0.9s linear infinite`,
  '@media': { '(prefers-reduced-motion: reduce)': { animation: 'none' } },
});

export const percent = style({
  fontVariantNumeric: 'tabular-nums',
  color: vars.color.textSecondary,
});

export const bar = style({
  width: 180,
  height: 4,
  borderRadius: 2,
  overflow: 'hidden',
  backgroundColor: vars.color.fill,
});

export const barFill = style({
  display: 'block',
  height: '100%',
  backgroundColor: vars.color.accent,
});

export const anchor = style({ position: 'absolute', left: 0, bottom: 0, width: 1, height: 1 });

export const replaceWrap = style({ position: 'relative', display: 'inline-flex' });

export const linkRow = style({ display: 'flex', gap: 6, alignItems: 'center' });

export const fileGrid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: 6,
  maxHeight: 260,
  overflowY: 'auto',
});

export const fileButton = style({
  all: 'unset',
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  padding: 4,
  borderRadius: chromeRadius.md,
  cursor: 'pointer',
  minWidth: 0,
  selectors: {
    '&:hover': { backgroundColor: vars.color.fillTertiary },
    '&:focus-visible': { outline: `2px solid ${vars.color.accent}`, outlineOffset: 1 },
  },
});

export const fileThumb = style({
  width: '100%',
  aspectRatio: '4 / 3',
  objectFit: 'cover',
  borderRadius: chromeRadius.sm,
  backgroundColor: vars.color.fill,
});

export const fileName = style({
  ...chromeText.label,
  fontWeight: 400,
  color: vars.color.textSecondary,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const dropOverlay = style({
  border: `2px dashed ${vars.color.accent}`,
  borderRadius: chromeRadius.md,
  backgroundColor: `color-mix(in srgb, ${vars.color.accent} 14%, transparent)`,
  pointerEvents: 'none',
});

export const broken = style({
  position: 'absolute',
  inset: 0,
  zIndex: 12,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 10,
  padding: 16,
  minHeight: 160,
  textAlign: 'center',
  color: vars.color.textSecondary,
  backgroundColor: vars.color.fillQuaternary,
  borderRadius: chromeRadius.md,
});

export const brokenIcon = style({ width: 22, height: 22 });

export const brokenText = style({
  ...chromeText.control,
  maxWidth: '100%',
  overflowWrap: 'anywhere',
  color: vars.color.text,
});

globalStyle('.rr-image-frame[data-broken]', { minHeight: 160, width: '100%' });
