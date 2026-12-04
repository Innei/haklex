import type { TextLevel } from '@haklex/rich-style-token/styles';

import * as css from './styles.css';

export type ActionButtonVariant = 'ghost' | 'solid' | 'outline' | 'accent';

export function getActionButtonClassName(options?: {
  variant?: ActionButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  level?: TextLevel;
}) {
  const { level, ...recipe } = options ?? {};
  const levelClass = level ? ` ${css.levelTone[level]}` : '';
  return `${css.actionButton(recipe)} ${css.semanticClassNames.actionButton}${levelClass}`;
}
