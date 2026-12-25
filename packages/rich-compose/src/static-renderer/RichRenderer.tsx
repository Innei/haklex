import {
  allNodes,
  ColorSchemeProvider,
  editorTheme,
  FootnoteDefinitionsProvider,
  getVariantClass,
  NestedContentRendererProvider,
  normalizeSerializedEditorState,
  RendererConfigProvider,
  useOptionalNestedContentRenderer,
} from '@haklex/rich-editor/static';
import { PortalThemeProvider } from '@haklex/rich-style-token';
import { createHeadlessEditor } from '@lexical/headless';
import type { LexicalEditor, SerializedEditorState } from 'lexical';
import { $getRoot, $isElementNode } from 'lexical';
import { Fragment, type ReactNode, useMemo } from 'react';

import type { RendererVirtualizationOptions } from '../virtualization/plugin';
import { VirtualizationSurface } from '../virtualization/VirtualizationSurface';
import { claimSlug, textToSlug } from './engine/renderBuiltinNode';
import { groupRendererBlocks } from './flow';
import { preprocessFootnotes } from './preprocess/footnote';
import type { EditorConfig, RenderOptions } from './render-tree';
import { renderTree } from './render-tree';
import type { RendererDocument, RendererRow, RendererSurfaceProps } from './surface';
import type { RichRendererProps } from './types';

function createRendererDocument(
  value: SerializedEditorState,
  nodes: any[],
  options: RenderOptions,
  noteLead: boolean,
): {
  document: RendererDocument;
  footnoteData: ReturnType<typeof preprocessFootnotes>;
  renderNestedContent: (state: SerializedEditorState) => ReactNode;
} {
  const editor = createHeadlessEditor({
    nodes,
    theme: editorTheme,
    editable: false,
    onError: (error: Error) => {
      console.error('[RichRenderer]', error);
    },
  });

  const editorConfig: EditorConfig = { namespace: 'ssr', theme: editorTheme };
  const normalizedValue = normalizeSerializedEditorState(value);

  const editorState = editor.parseEditorState(normalizedValue);
  editor.setEditorState(editorState);

  const footnoteData = preprocessFootnotes(normalizedValue);

  const rawRootChildren = (normalizedValue as any).root?.children as any[] | undefined;

  const headingIds = new Map<string, string>();
  const headingRows = new Map<string, number>();
  const paths = new Map<string, string>();
  const children = editorState.read(() => {
    const counts = new Map<string, number>();
    const walk = (node: any, row: number, path: string) => {
      paths.set(node.getKey(), path);
      if (node.getType() === 'heading') {
        const slug = claimSlug(textToSlug(node.getTextContent()), counts);
        headingIds.set(node.getKey(), slug);
        if (slug) headingRows.set(slug, row);
      }
      if ($isElementNode(node))
        node.getChildren().forEach((child, index) => walk(child, row, `${path}.${index}`));
    };
    const children = $getRoot().getChildren();
    children.forEach((node, index) => walk(node, index, `${index}:0`));
    return children;
  });
  const used = new Set<string>();
  const blocks = children.map((node, index) => {
    const data = rawRootChildren?.[index] ?? { type: node.getType(), version: 1 };
    let id = data.$?.blockId ?? `renderer-${index}`;
    while (used.has(id)) id = `${id}:${index}`;
    used.add(id);
    return {
      id,
      data,
      index,
      pool: `${data.type}:${data.type === 'dynamic' ? data.url : (data.tag ?? '')}`,
    };
  });
  const groups = groupRendererBlocks(
    blocks.map((block) => block.data),
    noteLead,
  );
  const rowByBlock = new Map<number, number>();
  const rows: RendererRow[] = groups.map((indices, index) => {
    const members = indices.map((i) => {
      rowByBlock.set(i, index);
      return blocks[i];
    });
    const first = members[0];
    return {
      blocks: members,
      id: first.id,
      data:
        members.length === 1
          ? first.data
          : { type: 'flow-group', version: 1, children: members.map((block) => block.data) },
      pool: members.length === 1 ? first.pool : 'flow-group',
    };
  });
  for (const [slug, index] of headingRows) headingRows.set(slug, rowByBlock.get(index)!);
  const render = (index: number, slot?: number) =>
    editorState.read(() => {
      const row = rows[index];
      return row ? (
        <Fragment key={slot === undefined ? row.id : `recycler-${slot}`}>
          {row.blocks.map((block, position) =>
            renderTree(
              children[block.index],
              editor,
              editorConfig,
              new Map(),
              slot === undefined ? `ssr-${block.index}` : `recycler-${slot}-${position}`,
              rawRootChildren?.[block.index]?.$?.blockId,
              { ...options, headingIds, recycleKeys: slot !== undefined },
            ),
          )}
        </Fragment>
      ) : null;
    });
  let fullContent: ReactNode;
  const document: RendererDocument = {
    editor,
    rows,
    headingRows,
    render,
    renderAll: () => (fullContent ??= <>{rows.map((_, index) => render(index))}</>),
    nodePath: (key) => (key ? (paths.get(key) ?? key) : '0'),
  };

  const nestedEditorPool: LexicalEditor[] = [];
  const nestedEditorConfig: EditorConfig = {
    namespace: 'ssr-nested',
    theme: editorTheme,
  };
  const renderNestedContent = (state: SerializedEditorState): ReactNode => {
    const nestedEditor =
      nestedEditorPool.pop() ??
      createHeadlessEditor({
        nodes,
        theme: editorTheme,
        editable: false,
        onError: (error: Error) => {
          console.error('[RichRenderer:nested]', error);
        },
      });
    try {
      const normalizedState = normalizeSerializedEditorState(state);
      const nestedState = nestedEditor.parseEditorState(normalizedState);
      nestedEditor.setEditorState(nestedState);
      let nested: ReactNode = null;
      const nestedRawChildren = (normalizedState as any).root?.children as any[] | undefined;
      nestedState.read(() => {
        const root = $getRoot();
        const headingSlugs = new Map<string, number>();
        const ch = root
          .getChildren()
          .map((child: any, i: number) =>
            renderTree(
              child,
              nestedEditor,
              nestedEditorConfig,
              headingSlugs,
              `nested-${i}`,
              nestedRawChildren?.[i]?.$?.blockId,
              options,
            ),
          );
        nested = <>{ch}</>;
      });
      return nested;
    } finally {
      nestedEditorPool.push(nestedEditor);
    }
  };

  return { document, footnoteData, renderNestedContent };
}

function FullSurface({ document }: RendererSurfaceProps) {
  return document.renderAll();
}

export function RichRenderer({
  value,
  variant = 'article',
  theme,
  lang,
  className,
  style,
  as: Component = 'div',
  nested = false,
  rendererConfig,
  extraNodes,
  builtinNodeOverrides,
  blockAnchor,
  surface,
  virtualization,
}: RichRendererProps) {
  const variantClass = getVariantClass(variant);

  const outerRenderNestedContent = useOptionalNestedContentRenderer();

  const { document, footnoteData, renderNestedContent } = useMemo(() => {
    const nodes = extraNodes ? [...allNodes, ...extraNodes] : allNodes;
    return createRendererDocument(
      value,
      nodes,
      { blockAnchor, builtinNodeOverrides },
      variant === 'note',
    );
  }, [blockAnchor, builtinNodeOverrides, extraNodes, value, variant]);

  const { scrollContainer, overscan, estimateBlockHeight, preserveCapacity } =
    typeof virtualization === 'object' ? virtualization : {};
  const enabled = !!virtualization;
  const disabled = virtualization === false;
  const virtualizationOptions = useMemo<RendererVirtualizationOptions | null>(
    () => (enabled ? { scrollContainer, overscan, estimateBlockHeight, preserveCapacity } : null),
    [enabled, scrollContainer, overscan, estimateBlockHeight, preserveCapacity],
  );
  const CustomSurface = surface ?? FullSurface;
  let content: ReactNode;
  if (disabled) content = <FullSurface document={document} />;
  else if (virtualizationOptions)
    content = <VirtualizationSurface document={document} options={virtualizationOptions} />;
  else content = <CustomSurface document={document} />;

  const classes = ['rich-content', variantClass, className].filter(Boolean).join(' ');
  const hostProps =
    typeof Component === 'string'
      ? {
          'suppressHydrationWarning': true,
          'className': classes,
          'data-rich-nested': nested ? 'true' : undefined,
          'data-theme': theme,
          'lang': lang,
        }
      : {};

  const nextTheme = theme ?? 'light';

  return (
    <PortalThemeProvider className={variantClass} theme={nextTheme}>
      <ColorSchemeProvider colorScheme={nextTheme}>
        <RendererConfigProvider config={rendererConfig} mode="renderer" variant={variant}>
          <FootnoteDefinitionsProvider
            definitions={footnoteData.definitions}
            displayNumberMap={footnoteData.displayNumberMap}
          >
            <NestedContentRendererProvider value={outerRenderNestedContent ?? renderNestedContent}>
              <Component {...hostProps} style={style}>
                {content}
              </Component>
            </NestedContentRendererProvider>
          </FootnoteDefinitionsProvider>
        </RendererConfigProvider>
      </ColorSchemeProvider>
    </PortalThemeProvider>
  );
}
