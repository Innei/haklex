import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SceneContent } from './Scene';

const base = {
  x: 0,
  y: 0,
  width: 160,
  height: 80,
  strokeColor: '#1e1e1e',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  roughness: 1,
  opacity: 100,
  seed: 2,
};

const arrow = (extra: Record<string, unknown> = {}) => ({
  ...base,
  id: 'a',
  type: 'arrow',
  points: [
    [0, 0],
    [160, 0],
  ],
  ...extra,
});

const render = (element: Record<string, unknown>) =>
  renderToStaticMarkup(
    <svg>
      <SceneContent dark={false} scene={{ elements: [element as never] }} />
    </svg>,
  );

const strokePaths = (html: string) =>
  [...html.matchAll(/<path[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes('stroke="#1e1e1e"'));

describe('stroke style', () => {
  it.each([
    ['dashed', '8 10'],
    ['dotted', '1.5 8'],
  ])('draws a %s shape outline with its dash pattern', (strokeStyle, dashes) => {
    const paths = strokePaths(render({ ...base, id: 'r', type: 'rectangle', strokeStyle }));
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) expect(path).toContain(`stroke-dasharray="${dashes}"`);
  });

  it('draws a dashed arrow body dashed', () => {
    const paths = strokePaths(render(arrow({ strokeStyle: 'dashed' })));
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) expect(path).toContain('stroke-dasharray="8 10"');
  });

  it('leaves a solid outline without a dash pattern', () => {
    const html = render({ ...base, id: 'r', type: 'rectangle', strokeStyle: 'solid' });
    expect(html).not.toContain('stroke-dasharray');
  });
});

describe('arrowheads', () => {
  const heads = (html: string) => (html.match(/<line /g) ?? []).length;

  it('gives an arrow with no end arrowhead set the default one', () => {
    expect(heads(render(arrow()))).toBe(2);
  });

  it('draws no arrowhead when both ends are set to none', () => {
    expect(heads(render(arrow({ startArrowhead: null, endArrowhead: null })))).toBe(0);
  });

  it('draws only the start arrowhead when the end is set to none', () => {
    expect(heads(render(arrow({ startArrowhead: 'arrow', endArrowhead: null })))).toBe(2);
  });
});
