import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  Popover,
  PopoverDescription,
  PopoverPanel,
  PopoverTitle,
  PopoverTrigger,
} from '@haklex/rich-editor-ui';

import { usePinnedOpen } from '../../../components/preview/pinned-open';
import { triggerClass } from './trigger-class';

export function PopoverPreview() {
  const pinned = usePinnedOpen();
  return (
    <div className="demo-top">
      <Popover {...pinned}>
        <PopoverTrigger className={triggerClass}>Link settings</PopoverTrigger>
        <PopoverPanel align="start" className="demo-popover">
          <PopoverTitle>Open in new tab</PopoverTitle>
          <PopoverDescription>
            Links to other sites open in a new tab by default.
          </PopoverDescription>
        </PopoverPanel>
      </Popover>
    </div>
  );
}

const fruits = ['Apple', 'Apricot', 'Banana', 'Blueberry', 'Cherry'];

export function ComboboxInstance({ initial }: { initial: string }) {
  const pinned = usePinnedOpen();
  return (
    <Combobox defaultInputValue={initial} items={fruits} {...pinned}>
      <ComboboxInput className="demo-field" placeholder="Pick a fruit" />
      <ComboboxContent>
        <ComboboxEmpty>No matches</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
