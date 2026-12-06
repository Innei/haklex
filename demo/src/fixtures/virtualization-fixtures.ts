import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';

import landscape from './assets/landscape.jpg';
import portrait from './assets/portrait.jpg';
import {
  details,
  dynamic,
  image,
  list,
  listItem,
  paragraph,
  quote,
  table,
  tableCell,
  tableRow,
  text,
} from './helpers';

type Scenario = 'text' | 'mixed' | 'late' | 'resize' | 'revision' | 'complex';

const prose = [
  '从车窗望出去，远处的山脊被云雾遮住，站台上的旅客仍在等候下一班车。长文中的每一段都可能有不同的长度，滚动时应保持眼前文字的位置。',
  'A paragraph can wrap differently after the reading column becomes narrower. Measured geometry is valid only for the content, font and width that produced it. ',
  '短段落，也需要准确占位。',
];

function complexNode(index: number): SerializedLexicalNode {
  const photo = () =>
    image({ src: landscape, altText: `面板图片 ${index}`, width: 1200, height: 700 });
  switch (index % 12) {
    case 1: {
      return details(
        `面板 ${index} · 默认收起，展开后应保持`,
        false,
        paragraph(text('这里包含图片、嵌套面板和长段落。展开状态属于当前阅读会话。'.repeat(5))),
        photo(),
        details(
          `内层面板 ${index} · 独立展开状态`,
          false,
          quote(paragraph(text('内层状态也需要保留。'.repeat(12)))),
        ),
      );
    }
    case 2: {
      return dynamic({
        url: '/dynamic-widgets/counter.mjs',
        initialHeight: 180,
        props: { title: `交互计数器 ${index}`, step: 1 },
      });
    }
    case 3: {
      return dynamic({
        url: '/dynamic-widgets/quiz.mjs',
        initialHeight: 320,
        props: {
          question: `问题 ${index}：离屏之后应该保留什么？`,
          options: ['只保留高度', '展开状态和交互状态', '重新初始化所有组件'],
          answer: 1,
        },
      });
    }
    case 4: {
      return table(
        tableRow(
          ...['项目', '内容', '验证点'].map((label) => tableCell(1, paragraph(text(label)))),
        ),
        ...Array.from({ length: 4 }, (_, row) =>
          tableRow(
            tableCell(0, paragraph(text(`记录 ${row + 1}`))),
            tableCell(0, paragraph(text('表格单元格包含不同长度的内容。'.repeat(row + 1)))),
            tableCell(0, paragraph(text('滚动与恢复后的行高'))),
          ),
        ),
      );
    }
    case 5: {
      return quote(
        paragraph(text('引用中的长段落。'.repeat(35))),
        paragraph(text('第二段引文，测试嵌套结构的测量。'.repeat(8))),
      );
    }
    case 6: {
      return list(
        'number',
        listItem(text('第一项')),
        listItem(text('第二项：'.repeat(20))),
        listItem(
          list(
            'bullet',
            listItem(text('嵌套列表')),
            listItem(text('不同深度仍使用同一个顶层测量盒。')),
          ),
        ),
      );
    }
    case 7: {
      return details(
        `面板 ${index} · 默认展开，可手动收起`,
        true,
        paragraph(text('关闭后滚走再回来，应该继续保持关闭。'.repeat(12))),
        photo(),
      );
    }
    case 8: {
      return {
        type: 'code',
        version: 1,
        direction: 'ltr',
        format: '',
        indent: 0,
        language: 'typescript',
        children: [
          text(
            'const cachedHeight = measure(block);\n// 保留真实交互状态，再决定是否回收视图。\n'.repeat(
              5,
            ),
          ),
        ],
      } as SerializedLexicalNode;
    }
    default: {
      return paragraph(
        text(
          `第 ${index + 1} 块。复杂节点之间仍保留长短不同的文字。${'滚动、恢复和节点内部状态需要分别验证。'.repeat(2 + (index % 14))}`,
        ),
      );
    }
  }
}

export function fixture(
  scenario: Scenario,
  count: number,
  revised: boolean,
): SerializedEditorState {
  const children = Array.from({ length: count }, (_, i) => {
    const node =
      scenario === 'complex'
        ? complexNode(i)
        : scenario !== 'text' && i % 5 === 2
          ? image({
              src: (revised && i === 2) || i % 3 === 0 ? portrait : landscape,
              altText: `${scenario === 'late' ? 'delayed' : 'photo'}-${i}`,
              caption: `第 ${i + 1} 块 · ${i % 3 === 0 ? '竖图' : '横图'}与文字混排`,
              ...(scenario === 'late'
                ? {}
                : {
                    width: (revised && i === 2) || i % 3 === 0 ? 700 : 1200,
                    height: (revised && i === 2) || i % 3 === 0 ? 1100 : 700,
                  }),
            })
          : paragraph(
              text(`第 ${i + 1} 块。${prose[i % prose.length].repeat(1 + ((i * 17) % 13))}`),
            );
    return { ...node, $: { blockId: `block-${i}` } };
  });
  return {
    root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children },
  } as SerializedEditorState;
}
