import { ColorPicker, SegmentedControl } from '@haklex/rich-editor-ui';
import { useState } from 'react';

const viewItems = [
  { value: 'preview', label: 'Preview' },
  { value: 'code', label: 'Code' },
  { value: 'split', label: 'Split' },
];

const viewItemsWithDisabled = [...viewItems.slice(0, 2), { ...viewItems[2], disabled: true }];

export function Segmented({ fullWidth, size }: { fullWidth?: boolean; size?: 'sm' | 'md' }) {
  const [value, setValue] = useState('preview');
  return (
    <SegmentedControl
      fullWidth={fullWidth}
      items={viewItems}
      size={size}
      value={value}
      onChange={setValue}
    />
  );
}

export function SegmentedDisabledItem() {
  return <SegmentedControl items={viewItemsWithDisabled} value="preview" onChange={() => {}} />;
}

export function ColorPickerPreview() {
  const [color, setColor] = useState('#2563eb');
  return (
    <div className="demo-center">
      <ColorPicker currentColor={color} onSelect={setColor} />
    </div>
  );
}
