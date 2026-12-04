import type { RendererSurfaceProps } from '../static-renderer/surface';

export function InitialRows({ document }: RendererSurfaceProps) {
  return <>{document.rows.slice(0, 12).map((_, index) => document.render(index))}</>;
}
