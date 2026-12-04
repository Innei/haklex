import type { ReactNode } from 'react';

import { Svg } from './primitives';

export const chartSketches: Record<string, ReactNode> = {
  bar: (
    <Svg h={48} w={96}>
      <path d="M2 46h92" />
      <rect fill="currentColor" height="22" stroke="none" width="10" x="10" y="24" />
      <rect fill="currentColor" height="34" stroke="none" width="10" x="30" y="12" />
      <rect fill="currentColor" height="14" stroke="none" width="10" x="50" y="32" />
      <rect fill="currentColor" height="40" stroke="none" width="10" x="70" y="6" />
    </Svg>
  ),
  line: (
    <Svg h={48} w={96}>
      <path d="M2 46h92" />
      <path d="M4 36l18-10 18 6 18-18 18 8 16-14" />
    </Svg>
  ),
  area: (
    <Svg h={48} w={96}>
      <path d="M2 46h92" />
      <path d="M4 40l18-12 18 6 18-16 18 8 16-12v32H4z" fill="currentColor" opacity="0.35" />
    </Svg>
  ),
  pie: (
    <Svg h={48} w={48}>
      <circle cx="24" cy="24" r="20" />
      <path d="M24 24V4A20 20 0 0 1 43 30z" fill="currentColor" opacity="0.5" />
    </Svg>
  ),
  slope: (
    <Svg h={48} w={96}>
      <path d="M24 4v40M72 4v40" />
      <path d="M24 30L72 10M24 16L72 26M24 38L72 34" />
    </Svg>
  ),
  treemap: (
    <Svg h={48} w={96}>
      <rect height="44" width="50" x="2" y="2" />
      <rect fill="currentColor" height="22" opacity="0.35" stroke="none" width="40" x="54" y="2" />
      <rect height="20" width="22" x="54" y="26" />
      <rect height="20" width="16" x="78" y="26" />
    </Svg>
  ),
  waffle: (
    <Svg h={48} w={48}>
      {Array.from({ length: 25 }, (_, i) => (
        <rect
          fill="currentColor"
          height="7"
          key={i}
          opacity={i < 14 ? 0.8 : i < 20 ? 0.4 : 0.15}
          stroke="none"
          width="7"
          x={2 + Math.floor(i / 5) * 9}
          y={2 + (i % 5) * 9}
        />
      ))}
    </Svg>
  ),
  split: (
    <Svg h={48} w={96}>
      <rect fill="currentColor" height="14" opacity="0.6" stroke="none" width="48" x="2" y="17" />
      <rect fill="currentColor" height="14" opacity="0.35" stroke="none" width="28" x="52" y="17" />
      <rect fill="currentColor" height="14" opacity="0.15" stroke="none" width="12" x="82" y="17" />
    </Svg>
  ),
  radar: (
    <Svg h={48} w={48}>
      <path d="M24 3L44 17L36 42H12L4 17Z" />
      <path d="M24 10L38 19L31 36H16L12 19Z" fill="currentColor" opacity="0.35" />
    </Svg>
  ),
  beeswarm: (
    <Svg h={48} w={96}>
      {[10, 18, 22, 26, 30, 34, 38, 42, 46, 52, 60, 70, 84].map((x, i) => (
        <circle
          cx={x}
          cy={24 + ((i % 3) - 1) * 7}
          fill="currentColor"
          key={x}
          r="3"
          stroke="none"
        />
      ))}
    </Svg>
  ),
  sunburst: (
    <Svg h={48} w={48}>
      <circle cx="24" cy="24" r="21" />
      <circle cx="24" cy="24" r="14" />
      <path
        d="M24 10A14 14 0 0 1 38 24H31A7 7 0 0 0 24 17Z"
        fill="currentColor"
        opacity="0.5"
        stroke="none"
      />
      <path
        d="M24 3A21 21 0 0 1 45 24H38A14 14 0 0 0 24 10Z"
        fill="currentColor"
        opacity="0.25"
        stroke="none"
      />
    </Svg>
  ),
  state: <div className="sk-card sk-dashed sk-mono">empty · invalid</div>,
};
