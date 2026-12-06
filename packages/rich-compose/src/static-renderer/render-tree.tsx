import {
  gridClassNames,
  gridStyles,
  semanticClassNames,
  sharedStyles,
} from '@haklex/rich-editor/static';
import { createHeadlessEditor } from '@lexical/headless';
import type { LexicalEditor } from 'lexical';
import { cloneElement, createElement, isValidElement, type ReactNode } from 'react';

import { renderBuiltinNode } from './engine/renderBuiltinNode';
import { renderTextNode } from './engine/renderTextNode';
import type { BlockAnchorRenderer, BuiltinNodeRenderer } from './types';

export { createHeadlessEditor };

export interface EditorConfig {
  namespace: string;
  theme: Record<string, any>;
}

export interface RenderOptions {
  blockAnchor?: BlockAnchorRenderer;
  builtinNodeOverrides?: Record<string, BuiltinNodeRenderer>;
  headingIds?: Map<string, string>;
  recycleKeys?: boolean;
}

const alertClassName = (type: string) =>
  `${semanticClassNames.alert} ${sharedStyles.alert} rich-alert-${type}`;

function wrapDecoration(serialized: any, key: string, decoration: ReactNode): ReactNode {
  switch (serialized.type) {
    case 'alert-quote': {
      return createElement(
        'div',
        { key, className: alertClassName(serialized.alertType) },
        decoration,
      );
    }
    case 'banner': {
      return createElement(
        'div',
        { key, className: `rich-banner rich-banner-${serialized.bannerType}` },
        decoration,
      );
    }
    case 'grid-container': {
      return createElement(
        'div',
        {
          key,
          className: `${gridClassNames.container} ${gridStyles.container}`,
        },
        decoration,
      );
    }
    default: {
      if (isValidElement(decoration)) {
        // oxlint-disable-next-line @eslint-react/no-clone-element -- decorations come from arbitrary node.decorate(); the key must sit on the element itself because public builtinNodeOverrides/blockAnchor callbacks receive and inspect it (a Fragment wrapper would change what they get)
        return cloneElement(decoration, { key });
      }
      return decoration;
    }
  }
}

function domBlockAnchor(element: ReactNode, blockId: string, nodeKey: string): ReactNode {
  if (isValidElement(element) && typeof element.type === 'string') {
    // oxlint-disable-next-line @eslint-react/no-clone-element -- the block id must land on the host element produced by any builtin or override renderer; wrapping instead would add a DOM node around every anchored block
    return cloneElement(element as any, { 'data-block-id': blockId } as any);
  }

  return (
    <div className="rich-block-anchor" data-block-id={blockId} key={`${nodeKey}-block-anchor`}>
      {element}
    </div>
  );
}

function applyBlockId(
  element: ReactNode,
  blockId: string | undefined,
  nodeKey: string,
  options: RenderOptions,
): ReactNode {
  if (!blockId) return element;
  return (options.blockAnchor ?? domBlockAnchor)(element, blockId, nodeKey);
}

export function renderTree(
  node: any,
  editor: LexicalEditor,
  editorConfig: EditorConfig,
  headingSlugs: Map<string, number>,
  key: string,
  blockId: string | undefined,
  options: RenderOptions,
): ReactNode {
  const nodeKey = options.recycleKeys ? key : node.getKey ? node.getKey() : key;
  const headingSlug = options.headingIds?.get(node.getKey?.());
  const { builtinNodeOverrides } = options;

  if (typeof node.decorate === 'function') {
    let decoration: ReactNode = null;
    try {
      decoration = node.decorate(editor, editorConfig);
    } catch {
      /* fallthrough to builtin */
    }
    if (decoration != null) {
      const serialized = node.exportJSON ? node.exportJSON() : {};
      const override = builtinNodeOverrides?.[serialized.type];
      const wrapped = override
        ? override(serialized, nodeKey, [decoration], () =>
            wrapDecoration(serialized, nodeKey, decoration),
          )
        : wrapDecoration(serialized, nodeKey, decoration);
      return applyBlockId(wrapped, blockId, nodeKey, options);
    }
  }

  const serialized = node.exportJSON ? node.exportJSON() : {};

  if (serialized.type === 'text') {
    const override = builtinNodeOverrides?.text;
    if (override) {
      return override(serialized, nodeKey, null, () => renderTextNode(serialized, nodeKey));
    }
    return renderTextNode(serialized, nodeKey);
  }

  const childNodes: any[] = typeof node.getChildren === 'function' ? node.getChildren() : [];

  // Lexical's ElementNode.exportJSON() returns children: [] - child nodes
  // are not embedded in the serialized output. Restore minimal type info
  // from the live Lexical nodes so downstream structural checks (e.g.
  // nested-list detection in listitem rendering) work.
  if (
    Array.isArray(serialized.children) &&
    serialized.children.length === 0 &&
    childNodes.length > 0
  ) {
    serialized.children = childNodes.map((c: any) => ({
      type: typeof c.getType === 'function' ? c.getType() : c.__type,
    }));
  }

  let children: ReactNode[] | null = null;
  if (childNodes.length > 0) {
    children = childNodes.map((child: any, i: number) =>
      renderTree(child, editor, editorConfig, headingSlugs, `${nodeKey}-${i}`, undefined, options),
    );
  }

  const needsTextContent =
    (serialized.type === 'heading' && !headingSlug) ||
    serialized.type === 'quote' ||
    serialized.type === 'rich-quote';
  const textContent =
    needsTextContent && typeof node.getTextContent === 'function'
      ? node.getTextContent()
      : undefined;

  const override = builtinNodeOverrides?.[serialized.type];
  if (override) {
    const defaultRenderer = () =>
      renderBuiltinNode(serialized, nodeKey, children, headingSlugs, textContent, headingSlug);
    return applyBlockId(
      override(serialized, nodeKey, children, defaultRenderer),
      blockId,
      nodeKey,
      options,
    );
  }

  return applyBlockId(
    renderBuiltinNode(serialized, nodeKey, children, headingSlugs, textContent, headingSlug),
    blockId,
    nodeKey,
    options,
  );
}
