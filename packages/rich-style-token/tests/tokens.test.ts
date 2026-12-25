import { describe, expect, it } from 'vitest';

import { cjkPunct } from '../src/cjk-punct-font';
import { withHostFallback } from '../src/host';
import { darkColors, fonts, lightArticleColors } from '../src/themes';
import { vars } from '../src/vars.css';

const legacyColorKeys = [
  'text',
  'textSecondary',
  'textTertiary',
  'textQuaternary',
  'bg',
  'bgSecondary',
  'bgTertiary',
  'fill',
  'fillSecondary',
  'fillTertiary',
  'fillQuaternary',
  'border',
  'borderSubtle',
  'accent',
  'accentLight',
  'link',
  'codeText',
  'codeBg',
  'codeHeaderBg',
  'hrBorder',
  'quoteBorder',
  'quoteBg',
  'alertInfo',
  'alertWarning',
  'alertTip',
  'alertCaution',
  'alertImportant',
] as const;

describe('token contract', () => {
  it('keeps every legacy color variable name', () => {
    for (const key of legacyColorKeys) {
      expect(vars.color[key]).toMatch(/^var\(--rc-[a-z-]+\)$/);
    }
    expect(vars.color.text).toBe('var(--rc-text)');
    expect(vars.color.accent).toBe('var(--rc-accent)');
    expect(vars.typography.fontFamily).toBe('var(--rc-font-family)');
    expect(vars.spacing.lg).toBe('var(--rc-space-lg)');
    expect(vars.layout.maxWidth).toBe('var(--rc-max-width)');
  });

  it('adds the ring token', () => {
    expect(vars.color.ring).toBe('var(--rc-ring)');
  });

  it('adds the elevated surface token', () => {
    expect(vars.color.bgElevated).toBe('var(--rc-bg-elevated)');
  });

  it('adds the scrim token for modal backdrops', () => {
    expect(vars.color.scrim).toBe('var(--rc-scrim)');
  });
});

describe('Quiet Ink values', () => {
  it('uses the D0 light palette', () => {
    expect(lightArticleColors.text).toBe('#171717');
    expect(lightArticleColors.border).toBe('#e5e5e5');
    expect(lightArticleColors.alertTip).toBe('#15803d');
    expect(lightArticleColors.fillSecondary).toMatch(/^rgb\(0 0 0 \/ /);
  });

  it('uses the D0 dark palette', () => {
    expect(darkColors.bg).toBe('#0a0a0a');
    expect(darkColors.textSecondary).toBe('#c4c4c4');
    expect(darkColors.border).toBe('#262626');
    expect(darkColors.fillSecondary).toMatch(/^rgb\(255 255 255 \/ /);
  });

  it('lifts floating surfaces in dark and keeps them white in light', () => {
    expect(lightArticleColors.bgElevated).toBe('#ffffff');
    expect(darkColors.bgElevated).toBe('#171717');
    expect(darkColors.ring).toBe('rgb(255 255 255 / 0.12)');
  });

  it('dims the page behind modals at .32 in light and .56 in dark', () => {
    expect(lightArticleColors.scrim).toBe('rgb(0 0 0 / 0.32)');
    expect(darkColors.scrim).toBe('rgb(0 0 0 / 0.56)');
  });
});

describe('withHostFallback', () => {
  it('routes each value through a --rc-host-* variable named after its contract var', () => {
    expect(withHostFallback(vars.color, { text: '#171717', textSecondary: '#404040' })).toEqual({
      text: 'var(--rc-host-text, #171717)',
      textSecondary: 'var(--rc-host-text-secondary, #404040)',
    });
  });

  it('covers font family tokens', () => {
    const result = withHostFallback(vars.typography, { fontFamilySans: fonts.fontFamilySans });
    expect(result.fontFamilySans).toBe(`var(--rc-host-font-family-sans, ${fonts.fontFamilySans})`);
  });
});

describe('typography baseline', () => {
  it('resets every inheritable text property a host body can leak', async () => {
    const { chromeTypography, contentTypography } = await import('../src/baseline');
    for (const rule of [chromeTypography, contentTypography]) {
      expect(rule).toMatchObject({
        letterSpacing: 'normal',
        wordSpacing: 'normal',
        fontFeatureSettings: 'normal',
        fontVariant: 'normal',
        fontStyle: 'normal',
        fontWeight: 400,
        textTransform: 'none',
        color: vars.color.text,
      });
    }
    expect(chromeTypography.fontFamily).toBe(vars.typography.fontFamilySans);
    expect(contentTypography.fontFamily).toBe(vars.typography.fontFamily);
  });
});

describe('code surface tokens', () => {
  it('keeps the code header on the same surface as the code body', () => {
    expect(lightArticleColors.codeHeaderBg).toBe(lightArticleColors.codeBg);
    expect(darkColors.codeHeaderBg).toBe(darkColors.codeBg);
  });
});

describe('chrome baseline size', () => {
  it('pins chrome to fixed px so neither portals nor variants change its size', async () => {
    const { chromeTypography } = await import('../src/baseline');
    expect(chromeTypography).toMatchObject({ fontSize: '14px', lineHeight: '20px' });
  });
});

describe('Latin and Chinese font stacks', () => {
  it('names the Latin and Chinese stacks as their own variables', () => {
    expect(vars.typography.fontFamilyLatin).toBe('var(--rc-font-latin)');
    expect(vars.typography.fontFamilyCjk).toBe('var(--rc-font-cjk)');
  });

  it('puts the Latin stack before the Chinese one, so English and digits keep their Latin face', () => {
    expect(fonts.fontFamilySans.startsWith('var(--rc-font-latin), var(--rc-font-cjk),')).toBe(true);
    expect(fonts.fontLatin).not.toMatch(/PingFang|YaHei|Hiragino|Noto Sans SC/);
    expect(fonts.fontCjk.startsWith('"PingFang SC"')).toBe(true);
  });
});

describe('Chinese punctuation face', () => {
  it('covers the marks a Latin font draws narrow', () => {
    expect(cjkPunct.family).toBe('RC CJK Punct');
    expect(cjkPunct.unicodeRange).toContain('U+201C-201D, U+2014, U+2026');
  });

  it('leaves the apostrophe and middle dot to the Latin font, since English text inside Chinese uses them', () => {
    expect(cjkPunct.unicodeRange).not.toMatch(/U\+2018|U\+2019|U\+00B7/);
  });

  it('also covers the full-width marks, so neighbouring punctuation shares one font and text-spacing-trim can squeeze it', () => {
    for (const range of [
      'U+3001-3002',
      'U+3008-3011',
      'U+FF01',
      'U+FF08-FF09',
      'U+FF0C',
      'U+FF1A-FF1B',
      'U+FF1F',
    ]) {
      expect(cjkPunct.unicodeRange).toContain(range);
    }
  });

  it('ships its glyphs as an inline woff2', () => {
    expect(atob(cjkPunct.base64).slice(0, 4)).toBe('wOF2');
  });
});
