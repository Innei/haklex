import type { SerializedEditorState } from 'lexical';
import { useMemo } from 'react';

import { useNestedContentRenderer } from '../../context/NestedContentRendererContext';
import { gridClassNames, gridStyles } from '../../styles/grid.css';
import { occurrenceKeys } from '../../utils/occurrence-keys';
import { clsx } from '../utils';

interface GridStaticDecoratorProps {
  cellStates: SerializedEditorState[];
  cols: number;
  gap: string;
}

export function GridStaticDecorator({ cols, gap, cellStates }: GridStaticDecoratorProps) {
  const renderContent = useNestedContentRenderer();
  // Cells carry no identity of their own; key them by content so equal cells stay distinct.
  const cellKeys = useMemo(
    () => occurrenceKeys(cellStates.map((state) => JSON.stringify(state))),
    [cellStates],
  );

  return (
    <div
      className={clsx(gridClassNames.inner, gridStyles.inner)}
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gap,
      }}
    >
      {cellStates.map((state, i) => (
        <div className={clsx(gridClassNames.cell, gridStyles.cell)} key={cellKeys[i]}>
          {renderContent(state)}
        </div>
      ))}
    </div>
  );
}
