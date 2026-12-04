import type { RecyclerOptions } from '@haklex/rich-editor/recycler';
import { createElement } from 'react';

import type { RichRendererModule } from '../core/types';
import type { RendererSurfaceProps } from '../static-renderer/surface';
import { VirtualizationSurface } from './VirtualizationSurface';

export type RendererVirtualizationOptions = RecyclerOptions;
export type RendererVirtualization = boolean | RendererVirtualizationOptions;

/** Installs the complete rendering surface through the ordinary compose module contract. */
export function rendererVirtualizationModule(
  options: RendererVirtualizationOptions = {},
): RichRendererModule {
  return {
    name: 'virtualization',
    surface: function VirtualizationModuleSurface(props: RendererSurfaceProps) {
      return createElement(VirtualizationSurface, { ...props, options });
    },
  };
}
