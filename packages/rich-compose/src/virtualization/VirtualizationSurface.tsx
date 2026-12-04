import { lazy, Suspense } from 'react';

import type { RendererSurfaceProps } from '../static-renderer/surface';
import { InitialRows } from './InitialRows';
import type { RendererVirtualizationOptions } from './plugin';

const VirtualizedRenderer = lazy(() =>
  import('./VirtualizedRenderer').then((module) => ({ default: module.VirtualizedRenderer })),
);

export function VirtualizationSurface({
  options,
  ...props
}: RendererSurfaceProps & { options: RendererVirtualizationOptions }) {
  return (
    <Suspense fallback={<InitialRows {...props} />}>
      <VirtualizedRenderer {...props} options={options} />
    </Suspense>
  );
}
