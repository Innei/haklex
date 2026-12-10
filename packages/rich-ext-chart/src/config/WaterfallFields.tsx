import {
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@haklex/rich-editor-ui';
import { useId } from 'react';

import type { ChartTabProps } from './ChartConfigPanel';
import * as s from './config.css';
import { dataFields, patchDraft, setWaterfallField } from './spec-edit';

const NONE = '\u0000none';

function FieldSelect({
  id,
  label,
  name,
  options,
  value,
  optional,
  onPick,
}: {
  id: string;
  label: string;
  name: string;
  onPick: (value: string | undefined) => void;
  optional?: boolean;
  options: string[];
  value: string | undefined;
}) {
  return (
    <Field id={id} label={label}>
      <Select
        value={value ?? (optional ? NONE : null)}
        onValueChange={(next) => {
          if (typeof next === 'string') onPick(next === NONE ? undefined : next);
        }}
      >
        <SelectTrigger className={s.select} data-waterfall-field={name} id={id}>
          <SelectValue placeholder="None" />
        </SelectTrigger>
        <SelectContent>
          {optional && <SelectItem value={NONE}>None</SelectItem>}
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function WaterfallFields({ draft, onChange }: ChartTabProps) {
  const id = useId();
  const fields = dataFields(draft).filter((name) => name !== draft.x);
  return (
    <>
      <div className={s.pair}>
        <FieldSelect
          id={`${id}-start`}
          label="Start field"
          name="start"
          options={fields}
          value={draft.series[0]?.key}
          onPick={(key) => key && onChange(setWaterfallField(draft, 0, key))}
        />
        <FieldSelect
          id={`${id}-end`}
          label="End field"
          name="end"
          options={fields}
          value={draft.series[1]?.key}
          onPick={(key) => key && onChange(setWaterfallField(draft, 1, key))}
        />
      </div>
      <FieldSelect
        optional
        id={`${id}-lane`}
        label="Lane field"
        name="lane"
        options={fields}
        value={draft.lane}
        onPick={(lane) => onChange(patchDraft(draft, { lane }))}
      />
      <FieldSelect
        optional
        id={`${id}-rowKey`}
        label="Row key field"
        name="rowKey"
        options={dataFields(draft)}
        value={draft.rowKey}
        onPick={(rowKey) => onChange(patchDraft(draft, { rowKey }))}
      />
    </>
  );
}
