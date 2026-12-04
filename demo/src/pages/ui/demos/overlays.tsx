import {
  ActionButton,
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
  getActionButtonClassName,
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from '@haklex/rich-editor-ui';
import { Bold } from 'lucide-react';

import type { ComponentDemo } from '../../components/types';
import { ComboboxInstance, PopoverPreview } from './overlays-previews';
import { triggerClass } from './trigger-class';

const noStates = 'No states beyond open and closed. The preview shows the open popup.';

export const dialogDemo: ComponentDemo = {
  note: 'Dialog centers in the viewport and DialogPopup takes no portal container, so it cannot open inside a frame. Open one theme at a time.',
  statesNote: noStates,
  Preview: () => (
    <div className="demo-center">
      <Dialog>
        <DialogTrigger className={triggerClass}>Open dialog</DialogTrigger>
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>Rename document</DialogTitle>
            <DialogDescription>The new title shows in the sidebar and the URL.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose className={getActionButtonClassName({ variant: 'ghost' })}>
              Cancel
            </DialogClose>
            <DialogClose className={getActionButtonClassName({ variant: 'accent' })}>
              Rename
            </DialogClose>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </div>
  ),
};

export const popoverDemo: ComponentDemo = {
  stageClassName: 'stage-tall',
  statesNote: noStates,
  Preview: PopoverPreview,
};

export const comboboxDemo: ComponentDemo = {
  stageClassName: 'stage-tall',
  statesNote: 'Filtered list and the empty state.',
  Preview: () => (
    <div className="demo-top">
      <ComboboxInstance initial="" />
    </div>
  ),
  States: () => (
    <div className="demo-row demo-row-tall">
      <ComboboxInstance initial="ap" />
      <ComboboxInstance initial="zz" />
    </div>
  ),
};

export const tooltipDemo: ComponentDemo = {
  statesNote: noStates,
  Preview: () => (
    <div className="demo-center">
      <TooltipProvider>
        <TooltipRoot open>
          <TooltipTrigger
            render={
              <ActionButton icon aria-label="Bold" variant="ghost">
                <Bold />
              </ActionButton>
            }
          />
          <TooltipContent shortcut="Mod+B">Bold</TooltipContent>
        </TooltipRoot>
      </TooltipProvider>
    </div>
  ),
};
