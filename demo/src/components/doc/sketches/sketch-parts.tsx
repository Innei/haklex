import type { ReactNode } from 'react';

import { Lines } from './primitives';

export function Pop({ children, width = 96 }: { children: ReactNode; width?: number }) {
  return (
    <div className="sk-card sk-pop" style={{ width }}>
      {children}
    </div>
  );
}

export function MenuRows({ n, hl = 1 }: { hl?: number; n: number }) {
  return (
    <div className="sk-stack" style={{ gap: 2 }}>
      {Array.from({ length: n }, (_, i) => (
        <div className={i === hl ? 'sk-mi sk-mi-hl' : 'sk-mi'} key={i}>
          <div className="sk-line" style={{ width: `${70 - i * 8}%` }} />
        </div>
      ))}
    </div>
  );
}

export const Btn = ({ label, solid }: { label: string; solid?: boolean }) => (
  <span className={solid ? 'sk-btn sk-btn-solid' : 'sk-btn'}>{label}</span>
);

export const Field = ({ width = 96 }: { width?: number }) => (
  <span className="sk-field" style={{ width }}>
    <span className="sk-line" style={{ width: '50%' }} />
  </span>
);

export const EditorLines = () => <Lines strongFirst widths={['55%', '90%', '75%']} />;
