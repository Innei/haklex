import type { MouseEvent } from 'react';

export const stopMouseDown = (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};
