import { describe, expect, it } from 'vitest';

import {
  BACKGROUND_PRESETS,
  TEXT_PRESETS,
} from '../../rich-editor-ui/src/components/color-picker/presets';
import { createDefaultRegistry } from '../src/default-registry';
import { deserializeFromXml } from '../src/deserializer';
import { serializeToXml } from '../src/serializer';
import { BACKGROUND_COLORS, TEXT_COLORS } from '../src/text-color';

const registry = createDefaultRegistry();
const red = 'color-mix(in oklab, #ef4444 75%, var(--rc-text, #171717))';
const blue = 'color-mix(in oklab, #3b82f6 75%, var(--rc-text, #171717))';
const amberBg = 'color-mix(in oklab, #f59e0b 18%, transparent)';

const text = (value: string, style = '', format = 0) => ({
  type: 'text',
  text: value,
  format,
  detail: 0,
  mode: 'normal',
  style,
  version: 1,
});

const paragraph = (...children: unknown[]) =>
  ({
    root: {
      type: 'root',
      version: 1,
      direction: null,
      format: '',
      indent: 0,
      children: [
        {
          type: 'paragraph',
          version: 1,
          direction: null,
          format: '',
          indent: 0,
          $: { blockId: 'p1' },
          children,
        },
      ],
    },
  }) as never;

const xmlOf = (...children: unknown[]) =>
  serializeToXml(paragraph(...children), registry, { compact: true });

const textsOf = (xml: string) => {
  const out: { text: string; style: string; format: number }[] = [];
  const walk = (nodes: any[]) => {
    for (const node of nodes) {
      if (node.type === 'text')
        out.push({ text: node.text, style: node.style, format: node.format });
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk((deserializeFromXml(`<doc>${xml}</doc>`, registry).root as any).children);
  return out;
};

describe('text color', () => {
  it('writes an editor preset by its name and reads it back to the same style', () => {
    const xml = xmlOf(text('plain '), text('warn', `color: ${red};`));
    expect(xml).toBe('<doc><p id="p1">plain <span color="red">warn</span></p></doc>');
    expect(textsOf(xml)).toEqual([
      { text: 'plain ', style: '', format: 0 },
      { text: 'warn', style: `color: ${red};`, format: 0 },
    ]);
  });

  it('carries a background preset and a custom colour together', () => {
    const xml = xmlOf(text('x', `color: #3b82f6;background-color: ${amberBg};`));
    expect(xml).toBe('<doc><p id="p1"><span color="#3b82f6" bg="amber">x</span></p></doc>');
    expect(textsOf(xml)[0]!.style).toBe(`color: #3b82f6;background-color: ${amberBg};`);
  });

  it('puts adjacent runs of one colour under one span, formats inside it', () => {
    const xml = xmlOf(text('a', `color: ${red};`), text('b', `color: ${red};`, 1), text('c'));
    expect(xml).toBe('<doc><p id="p1"><span color="red">a<b>b</b></span>c</p></doc>');
    expect(textsOf(xml)).toEqual([
      { text: 'a', style: `color: ${red};`, format: 0 },
      { text: 'b', style: `color: ${red};`, format: 1 },
      { text: 'c', style: '', format: 0 },
    ]);
  });

  it('reads a span written by an agent, inner colour winning and reaching into a link', () => {
    const texts = textsOf(
      '<p id="p1"><span color="red">a<span color="blue">b</span><a href="https://x.dev">c</a></span><b><span bg="amber">d</span></b></p>',
    );
    expect(texts).toEqual([
      { text: 'a', style: `color: ${red};`, format: 0 },
      { text: 'b', style: `color: ${blue};`, format: 0 },
      { text: 'c', style: `color: ${red};`, format: 0 },
      { text: 'd', style: `background-color: ${amberBg};`, format: 1 },
    ]);
  });

  it('drops a value that is not a preset name or a colour, keeping the text', () => {
    const texts = textsOf(
      '<p id="p1"><span color="banana">a</span><span color="red;background:url(x)">b</span><span>c</span></p>',
    );
    expect(texts.map((t) => t.style)).toEqual(['', '', '']);
    expect(texts.map((t) => t.text).join('')).toBe('abc');
  });

  it('names every preset the editor stores, byte for byte', () => {
    for (const preset of TEXT_PRESETS)
      expect(TEXT_COLORS[preset.name.toLowerCase()]).toBe(preset.value);
    for (const preset of BACKGROUND_PRESETS)
      expect(BACKGROUND_COLORS[preset.name.toLowerCase()]).toBe(preset.value);
    expect(Object.keys(TEXT_COLORS)).toHaveLength(TEXT_PRESETS.length);
  });
});
