import { lazy, Suspense, useMemo, useState } from 'react';

import { EditorSurfacePlugin } from '../context/EditorSurface';
import type { EditorSurfaceProps } from '../context/EditorSurfaceContext';
import type { EditorVirtualizationOptions } from './types';
import type * as VirtualizedEditorModule from './VirtualizedEditor';

let loading: Promise<typeof VirtualizedEditorModule> | undefined;
let loaded: typeof VirtualizedEditorModule.VirtualizedEditor | undefined;

/**
 * Start loading the virtualized surface before it first renders. Once loaded it mounts in the
 * same commit; otherwise its first render suspends, and React holds a suspended boundary's
 * content back (up to ~300 ms) even when the module arrives at once.
 */
export function preloadVirtualization(): Promise<unknown> {
  loading ??= import('./VirtualizedEditor').then((module) => {
    loaded = module.VirtualizedEditor;
    return module;
  });
  return loading;
}

const LazyVirtualizedEditor = lazy(() =>
  preloadVirtualization().then(() => ({ default: loaded! })),
);

export function VirtualizationPlugin({
  scrollContainer,
  overscan,
  estimateBlockHeight,
  preserveCapacity,
  selectionMergeLimit,
  priority = 0,
}: EditorVirtualizationOptions & { priority?: number }) {
  const surface = useMemo(() => {
    const options = {
      scrollContainer,
      overscan,
      estimateBlockHeight,
      preserveCapacity,
      selectionMergeLimit,
    };
    // oxlint-disable-next-line @eslint-react/no-nested-component-definitions -- memoized surface; identity changes only with its options
    return function VirtualizationSurface(props: EditorSurfaceProps) {
      // Chosen once per mount: switching from the lazy element to the loaded one would remount
      // the editor and its recycler.
      const [VirtualizedEditor] = useState(() => loaded);
      if (VirtualizedEditor) return <VirtualizedEditor {...props} options={options} />;
      return (
        <Suspense fallback={<p role="status">Loading editor…</p>}>
          <LazyVirtualizedEditor {...props} options={options} />
        </Suspense>
      );
    };
  }, [scrollContainer, overscan, estimateBlockHeight, preserveCapacity, selectionMergeLimit]);
  return <EditorSurfacePlugin priority={priority} surface={surface} />;
}
