import type { ComponentDemo } from '../../components/types';
import { DropdownPreview, DropdownStates, SelectPreview, SelectStates } from './menus-previews';

export const dropdownMenuDemo: ComponentDemo = {
  stageClassName: 'stage-tall',
  statesNote:
    'One item in each state. Highlighted is forced with the data-highlighted attribute Base UI sets on hover and arrow keys.',
  Preview: DropdownPreview,
  States: DropdownStates,
};

export const selectDemo: ComponentDemo = {
  stageClassName: 'stage-tall',
  statesNote: 'One option in each state. Highlighted is forced with data-highlighted.',
  Preview: SelectPreview,
  States: SelectStates,
};
