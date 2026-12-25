import { globalFontFace } from '@vanilla-extract/css';

import { cjkPunct } from './cjk-punct-font';

// Placed first in the stack only under :lang(zh) (see rich-editor's content
// styles), so Chinese text gets full-width quotes while English keeps its own.
globalFontFace(`"${cjkPunct.family}"`, {
  src: `url(data:font/woff2;base64,${cjkPunct.base64}) format('woff2')`,
  unicodeRange: cjkPunct.unicodeRange,
  fontWeight: '100 900',
  fontStyle: 'normal',
  fontDisplay: 'swap',
});

export const cjkPunctFamily = `"${cjkPunct.family}"`;
