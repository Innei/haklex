import type { FC, ReactNode } from 'react';
import { use } from 'react';

import { fontSizeOf } from '../../model/measure';
import type { RichNode } from '../../model/richtext';
import {
  blockTypography,
  contentRoot,
  isBlockContainer,
  RICHTEXT_PADDING,
  RICHTEXT_TEXT_COLOR,
  richTextPlainText,
} from '../../model/richtext';
import { childIndent, hasBlockChildren, richTextFont } from '../../model/richtext-layout';
import { wrapText } from '../../model/text-layout';
import { SceneHandFontContext } from '../context';
import { fontFamilyToCss, isHandFontFamily } from '../fonts';
import { uniqueKeys } from '../keys';
import type { FontFamilyId, RichTextElement } from '../types';

const BASELINE_RATIO = 0.8;
const MARKER_GAP = 6;
const QUOTE_BAR = '#c4c4c4';

interface Cursor {
  nodes: ReactNode[];
  y: number;
}

function colorOf(node: RichNode): string {
  const styled = (node.children ?? []).find((child) => typeof child.style === 'string');
  const match = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(styled?.style ?? '');
  return match ? match[1].trim() : RICHTEXT_TEXT_COLOR;
}

function drawBlock(
  node: RichNode,
  x: number,
  width: number,
  cursor: Cursor,
  fontFamily: string,
  fontFamilyId: FontFamilyId | undefined,
  marker?: string,
) {
  const { fontSize, fontWeight, lineHeight } = blockTypography(node);
  const font = richTextFont(node, fontFamilyId);
  const indent = childIndent(node);
  const lines = wrapText(richTextPlainText(node), font, Math.max(1, width - indent)).split('\n');
  const lineKeys = uniqueKeys(lines);
  const step = fontSizeOf(font) * lineHeight;
  const top = cursor.y;
  const baseline = top + (step - fontSize) / 2 + fontSize * BASELINE_RATIO;
  const key = cursor.nodes.length;
  if (node.type === 'quote')
    cursor.nodes.push(
      <rect
        fill={QUOTE_BAR}
        height={lines.length * step}
        key={`q${key}`}
        width={3}
        x={x}
        y={top}
      />,
    );
  if (marker)
    cursor.nodes.push(
      <text
        fill={RICHTEXT_TEXT_COLOR}
        fontFamily={fontFamily}
        fontSize={fontSize}
        key={`m${key}`}
        textAnchor="end"
        x={x - MARKER_GAP}
        y={baseline}
      >
        {marker}
      </text>,
    );
  cursor.nodes.push(
    <text
      fill={colorOf(node)}
      fontFamily={fontFamily}
      fontSize={fontSize}
      fontWeight={fontWeight}
      key={`t${key}`}
      style={{ whiteSpace: 'pre' }}
      x={x + indent}
      y={baseline}
    >
      {lines.map((line, i) => (
        <tspan dy={i === 0 ? 0 : step} key={lineKeys[i]} x={x + indent}>
          {line || ' '}
        </tspan>
      ))}
    </text>,
  );
  cursor.y += lines.length * step;
}

function drawStack(
  nodes: readonly RichNode[],
  x: number,
  width: number,
  cursor: Cursor,
  fontFamily: string,
  fontFamilyId: FontFamilyId | undefined,
  list?: RichNode,
) {
  nodes.forEach((node, i) => {
    if (isBlockContainer(node) && hasBlockChildren(node)) {
      const indent = childIndent(node);
      drawStack(
        node.children ?? [],
        x + indent,
        width - indent,
        cursor,
        fontFamily,
        fontFamilyId,
        node.type === 'list' ? node : undefined,
      );
      return;
    }
    const marker = list ? (list.listType === 'number' ? `${i + 1}.` : '•') : undefined;
    drawBlock(node, x, width, cursor, fontFamily, fontFamilyId, marker);
  });
}

export const RichTextSvgBody: FC<{ el: RichTextElement }> = ({ el }) => {
  const handFont = use(SceneHandFontContext);
  const fontFamily =
    handFont && isHandFontFamily(el.fontFamily) ? handFont : fontFamilyToCss(el.fontFamily);
  const cursor: Cursor = { nodes: [], y: RICHTEXT_PADDING };
  const blocks = contentRoot(el.content).children ?? [];
  drawStack(
    blocks,
    RICHTEXT_PADDING,
    el.width - RICHTEXT_PADDING * 2,
    cursor,
    fontFamily,
    el.fontFamily,
  );
  return <g data-richtext-body={el.id}>{cursor.nodes}</g>;
};
