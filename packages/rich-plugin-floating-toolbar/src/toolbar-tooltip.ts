import { createTooltipHandle } from '@haklex/rich-editor-ui';

export interface ToolbarTooltipPayload {
  label: string;
  shortcut?: string;
}

export type ToolbarTooltipHandle = ReturnType<typeof createTooltipHandle<ToolbarTooltipPayload>>;

export function createToolbarTooltipHandle(): ToolbarTooltipHandle {
  return createTooltipHandle<ToolbarTooltipPayload>();
}
