import fc from 'fast-check';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { RichRenderer } from '../src';

const text = (value: string) => ({
  detail: 0,
  format: 0,
  mode: 'normal',
  style: '',
  text: value,
  type: 'text',
  version: 1,
});
const element = (type: string, children: unknown[], extra: Record<string, unknown> = {}) => ({
  children,
  direction: null,
  format: '',
  indent: 0,
  type,
  version: 1,
  ...extra,
});

const titleArb = fc.constantFrom('Intro', 'Intro', 'Setup', 'Usage', 'Intro 2', '安装');
const quoteArb = fc.constantFrom('“Quoted”', '"plain', 'no marks', '「引用」', "'single'");

function render(children: unknown[]): string {
  return renderToString(<RichRenderer value={{ root: element('root', children) } as never} />);
}

describe('static renderer', () => {
  it('gives every heading a distinct id', () => {
    fc.assert(
      fc.property(fc.array(titleArb, { minLength: 1, maxLength: 8 }), (titles) => {
        const html = render(
          titles.map((title) => element('heading', [text(title)], { tag: 'h2' })),
        );
        const ids = [...html.matchAll(/<h2[^>]* id="([^"]+)"/g)].map((match) => match[1]);
        expect(ids).toHaveLength(titles.length);
        expect(new Set(ids).size).toBe(ids.length);
      }),
      { numRuns: 60 },
    );
  });

  it('decides the closing quote mark per quote', () => {
    const closes = /["'»’”›」』＂＇]$/;
    fc.assert(
      fc.property(fc.array(quoteArb, { minLength: 1, maxLength: 5 }), (quotes) => {
        const html = render(quotes.map((quote) => element('quote', [text(quote)])));
        const blocks = [...html.matchAll(/<blockquote[^>]*>/g)].map((match) => match[0]);
        expect(blocks).toHaveLength(quotes.length);
        blocks.forEach((tag, index) => {
          expect(tag.includes('data-no-close-quote')).toBe(closes.test(quotes[index]!));
        });
      }),
      { numRuns: 60 },
    );
  });

  it('renders every word of nested lists', () => {
    const wordArb = fc.stringMatching(/^[a-z]{1,6}$/);
    fc.assert(
      fc.property(fc.array(wordArb, { minLength: 1, maxLength: 4 }), wordArb, (outer, inner) => {
        const nested = element('list', [element('listitem', [text(inner)], { value: 1 })], {
          listType: 'bullet',
          start: 1,
          tag: 'ul',
        });
        const items = outer.map((word, index) =>
          element('listitem', index === 0 ? [text(word), nested] : [text(word)], {
            value: index + 1,
          }),
        );
        const html = render([element('list', items, { listType: 'bullet', start: 1, tag: 'ul' })]);
        for (const word of [...outer, inner]) expect(html).toContain(word);
        expect((html.match(/<ul/g) ?? []).length).toBe(2);
      }),
      { numRuns: 60 },
    );
  });
});
