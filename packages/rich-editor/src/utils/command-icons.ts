import { createElement, type ReactElement } from 'react';

type IconNode = Array<[string, Record<string, string>]>;

function commandIcon(name: string, node: IconNode): ReactElement {
  return createElement(
    'svg',
    {
      'aria-hidden': true,
      'className': `lucide lucide-${name}`,
      'fill': 'none',
      'height': 20,
      'stroke': 'currentColor',
      'strokeLinecap': 'round',
      'strokeLinejoin': 'round',
      'strokeWidth': 2,
      'viewBox': '0 0 24 24',
      'width': 20,
      'xmlns': 'http://www.w3.org/2000/svg',
    },
    ...node.map(([tag, attrs], index) => createElement(tag, { ...attrs, key: index })),
  );
}

export const paperclipCommandIcon = commandIcon('paperclip', [
  [
    'path',
    {
      d: 'm16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551',
    },
  ],
]);

export const chevronRightCommandIcon = commandIcon('chevron-right', [
  ['path', { d: 'm9 18 6-6-6-6' }],
]);

export const videoCommandIcon = commandIcon('video', [
  ['path', { d: 'm16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5' }],
  ['rect', { x: '2', y: '6', width: '14', height: '12', rx: '2' }],
]);

export const messageSquareQuoteCommandIcon = commandIcon('message-square-quote', [
  ['path', { d: 'M14 14a2 2 0 0 0 2-2V8h-2' }],
  [
    'path',
    {
      d: 'M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z',
    },
  ],
  ['path', { d: 'M8 14a2 2 0 0 0 2-2V8H8' }],
]);

export const imageCommandIcon = commandIcon('image', [
  ['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2', ry: '2' }],
  ['circle', { cx: '9', cy: '9', r: '2' }],
  ['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }],
]);

export const sigmaCommandIcon = commandIcon('sigma', [
  [
    'path',
    {
      d: 'M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2',
    },
  ],
]);

export const codeCommandIcon = commandIcon('code', [
  ['path', { d: 'm16 18 6-6-6-6' }],
  ['path', { d: 'm8 6-6 6 6 6' }],
]);

export const linkCommandIcon = commandIcon('link', [
  ['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }],
  ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }],
]);

export const tagCommandIcon = commandIcon('tag', [
  [
    'path',
    {
      d: 'M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z',
    },
  ],
  ['circle', { cx: '7.5', cy: '7.5', r: '.5', fill: 'currentColor' }],
]);

export const workflowCommandIcon = commandIcon('workflow', [
  ['rect', { width: '8', height: '8', x: '3', y: '3', rx: '2' }],
  ['path', { d: 'M7 11v4a2 2 0 0 0 2 2h4' }],
  ['rect', { width: '8', height: '8', x: '13', y: '13', rx: '2' }],
]);
