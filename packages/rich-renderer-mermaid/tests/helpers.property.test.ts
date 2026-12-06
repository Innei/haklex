import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { estimateMermaidHeight } from '../src/estimate-height';
import { renderMermaid } from '../src/utils';

const headerArb = fc.constantFrom(
  'flowchart TD',
  'flowchart LR',
  'graph RL',
  'sequenceDiagram',
  'gantt',
  'pie',
  'classDiagram',
  'stateDiagram-v2',
  'erDiagram',
  'journey',
  'mindmap',
);
const lineArb = fc.stringMatching(/^[A-Za-z][A-Za-z0-9 ]{0,10}$/);

describe('estimateMermaidHeight', () => {
  it('stays a whole number between 200 and 800 for any input', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 400 }), (source) => {
        const height = estimateMermaidHeight(source);
        expect(Number.isInteger(height)).toBe(true);
        expect(height).toBeGreaterThanOrEqual(200);
        expect(height).toBeLessThanOrEqual(800);
      }),
    );
  });

  it('never shrinks when a line is added and ignores comments and blank lines', () => {
    fc.assert(
      fc.property(
        headerArb,
        fc.array(lineArb, { maxLength: 20 }),
        lineArb,
        (header, lines, extra) => {
          const base = [header, ...lines].join('\n');
          expect(estimateMermaidHeight(`${base}\n${extra}`)).toBeGreaterThanOrEqual(
            estimateMermaidHeight(base),
          );
          expect(estimateMermaidHeight(`${base}\n%% note\n\n   `)).toBe(
            estimateMermaidHeight(base),
          );
        },
      ),
    );
  });
});

describe('renderMermaid', () => {
  it('produces finite, NaN-free SVG for generated flowcharts', () => {
    const labelArb = fc.stringMatching(/^[A-Za-z][A-Za-z ]{0,12}$/);
    fc.assert(
      fc.property(fc.array(labelArb, { minLength: 1, maxLength: 5 }), (labels) => {
        const source = [
          'flowchart TD',
          ...labels.map(
            (label, index) => `  N${index}["${label}"]${index > 0 ? ` --> N${index - 1}` : ''}`,
          ),
        ].join('\n');
        const result = renderMermaid(source);
        expect(result.svg).toContain('<svg');
        expect(result.svg).not.toContain('NaN');
        expect(Number.isFinite(result.width) && result.width > 0).toBe(true);
        expect(Number.isFinite(result.height) && result.height > 0).toBe(true);
      }),
      { numRuns: 25 },
    );
  });
});
