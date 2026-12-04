import { useState } from 'react';

import type { OutputSizeControlProps, SizeMode } from './OutputSizeControl';
import type { ImageSize } from './resize';
import { canShrinkTo } from './resize';

export interface OutputSizeState {
  controlProps: OutputSizeControlProps;
  maxLongEdge: number | null;
}

export function useOutputSize(size: ImageSize | null): OutputSizeState {
  const [mode, setMode] = useState<SizeMode>('original');
  const [presetEdge, setPresetEdge] = useState<number | null>(null);
  const [customEdge, setCustomEdge] = useState('');
  const requested = mode === 'custom' ? Number(customEdge) : presetEdge;
  const maxLongEdge = requested && size && canShrinkTo(size, requested) ? requested : null;
  const controlProps: OutputSizeControlProps = {
    customEdge,
    maxLongEdge,
    mode,
    size,
    onCustomEdgeChange: setCustomEdge,
    onModeChange: (nextMode, edge) => {
      setMode(nextMode);
      setPresetEdge(edge);
    },
  };
  return { controlProps, maxLongEdge };
}
