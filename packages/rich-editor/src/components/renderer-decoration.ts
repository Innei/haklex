import type { ReactElement } from 'react';
import { createElement } from 'react';

import type {
  RendererComponentByKey,
  RendererKey,
  RendererPropsByKey,
  RendererWrapperProps,
} from './RendererWrapper';
import { RendererWrapper } from './RendererWrapper';

/**
 * Type-safe helper for creating RendererWrapper elements from .ts node files.
 * Avoids the createElement + discriminated-union typing limitation.
 *
 * `defaultRenderer` is optional. Pass `undefined` from extension node classes
 * that should not statically import their renderer; the heavy default lives
 * in a separate sub-path and is registered into RendererConfig at compose
 * time, keeping the node bundle light.
 */
export function createRendererDecoration<K extends RendererKey>(
  rendererKey: K,
  defaultRenderer: RendererComponentByKey[K] | undefined,
  props: RendererPropsByKey[K],
): ReactElement {
  return createElement(RendererWrapper, {
    rendererKey,
    defaultRenderer,
    props,
  } as RendererWrapperProps);
}
