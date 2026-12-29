// Text and background colour on inline text: `<span color="red" bg="amber">`. Lexical keeps them in a
// text node's inline `style`; the editor's colour picker stores each preset as the CSS below, so a
// preset round-trips by its name and a custom colour by its value.

const HUES: [name: string, base: string][] = [
  ['gray', '#737373'],
  ['red', '#ef4444'],
  ['orange', '#f97316'],
  ['amber', '#f59e0b'],
  ['green', '#22c55e'],
  ['teal', '#14b8a6'],
  ['blue', '#3b82f6'],
  ['indigo', '#6366f1'],
  ['purple', '#a855f7'],
  ['pink', '#ec4899'],
];

// Byte-identical to the presets of @haklex/rich-editor-ui's colour picker (a test holds them equal).
export const TEXT_COLORS: Record<string, string> = Object.fromEntries(
  HUES.map(([name, base]) => [name, `color-mix(in oklab, ${base} 75%, var(--rc-text, #171717))`]),
);
export const BACKGROUND_COLORS: Record<string, string> = Object.fromEntries(
  HUES.map(([name, base]) => [name, `color-mix(in oklab, ${base} 18%, transparent)`]),
);

export interface ColorAttrs {
  bg?: string;
  color?: string;
}

const FUNCTION = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
// Nothing that could end the declaration or open another: no ; : { } quotes, angle brackets or escapes.
const SAFE = /^[\w#(),.%\s/+-]+$/;

/** A colour value that may go into an inline style: a hex colour or a CSS colour function. */
function isColorLiteral(value: string): boolean {
  if (!SAFE.test(value)) return false;
  return /^#[\da-f]{3,8}$/i.test(value) || FUNCTION.test(value);
}

function declarations(style: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of (style ?? '').split(';')) {
    const at = part.indexOf(':');
    if (at < 0) continue;
    const name = part.slice(0, at).trim().toLowerCase();
    const value = part.slice(at + 1).trim();
    if (name && value) out.set(name, value);
  }
  return out;
}

function nameOf(value: string, palette: Record<string, string>): string | undefined {
  for (const [name, stored] of Object.entries(palette)) if (stored === value) return name;
  if (isColorLiteral(value)) return value;
  return undefined;
}

function valueOf(
  attr: string | null | undefined,
  palette: Record<string, string>,
): string | undefined {
  const value = attr?.trim();
  if (!value) return undefined;
  return palette[value.toLowerCase()] ?? (isColorLiteral(value) ? value : undefined);
}

/** The colour attributes a text node's inline style carries; other declarations are not written. */
export function colorAttrsOf(style: string | undefined): ColorAttrs {
  const found = declarations(style);
  const color = found.get('color');
  const bg = found.get('background-color');
  const attrs: ColorAttrs = {};
  const colorName = color ? nameOf(color, TEXT_COLORS) : undefined;
  const bgName = bg ? nameOf(bg, BACKGROUND_COLORS) : undefined;
  if (colorName) attrs.color = colorName;
  if (bgName) attrs.bg = bgName;
  return attrs;
}

/** The declarations a `<span>`'s attributes stand for; an unknown name or unsafe value adds none. */
export function colorDeclarations(color: string | null, bg: string | null): Map<string, string> {
  const out = new Map<string, string>();
  const text = valueOf(color, TEXT_COLORS);
  const background = valueOf(bg, BACKGROUND_COLORS);
  if (text) out.set('color', text);
  if (background) out.set('background-color', background);
  return out;
}

/** Adds the outer span's declarations a style does not set itself (the inner span wins). */
export function withOuterColor(style: string | undefined, outer: Map<string, string>): string {
  const own = declarations(style);
  const merged = new Map(own);
  for (const [name, value] of outer) if (!own.has(name)) merged.set(name, value);
  // Lexical's getCSSFromStyleObject form, so a style the editor wrote reads back unchanged.
  let css = '';
  for (const [name, value] of merged) css += `${name}: ${value};`;
  return css;
}

export const colorKey = (attrs: ColorAttrs) => `${attrs.color ?? ''}\n${attrs.bg ?? ''}`;
