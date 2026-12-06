import fc from 'fast-check';
import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';
import { describe, expect, it } from 'vitest';

import { createDefaultRegistry } from '../src/default-registry';
import { deserializeFromXml } from '../src/deserializer';
import { serializeToXml } from '../src/serializer';

const registry = createDefaultRegistry();

function wrapDoc(children: SerializedLexicalNode[]): SerializedEditorState {
  return {
    root: {
      type: 'root',
      children,
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
    },
  } as SerializedEditorState;
}

function makeText(text: string, format = 0): SerializedLexicalNode {
  return {
    type: 'text',
    text,
    format,
    detail: 0,
    mode: 'normal',
    style: '',
    version: 1,
  } as any;
}

function makeParagraph(children: SerializedLexicalNode[], blockId?: string): SerializedLexicalNode {
  return {
    type: 'paragraph',
    ...(blockId ? { $: { blockId } } : {}),
    children,
    direction: 'ltr',
    format: '',
    indent: 0,
    textFormat: 0,
    textStyle: '',
    version: 1,
  } as any;
}

// Non-empty strings without lone surrogates or carriage-return normalization artifacts
// (HTML5 parsers normalize \r\n and \r to \n per spec).
const safeTextArb = fc
  .string({ minLength: 1, maxLength: 40 })
  .map((s) => s.replaceAll('\r', '\n'))
  .filter((s) => s.length > 0 && !s.includes('\0'));

const safeAttrArb = fc
  .string({ minLength: 1, maxLength: 30 })
  .map((s) => s.replaceAll(/[\0\r\n]/g, ' '))
  .filter((s) => s.trim().length > 0);

const blockIdArb = fc.stringMatching(/^[a-z][\da-z_-]{1,10}$/);

const formatBitmaskArb = fc.integer({ min: 0, max: 255 });

const cdataSpecialArb = fc.oneof(
  safeTextArb,
  fc.constant('a > b && c < d'),
  fc.constant('x[y[0]]>1'),
  fc.constant(']]]]><![CDATA[>'),
  fc.constant(']]>]]><dynamic /></chart>'),
  fc
    .tuple(safeTextArb, fc.constantFrom(']]>', '>', '<', ']]]]>', '<![CDATA['), safeTextArb)
    .map(([a, sep, b]) => `${a}${sep}${b}`),
);

describe('rich-litexml property-based roundtrip invariants', () => {
  it('B1: CDATA payloads with > and ]]> roundtrip verbatim across chart, excalidraw, and dynamic', () => {
    fc.assert(
      fc.property(cdataSpecialArb, fc.boolean(), (payload, compact) => {
        const dynamicDoc = wrapDoc([
          {
            type: 'dynamic',
            url: 'https://example.com/widget.mjs',
            props: { expr: payload, nested: [payload] },
            initialHeight: 320,
            version: 1,
          } as any,
        ]);
        const xml1 = serializeToXml(dynamicDoc, registry, { compact });
        const doc2 = deserializeFromXml(xml1, registry);
        const xml2 = serializeToXml(doc2, registry, { compact });
        expect(doc2).toEqual(dynamicDoc);
        expect(xml2).toBe(xml1);

        // Chart trims spec on read, so test non-whitespace-bounded payload
        const chartSpec = `{"v":${JSON.stringify(payload)}}`;
        const chartDoc = wrapDoc([{ type: 'chart', spec: chartSpec, version: 1 } as any]);
        const cXml1 = serializeToXml(chartDoc, registry, { compact });
        const cDoc2 = deserializeFromXml(cXml1, registry);
        expect((cDoc2.root.children[0] as any).spec).toBe(chartSpec);
        expect(serializeToXml(cDoc2, registry, { compact })).toBe(cXml1);

        const exSnap = JSON.stringify({ elements: [{ text: payload }] });
        const exDoc = wrapDoc([{ type: 'excalidraw', snapshot: exSnap, version: 1 } as any]);
        const eXml1 = serializeToXml(exDoc, registry, { compact });
        const eDoc2 = deserializeFromXml(eXml1, registry);
        expect((eDoc2.root.children[0] as any).snapshot).toBe(exSnap);
        expect(serializeToXml(eDoc2, registry, { compact })).toBe(eXml1);
      }),
      { numRuns: 100 },
    );
  });

  it('B2: ordered list start, video dimensions, and tablecell headerState/colSpan/rowSpan roundtrip', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }),
        fc.integer({ min: 100, max: 3840 }),
        fc.integer({ min: 100, max: 2160 }),
        fc.constantFrom(0, 1, 2, 3),
        fc.integer({ min: 1, max: 4 }),
        fc.integer({ min: 1, max: 4 }),
        fc.boolean(),
        (start, width, height, headerState, colSpan, rowSpan, compact) => {
          const cell: Record<string, unknown> = {
            type: 'tablecell',
            headerState,
            ...(colSpan > 1 ? { colSpan } : {}),
            ...(rowSpan > 1 ? { rowSpan } : {}),
            children: [makeParagraph([makeText('cell')])],
            direction: 'ltr',
            format: '',
            indent: 0,
            version: 1,
          };
          const doc = wrapDoc([
            {
              type: 'list',
              listType: 'number',
              tag: 'ol',
              start,
              children: [
                {
                  type: 'listitem',
                  children: [makeText('item')],
                  direction: 'ltr',
                  format: '',
                  indent: 0,
                  textFormat: 0,
                  textStyle: '',
                  value: 1,
                  version: 1,
                },
              ],
              direction: 'ltr',
              format: '',
              indent: 0,
              version: 1,
            } as any,
            {
              type: 'video',
              src: 'https://example.com/v.mp4',
              poster: 'https://example.com/p.jpg',
              width,
              height,
              version: 1,
            } as any,
            {
              type: 'table',
              children: [
                {
                  type: 'tablerow',
                  children: [cell],
                  direction: 'ltr',
                  format: '',
                  indent: 0,
                  version: 1,
                },
              ],
              direction: 'ltr',
              format: '',
              indent: 0,
              version: 1,
            } as any,
          ]);

          const xml1 = serializeToXml(doc, registry, { compact });
          const doc2 = deserializeFromXml(xml1, registry);
          const xml2 = serializeToXml(doc2, registry, { compact });
          expect(doc2).toEqual(doc);
          expect(xml2).toBe(xml1);
        },
      ),
      { numRuns: 80 },
    );
  });

  it('B3: format tags wrapping <a>, <spoiler>, and <ruby> preserve inherited format bits', () => {
    const formatTags: Array<[string, number]> = [
      ['b', 1],
      ['i', 2],
      ['s', 4],
      ['u', 8],
      ['code', 16],
      ['mark', 128],
    ];
    fc.assert(
      fc.property(
        fc.subarray(formatTags, { minLength: 1, maxLength: 3 }),
        fc.constantFrom('link', 'spoiler', 'ruby'),
        safeAttrArb,
        (tags, containerKind, label) => {
          const expectedMask = tags.reduce((acc, [, bit]) => acc | bit, 0);
          const escaped = label
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;');
          const inner =
            containerKind === 'link'
              ? `<a href="https://example.com">${escaped}</a>`
              : containerKind === 'spoiler'
                ? `<spoiler>${escaped}</spoiler>`
                : `<ruby rt="kanji">${escaped}</ruby>`;
          const wrapped = tags.reduceRight((acc, [t]) => `<${t}>${acc}</${t}>`, inner);
          const doc = deserializeFromXml(`<doc><p>${wrapped}</p></doc>`, registry);
          const container = (doc.root.children[0] as any).children[0];
          expect(container.type).toBe(containerKind);
          expect(container.children[0].text).toBe(label);
          expect(container.children[0].format).toBe(expectedMask);

          const xml1 = serializeToXml(doc, registry, { compact: true });
          const doc2 = deserializeFromXml(xml1, registry);
          expect(doc2).toEqual(doc);
          expect(serializeToXml(doc2, registry, { compact: true })).toBe(xml1);
        },
      ),
      { numRuns: 80 },
    );
  });

  it('B4 & 274bc445: nested list items preserve intentional leading spaces and never gain blank lines', () => {
    const leadingSpacesArb = fc
      .tuple(
        fc.stringMatching(/^ {0,6}$/),
        fc.stringMatching(/^[a-zA-Z0-9\u4E00-\u9FFF][a-zA-Z0-9\u4E00-\u9FFF ]{0,15}$/),
      )
      .map(([sp, body]) => `${sp}${body.trimEnd()}`);

    fc.assert(
      fc.property(leadingSpacesArb, fc.boolean(), (text, compact) => {
        const doc = wrapDoc([
          {
            type: 'list',
            listType: 'bullet',
            tag: 'ul',
            start: 1,
            children: [
              {
                type: 'listitem',
                children: [
                  makeText(text),
                  {
                    type: 'list',
                    listType: 'bullet',
                    tag: 'ul',
                    start: 1,
                    children: [
                      {
                        type: 'listitem',
                        children: [makeText('child')],
                        direction: 'ltr',
                        format: '',
                        indent: 0,
                        textFormat: 0,
                        textStyle: '',
                        value: 1,
                        version: 1,
                      },
                    ],
                    direction: 'ltr',
                    format: '',
                    indent: 0,
                    version: 1,
                  },
                ],
                direction: 'ltr',
                format: '',
                indent: 0,
                textFormat: 0,
                textStyle: '',
                value: 1,
                version: 1,
              },
            ],
            direction: 'ltr',
            format: '',
            indent: 0,
            version: 1,
          } as any,
        ]);

        const xml1 = serializeToXml(doc, registry, { compact });
        const doc2 = deserializeFromXml(xml1, registry);
        const xml2 = serializeToXml(doc2, registry, { compact });
        const xml3 = serializeToXml(deserializeFromXml(xml2, registry), registry, { compact });
        expect((doc2.root.children[0] as any).children[0].children[0].text).toBe(text);
        expect(xml2).toBe(xml1);
        expect(xml3).toBe(xml1);
      }),
      { numRuns: 80 },
    );
  });

  it('B5: fallback <node> preserves extra $ metadata and version, and never throws on malformed JSON', () => {
    fc.assert(
      fc.property(
        blockIdArb,
        fc.integer({ min: 1, max: 10 }),
        fc.integer({ min: 0, max: 999 }),
        safeAttrArb,
        (id, version, customMeta, foo) => {
          const node = {
            type: 'future-custom-node',
            $: { blockId: id, customMeta },
            foo,
            version,
          };
          const doc = wrapDoc([node as any]);
          const xml1 = serializeToXml(doc, registry);
          const doc2 = deserializeFromXml(xml1, registry);
          expect(doc2.root.children[0]).toEqual(node);
          expect(serializeToXml(doc2, registry)).toBe(xml1);
        },
      ),
      { numRuns: 60 },
    );

    fc.assert(
      fc.property(safeAttrArb, (garbage) => {
        const escaped = garbage
          .replaceAll('&', '&amp;')
          .replaceAll('"', '&quot;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;');
        const state = deserializeFromXml(
          `<doc><node type="broken" data="{${escaped}" /></doc>`,
          registry,
        );
        expect(state.root.children).toHaveLength(1);
        expect(state.root.children[0].type).toBe('broken');
      }),
      { numRuns: 50 },
    );
  });

  it('B6, 25805a88, 6171049c, d6bd9f10: text runs with empty nodes, formats, spaces, and XML entities are idempotent', () => {
    const runArb = fc.array(
      fc.record({
        text: fc.oneof(fc.constant(''), fc.constant(' '), fc.constant('<tag>&"\''), safeTextArb),
        format: formatBitmaskArb,
      }),
      { minLength: 1, maxLength: 8 },
    );

    fc.assert(
      fc.property(runArb, fc.boolean(), (runs, compact) => {
        const doc = wrapDoc([makeParagraph(runs.map((r) => makeText(r.text, r.format)))]);
        const xml1 = serializeToXml(doc, registry, { compact });
        const doc2 = deserializeFromXml(xml1, registry);
        const xml2 = serializeToXml(doc2, registry, { compact });
        const doc3 = deserializeFromXml(xml2, registry);

        expect(xml2).toBe(xml1);
        expect(doc3).toEqual(doc2);
        const origChars = runs.map((r) => r.text).join('');
        const roundtripChars = ((doc2.root.children[0] as any).children ?? [])
          .map((c: any) => c.text)
          .join('');
        expect(roundtripChars).toBe(origChars);
      }),
      { numRuns: 100 },
    );
  });

  it('B6: mention without displayName does not synthesize displayName from handle', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('github', 'twitter', 'x'),
        fc.stringMatching(/^[a-z][\da-z_-]{1,12}$/),
        fc.option(safeAttrArb, { nil: undefined }),
        (platform, handle, displayName) => {
          const normalizedDisplay = displayName === handle ? undefined : displayName;
          const doc = wrapDoc([
            makeParagraph([
              {
                type: 'mention',
                platform,
                handle,
                displayName: normalizedDisplay,
                version: 1,
              } as any,
            ]),
          ]);
          const xml1 = serializeToXml(doc, registry);
          const doc2 = deserializeFromXml(xml1, registry);
          expect((doc2.root.children[0] as any).children[0].displayName).toBe(normalizedDisplay);
          expect(serializeToXml(doc2, registry)).toBe(xml1);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('55905b5f & 15b1419b & 9183607d & d0476a6d: self-closing blocks, rich-quote identity, gallery defaults, remote excalidraw, and legacy code', () => {
    fc.assert(
      fc.property(
        blockIdArb,
        fc.option(safeAttrArb, { nil: null }),
        fc.constantFrom('auto', '1:1', '16:9'),
        fc.constantFrom('cover', 'contain'),
        fc.boolean(),
        (id, attribution, aspect, fit, compact) => {
          const doc = wrapDoc([
            {
              type: 'link-card',
              $: { blockId: `${id}a` },
              url: 'https://example.com/?a=1&b=2',
              title: 'a > b',
              version: 1,
            } as any,
            {
              type: 'rich-quote',
              $: { blockId: `${id}b` },
              attribution,
              children: [makeParagraph([makeText('quoted')])],
              direction: 'ltr',
              format: '',
              indent: 0,
              textFormat: 0,
              textStyle: '',
              version: 1,
            } as any,
            {
              type: 'gallery',
              $: { blockId: `${id}c` },
              images: [{ src: '/a.jpg', alt: 'A' }],
              layout: 'grid',
              aspect,
              fit,
              version: 1,
            } as any,
            {
              type: 'excalidraw',
              $: { blockId: `${id}d` },
              snapshot: 'https://cdn.example.com/scene.excalidraw',
              version: 1,
            } as any,
            makeParagraph([
              makeText('after '),
              { type: 'linebreak', version: 1 } as any,
              makeText('break'),
            ]),
          ]);

          const xml1 = serializeToXml(doc, registry, { compact });
          const doc2 = deserializeFromXml(xml1, registry);
          const xml2 = serializeToXml(doc2, registry, { compact });
          expect(doc2.root.children).toHaveLength(5);
          expect((doc2.root.children[1] as any).type).toBe('rich-quote');
          expect((doc2.root.children[1] as any).attribution).toBe(attribution);
          expect((doc2.root.children[3] as any).snapshot).toBe(
            'https://cdn.example.com/scene.excalidraw',
          );
          expect(xml2).toBe(xml1);
        },
      ),
      { numRuns: 60 },
    );

    const legacyCodeDoc = wrapDoc([
      {
        type: 'code',
        $: { blockId: 'leg1' },
        language: 'ts',
        children: [
          { type: 'code-highlight', text: 'const a = 1', version: 1 },
          { type: 'linebreak', version: 1 },
          { type: 'code-highlight', text: 'const b = 2', version: 1 },
        ],
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      } as any,
    ]);
    const xml1 = serializeToXml(legacyCodeDoc, registry);
    const parsed = deserializeFromXml(xml1, registry);
    expect((parsed.root.children[0] as any).type).toBe('code-block');
    expect((parsed.root.children[0] as any).language).toBe('ts');
    expect((parsed.root.children[0] as any).code).toBe('const a = 1\nconst b = 2');
    expect(serializeToXml(parsed, registry)).toBe(xml1);
  });
});
