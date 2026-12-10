import { vars } from '@haklex/rich-style-token/styles';
import { style } from '@vanilla-extract/css';

export const frame = style({ position: 'relative', touchAction: 'pan-y' });

export const axis = style({ cursor: 'col-resize', touchAction: 'none' });

export const scroll = style({
  'overflowY': 'auto',
  'overscrollBehaviorY': 'contain',
  'borderTop': `1px solid ${vars.color.hrBorder}`,
  '@media': { print: { maxHeight: 'none !important', overflow: 'visible' } },
});

export const hint = style({ minHeight: 18, fontSize: 12, color: vars.color.textTertiary });

export const label = style({ fill: vars.color.textSecondary });

export const printMore = style({ marginTop: 6, fontSize: 12, color: vars.color.textTertiary });
