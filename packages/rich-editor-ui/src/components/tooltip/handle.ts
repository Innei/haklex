import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';

// Shared handle (single tooltip instance across multiple triggers)
export const createTooltipHandle: typeof TooltipPrimitive.createHandle =
  TooltipPrimitive.createHandle;
