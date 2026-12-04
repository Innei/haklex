import { SegmentedControl } from '@haklex/rich-editor-ui';
import type { FC, ReactNode } from 'react';

import type { ElementStyle } from '../model/defaults';
import * as css from './chrome.css';
import type { Choice } from './style-options';

export const Row: FC<{ children: ReactNode; label: string; name?: string }> = ({
  children,
  label,
  name,
}) => (
  <div className={css.row} data-style-row={name ?? ''}>
    <span className={css.rowLabel}>{label}</span>
    {children}
  </div>
);

export function Segment<K extends keyof ElementStyle>({
  choices,
  current,
  onPick,
}: {
  choices: Choice<K>[];
  current: unknown;
  onPick: (value: ElementStyle[K]) => void;
}) {
  const items = choices.map((c) => ({
    value: String(c.value),
    label: c.icon ? <c.icon aria-label={c.label} size={15} /> : c.label,
  }));
  return (
    <SegmentedControl
      fullWidth
      items={items}
      size="sm"
      value={String(current)}
      onChange={(v) => {
        const choice = choices.find((c) => String(c.value) === v);
        if (choice) onPick(choice.value);
      }}
    />
  );
}
