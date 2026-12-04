import { getStrictContext } from '../../lib/get-strict-context';

export type PopoverContextType = {
  isOpen: boolean;
};

export const [PopoverProvider, usePopover] = getStrictContext<PopoverContextType>('PopoverContext');
