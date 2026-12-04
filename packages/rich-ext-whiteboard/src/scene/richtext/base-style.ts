import type { CSSProperties } from 'react';

import { RICHTEXT_TEXT_COLOR } from '../../model/richtext';
import { HAND_FONT_STACK } from '../fonts';

export const RICHTEXT_BASE_STYLE: CSSProperties = {
  color: RICHTEXT_TEXT_COLOR,
  fontFamily: HAND_FONT_STACK,
  overflowWrap: 'break-word',
  whiteSpace: 'pre-wrap',
};
