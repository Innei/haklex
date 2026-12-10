import { vars } from '@haklex/rich-style-token/styles';
import { style } from '@vanilla-extract/css';

export const frame = style({ position: 'relative', touchAction: 'pan-y' });

export const axisBox = style({ overflow: 'hidden', scrollbarGutter: 'stable' });

export const axis = style({ cursor: 'col-resize', touchAction: 'pan-y' });

export const scroll = style({
  'overflowY': 'auto',
  'scrollbarGutter': 'stable',
  'borderTop': `1px solid ${vars.color.hrBorder}`,
  '@media': { print: { maxHeight: 'none !important', overflow: 'visible' } },
});

export const hint = style({ minHeight: 18, fontSize: 12, color: vars.color.textTertiary });

export const label = style({ fill: vars.color.textSecondary });

export const printMore = style({ marginTop: 6, fontSize: 12, color: vars.color.textTertiary });
