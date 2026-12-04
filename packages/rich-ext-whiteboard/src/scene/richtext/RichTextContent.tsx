import type { CSSProperties, FC, ReactNode } from 'react';

import type { RichNode } from '../../model/richtext';
import {
  blockTypography,
  contentRoot,
  hasFormat,
  RICHTEXT_LINK_COLOR,
  RICHTEXT_LIST_INDENT,
  RICHTEXT_QUOTE_BORDER,
  RICHTEXT_QUOTE_INDENT,
  richTextPlainText,
  TEXT_FORMAT,
} from '../../model/richtext';
import { richNodeKeys } from '../keys';

const SAFE_URL = /^(?:https?:|mailto:|#|\/)/i;

function parseStyle(style: string | undefined): CSSProperties {
  const out: Record<string, string> = {};
  for (const part of (style ?? '').split(';')) {
    const [rawKey, ...rest] = part.split(':');
    const key = rawKey?.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (!value || /url\(|expression/i.test(value)) continue;
    if (key === 'color') out.color = value;
    if (key === 'background-color') out.backgroundColor = value;
  }
  return out;
}

function renderText(node: RichNode, key: string): ReactNode {
  let out: ReactNode = node.text ?? '';
  const style = parseStyle(node.style);
  if (Object.keys(style).length > 0) out = <span style={style}>{out}</span>;
  if (hasFormat(node, TEXT_FORMAT.code)) out = <code>{out}</code>;
  if (hasFormat(node, TEXT_FORMAT.highlight)) out = <mark>{out}</mark>;
  if (hasFormat(node, TEXT_FORMAT.underline)) out = <u>{out}</u>;
  if (hasFormat(node, TEXT_FORMAT.strikethrough)) out = <s>{out}</s>;
  if (hasFormat(node, TEXT_FORMAT.italic)) out = <em>{out}</em>;
  if (hasFormat(node, TEXT_FORMAT.bold)) out = <strong>{out}</strong>;
  return <span key={key}>{out}</span>;
}

function renderInline(nodes: readonly RichNode[] = []): ReactNode[] {
  const keys = richNodeKeys(nodes);
  return nodes.map((node, i) => {
    const key = keys[i];
    switch (node.type) {
      case 'text': {
        return renderText(node, key);
      }
      case 'linebreak': {
        return <br key={key} />;
      }
      case 'tab': {
        return <span key={key}>{'\t'}</span>;
      }
      case 'link':
      case 'autolink': {
        const href = typeof node.url === 'string' && SAFE_URL.test(node.url) ? node.url : undefined;
        return (
          <a
            href={href}
            key={key}
            rel="noopener noreferrer"
            style={{ color: RICHTEXT_LINK_COLOR }}
            target="_blank"
          >
            {renderInline(node.children)}
          </a>
        );
      }
      default: {
        return <span key={key}>{richTextPlainText(node)}</span>;
      }
    }
  });
}

function blockStyle(node: RichNode): CSSProperties {
  const { fontSize, fontWeight, lineHeight } = blockTypography(node);
  return { fontSize, fontWeight, lineHeight, margin: 0, minHeight: fontSize * lineHeight };
}

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

function renderBlock(node: RichNode, key: string): ReactNode {
  switch (node.type) {
    case 'paragraph': {
      return (
        <p key={key} style={blockStyle(node)}>
          {renderInline(node.children)}
        </p>
      );
    }
    case 'heading': {
      const Tag = (HEADING_TAGS.has(node.tag ?? '') ? node.tag : 'h4') as 'h4';
      return (
        <Tag key={key} style={blockStyle(node)}>
          {renderInline(node.children)}
        </Tag>
      );
    }
    case 'quote': {
      return (
        <blockquote
          key={key}
          style={{
            ...blockStyle(node),
            paddingLeft: RICHTEXT_QUOTE_INDENT - 3,
            borderLeft: RICHTEXT_QUOTE_BORDER,
          }}
        >
          {renderInline(node.children)}
        </blockquote>
      );
    }
    case 'list': {
      const List = node.listType === 'number' ? 'ol' : 'ul';
      const items = (node.children ?? []).map((item): RichNode =>
        item.type === 'listitem' ? item : { type: 'listitem', children: [item] },
      );
      const keys = richNodeKeys(items);
      return (
        <List key={key} style={{ margin: 0, paddingLeft: RICHTEXT_LIST_INDENT }}>
          {items.map((item, i) => renderListItem(item, keys[i]))}
        </List>
      );
    }
    default: {
      return (
        <p key={key} style={blockStyle({ type: 'paragraph' })}>
          {richTextPlainText(node)}
        </p>
      );
    }
  }
}

function renderListItem(node: RichNode, key: string): ReactNode {
  const children = node.children ?? [];
  const nested = children.filter((child) => child.type === 'list');
  const inline = children.filter((child) => child.type !== 'list');
  const nestedKeys = richNodeKeys(nested);
  return (
    <li key={key} style={blockStyle({ type: 'paragraph' })}>
      {renderInline(inline)}
      {nested.map((list, i) => renderBlock(list, nestedKeys[i]))}
    </li>
  );
}

export const RichTextContent: FC<{ content: unknown }> = ({ content }) => {
  const blocks = contentRoot(content).children ?? [];
  const keys = richNodeKeys(blocks);
  return <>{blocks.map((node, i) => renderBlock(node, keys[i]))}</>;
};
