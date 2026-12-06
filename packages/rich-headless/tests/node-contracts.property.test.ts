import { createHeadlessEditor } from '@lexical/headless';
import fc from 'fast-check';
import { TextNode } from 'lexical';
import { describe, expect, it } from 'vitest';

import {
  $toMarkdown,
  AgentDiffNode,
  AlertQuoteNode,
  allHeadlessNodes,
  BannerNode,
  ChartNode,
  ChatNode,
  CodeBlockNode,
  CodeSnippetNode,
  CommentNode,
  DetailsNode,
  DynamicNode,
  EmbedNode,
  ExcalidrawNode,
  FileNode,
  FootnoteNode,
  FootnoteSectionNode,
  GalleryNode,
  GridContainerNode,
  ImageNode,
  KaTeXBlockNode,
  KaTeXInlineNode,
  LinkCardNode,
  MentionNode,
  MermaidNode,
  NestedDocNode,
  PollNode,
  RichQuoteNode,
  RubyNode,
  sanitizeSerializedState,
  SpoilerNode,
  StepsNode,
  TagNode,
  VideoNode,
} from '../src';

function wrapDoc(children: unknown[]) {
  return {
    root: {
      type: 'root',
      children,
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
    },
  };
}

function makeText(text: string, format = 0) {
  return {
    type: 'text',
    text,
    format,
    detail: 0,
    mode: 'normal',
    style: '',
    version: 1,
  };
}

function makeParagraph(children: unknown[]) {
  return {
    type: 'paragraph',
    children,
    direction: 'ltr',
    format: '',
    indent: 0,
    textFormat: 0,
    textStyle: '',
    version: 1,
  };
}

function parseAndExport(stateObj: unknown) {
  const editor = createHeadlessEditor({
    nodes: allHeadlessNodes,
    onError: (e) => {
      throw e;
    },
  });
  const state = editor.parseEditorState(JSON.stringify(stateObj));
  editor.setEditorState(state);
  return {
    json: state.toJSON() as any,
    markdown: state.read(() => $toMarkdown()),
  };
}

const blockIdArb = fc.stringMatching(/^[a-z][\da-z_-]{1,12}$/);
const safeWordArb = fc.stringMatching(/^[a-zA-Z0-9]{1,16}$/);

describe('rich-headless property-based node contracts', () => {
  it('enforces isInline() contract for all custom headless nodes', () => {
    const blockDecorators = [
      ImageNode,
      VideoNode,
      FileNode,
      LinkCardNode,
      KaTeXBlockNode,
      MermaidNode,
      CodeBlockNode,
      FootnoteSectionNode,
      EmbedNode,
      CodeSnippetNode,
      GalleryNode,
      ExcalidrawNode,
      ChartNode,
      DynamicNode,
      PollNode,
      ChatNode,
      BannerNode,
      AlertQuoteNode,
      NestedDocNode,
      GridContainerNode,
      StepsNode,
      AgentDiffNode,
    ];
    for (const Klass of blockDecorators) {
      expect((Klass as any).prototype.isInline()).toBe(false);
    }

    const inlineNodes = [SpoilerNode, RubyNode, KaTeXInlineNode, MentionNode, FootnoteNode];
    for (const Klass of inlineNodes) {
      expect((Klass as any).prototype.isInline()).toBe(true);
    }

    expect(Object.prototype.isPrototypeOf.call(TextNode, TagNode)).toBe(true);
    expect(Object.prototype.isPrototypeOf.call(TextNode, CommentNode)).toBe(true);
    expect((DetailsNode as any).prototype.isInline()).toBe(false);
    expect((RichQuoteNode as any).prototype.isInline()).toBe(false);
  });

  it('preserves $: { blockId } and node-specific fields (including B19 & B34) across all headless nodes', () => {
    fc.assert(
      fc.property(
        blockIdArb,
        safeWordArb,
        fc.integer({ min: 0, max: 15 }),
        fc.constantFrom('normal', 'token', 'segmented'),
        fc.constantFrom('#ff0000', '#00aa88', null),
        (id, token, fmt, mode, color) => {
          const nested = wrapDoc([makeParagraph([makeText(token)])]);
          const blocks = [
            {
              type: 'image',
              src: `https://x.test/${token}.png`,
              altText: token,
              width: 640,
              height: 480,
              version: 1,
            },
            {
              type: 'video',
              src: `https://x.test/${token}.mp4`,
              poster: 'p.jpg',
              width: 1280,
              height: 720,
              version: 1,
            },
            {
              type: 'file',
              src: `https://x.test/${token}.pdf`,
              name: `${token}.pdf`,
              size: 42,
              display: 'block',
              version: 1,
            },
            { type: 'link-card', url: `https://x.test/${token}`, title: token, version: 1 },
            { type: 'katex-block', equation: `${token}^2`, version: 1 },
            { type: 'mermaid', diagram: `graph LR; A-->${token}`, version: 1 },
            { type: 'code-block', code: `const ${token} = 1`, language: 'ts', version: 1 },
            { type: 'footnote-section', definitions: { '1': token }, version: 1 },
            { type: 'embed', url: `https://x.test/${token}`, source: 'youtube', version: 1 },
            {
              type: 'code-snippet',
              files: [{ filename: `${token}.ts`, code: '1', language: 'ts' }],
              version: 1,
            },
            {
              type: 'gallery',
              images: [{ src: `/${token}.jpg`, alt: token }],
              layout: 'grid',
              aspect: '16:9',
              fit: 'contain',
              version: 1,
            },
            { type: 'excalidraw', snapshot: `{"id":"${token}"}`, version: 1 },
            { type: 'chart', spec: `{"title":"${token}"}`, version: 1 },
            {
              type: 'dynamic',
              url: `https://x.test/${token}.mjs`,
              props: { key: token },
              initialHeight: 400,
              version: 1,
            },
            {
              type: 'poll',
              pollId: `p_${token}`,
              question: token,
              options: [{ id: 'o1', label: token }],
              mode: 'single',
              version: 1,
            },
            {
              type: 'chat',
              variant: 'user-agent',
              participants: [{ id: 'u1', kind: 'user', name: token }],
              messages: [{ id: 'm1', participantId: 'u1', content: token }],
              version: 1,
            },
            { type: 'banner', bannerType: 'tip', content: nested, version: 1 },
            { type: 'alert-quote', alertType: 'warning', content: nested, version: 1 },
            { type: 'nested-doc', content: nested, version: 1 },
            { type: 'grid-container', cols: 2, gap: '16px', cells: [nested], version: 1 },
            { type: 'steps', steps: [{ id: 's1', title: token, content: nested }], version: 1 },
            {
              type: 'agent-diff',
              batchId: `b_${token}`,
              diffEntryId: `d_${token}`,
              opType: 'replace',
              originalNode: null,
              proposedNode: null,
              version: 1,
            },
            {
              type: 'details',
              summary: token,
              open: true,
              children: [makeParagraph([makeText(token)])],
              direction: 'ltr',
              format: '',
              indent: 0,
              version: 1,
            },
            {
              type: 'rich-quote',
              attribution: token,
              children: [makeParagraph([makeText(token)])],
              direction: 'ltr',
              format: '',
              indent: 0,
              version: 1,
            },
          ].map((n, idx) => ({ ...n, $: { blockId: `${id}_${idx}` } }));

          const inlinePara = {
            ...makeParagraph([
              {
                type: 'katex-inline',
                equation: `${token}_i`,
                color,
                $: { blockId: `${id}_ki` },
                version: 1,
              },
              {
                type: 'mention',
                platform: 'github',
                handle: token,
                displayName: token,
                $: { blockId: `${id}_m` },
                version: 1,
              },
              { type: 'footnote', identifier: '1', $: { blockId: `${id}_fn` }, version: 1 },
              {
                type: 'tag',
                text: token,
                format: fmt,
                detail: 0,
                mode,
                style: 'color:red',
                $: { blockId: `${id}_tag` },
                version: 1,
              },
              {
                type: 'comment',
                text: token,
                format: fmt,
                detail: 0,
                mode,
                style: 'font-style:italic',
                $: { blockId: `${id}_cmt` },
                version: 1,
              },
              {
                type: 'spoiler',
                children: [makeText(token)],
                direction: 'ltr',
                format: '',
                indent: 0,
                $: { blockId: `${id}_sp` },
                version: 1,
              },
              {
                type: 'ruby',
                reading: token,
                children: [makeText(token)],
                direction: 'ltr',
                format: '',
                indent: 0,
                $: { blockId: `${id}_rb` },
                version: 1,
              },
            ]),
            $: { blockId: `${id}_p` },
          };

          const { json, markdown } = parseAndExport(wrapDoc([...blocks, inlinePara]));
          expect(typeof markdown).toBe('string');

          for (let i = 0; i < blocks.length; i++) {
            expect(json.root.children[i].type).toBe(blocks[i].type);
            expect(json.root.children[i].$).toEqual({ blockId: `${id}_${i}` });
          }

          const inlineOut = json.root.children.at(-1).children;
          expect(inlineOut[0].color).toBe(color);
          expect(inlineOut[0].$).toEqual({ blockId: `${id}_ki` });
          expect(inlineOut[3]).toMatchObject({
            type: 'tag',
            text: token,
            format: fmt,
            mode,
            style: 'color:red',
            $: { blockId: `${id}_tag` },
          });
          expect(inlineOut[4]).toMatchObject({
            type: 'comment',
            text: token,
            format: fmt,
            mode,
            style: 'font-style:italic',
            $: { blockId: `${id}_cmt` },
          });
          const agentDiffOut = json.root.children.find((n: any) => n.type === 'agent-diff');
          expect(agentDiffOut).toMatchObject({
            type: 'agent-diff',
            batchId: `b_${token}`,
            diffEntryId: `d_${token}`,
            opType: 'replace',
          });
        },
      ),
      { numRuns: 40 },
    );
  });

  it('B17: sanitizeSerializedState is idempotent, recurses into nested states, and always produces parseable state', () => {
    const unknownInlineArb = fc.oneof(
      safeWordArb.map((t) => makeText(t)),
      fc.constant({ type: 'linebreak', version: 1 }),
      fc.constant({
        type: 'tab',
        detail: 0,
        format: 0,
        mode: 'normal',
        style: '',
        text: '\t',
        version: 1,
      }),
      safeWordArb.map((t) => ({ type: 'katex-inline', equation: t, version: 1 })),
      safeWordArb.map((t) => ({ type: 'mention', platform: 'github', handle: t, version: 1 })),
      safeWordArb.map((t) => ({
        type: 'tag',
        text: t,
        format: 0,
        detail: 0,
        mode: 'normal',
        style: '',
        version: 1,
      })),
    );

    const unknownBlockArb = fc.oneof(
      safeWordArb.map((name) => ({ type: `unknown-leaf-${name}`, payload: 1, version: 1 })),
      fc
        .tuple(safeWordArb, fc.array(unknownInlineArb, { minLength: 1, maxLength: 4 }))
        .map(([name, children]) => ({ type: `unknown-wrap-${name}`, children, version: 1 })),
      safeWordArb.map((t) => makeParagraph([makeText(t)])),
      fc
        .tuple(
          fc.constantFrom('banner', 'alert-quote', 'nested-doc'),
          safeWordArb,
          fc.array(unknownInlineArb, { minLength: 1, maxLength: 2 }),
        )
        .map(([containerType, name, inlines]) => {
          const content = wrapDoc([
            { type: `nested-leaf-${name}`, version: 1 },
            { type: `nested-wrap-${name}`, children: inlines, version: 1 },
          ]);
          if (containerType === 'banner') {
            return { type: 'banner', bannerType: 'note', content, version: 1 };
          }
          if (containerType === 'alert-quote') {
            return { type: 'alert-quote', alertType: 'tip', content, version: 1 };
          }
          return { type: 'nested-doc', content, version: 1 };
        }),
      safeWordArb.map((name) => ({
        type: 'grid-container',
        cols: 2,
        gap: '16px',
        cells: [
          wrapDoc([{ type: `grid-unknown-${name}`, children: [makeText(name)], version: 1 }]),
        ],
        version: 1,
      })),
      safeWordArb.map((name) => ({
        type: 'steps',
        steps: [
          {
            id: 's1',
            title: name,
            content: wrapDoc([{ type: `step-unknown-${name}`, version: 1 }]),
          },
        ],
        version: 1,
      })),
    );

    fc.assert(
      fc.property(fc.array(unknownBlockArb, { minLength: 1, maxLength: 6 }), (children) => {
        const raw = wrapDoc(children);
        const firstUnknowns: string[] = [];
        const sanitized1 = sanitizeSerializedState(raw, {
          nodes: allHeadlessNodes,
          onUnknown: (t) => firstUnknowns.push(t),
        });

        const { markdown } = parseAndExport(sanitized1);
        expect(typeof markdown).toBe('string');

        const secondUnknowns: string[] = [];
        const sanitized2 = sanitizeSerializedState(sanitized1, {
          nodes: allHeadlessNodes,
          onUnknown: (t) => secondUnknowns.push(t),
        });
        expect(sanitized2).toEqual(sanitized1);
        expect(secondUnknowns).toEqual([]);
      }),
      { numRuns: 80 },
    );
  });

  it('B15, B16, B18: $toMarkdown preserves KaTeXBlock, inline runs in nested states, dynamic, file, and rich-quote attribution', () => {
    fc.assert(
      fc.property(
        safeWordArb,
        fc.array(safeWordArb, { minLength: 2, maxLength: 5 }),
        safeWordArb,
        (eq, words, author) => {
          const inlineSentence = words.join(' ');
          const nestedContent = wrapDoc([
            makeParagraph(
              words.flatMap((w, i) =>
                i === 0 ? [makeText(w, i % 2)] : [makeText(' ', 0), makeText(w, i % 2)],
              ),
            ),
          ]);

          const doc = wrapDoc([
            { type: 'katex-block', equation: eq, version: 1 },
            { type: 'banner', bannerType: 'note', content: nestedContent, version: 1 },
            { type: 'alert-quote', alertType: 'tip', content: nestedContent, version: 1 },
            { type: 'nested-doc', content: nestedContent, version: 1 },
            { type: 'grid-container', cols: 2, gap: '16px', cells: [nestedContent], version: 1 },
            {
              type: 'steps',
              steps: [{ id: 's1', title: 'S1', content: nestedContent }],
              version: 1,
            },
            {
              type: 'dynamic',
              url: `https://example.com/${eq}.mjs`,
              props: { k: eq },
              initialHeight: 320,
              version: 1,
            },
            {
              type: 'file',
              src: `https://example.com/${eq}.pdf`,
              name: `${eq}.pdf`,
              size: 100,
              display: 'block',
              version: 1,
            },
            {
              type: 'rich-quote',
              attribution: author,
              children: [makeParagraph([makeText(inlineSentence)])],
              direction: 'ltr',
              format: '',
              indent: 0,
              version: 1,
            },
          ]);

          const { markdown } = parseAndExport(doc);

          expect(markdown).toContain(`$$\n${eq}\n$$`);
          expect(markdown).toContain(`::: note\n${inlineSentence}\n:::`);
          expect(markdown).toContain(`> [!TIP]\n> ${inlineSentence}`);
          expect(markdown).toContain(`<nested-doc>\n${inlineSentence}\n</nested-doc>`);
          expect(markdown).toContain(`::: cell\n${inlineSentence}\n:::`);
          expect(markdown).toContain(`::: step{title="S1"}\n${inlineSentence}\n:::`);
          expect(markdown).toContain(
            `<dynamic url="https://example.com/${eq}.mjs" initial-height=320>`,
          );
          expect(markdown).toContain(`[${eq}.pdf](https://example.com/${eq}.pdf)`);
          expect(markdown).toContain(`> ${inlineSentence}\n> — ${author}`);
        },
      ),
      { numRuns: 50 },
    );
  });
});
