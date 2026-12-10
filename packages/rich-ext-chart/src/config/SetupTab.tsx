import {
  ActionButton,
  Field,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@haklex/rich-editor-ui';
import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';

import { seriesColors } from '../palette.css';
import type { ChartSeries, ChartType } from '../types';
import { CHART_PALETTE_SIZE } from '../types';
import type { ChartTabProps } from './ChartConfigPanel';
import { CommitInput } from './CommitInput';
import * as s from './config.css';
import type { ChartDraft } from './spec-edit';
import { addSeries, dataFields, patchDraft, removeSeries, renameField } from './spec-edit';
import { useStableKeys } from './useStableKeys';
import { WaterfallFields } from './WaterfallFields';

const TYPE_ITEMS: { label: string; value: ChartType }[] = [
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
  { value: 'pie', label: 'Pie' },
];

const MORE_TYPES: { label: string; value: ChartType }[] = [
  { value: 'slope', label: 'Slope' },
  { value: 'treemap', label: 'Treemap' },
  { value: 'waffle', label: 'Waffle' },
  { value: 'split', label: 'Split bar' },
  { value: 'radar', label: 'Radar' },
  { value: 'beeswarm', label: 'Beeswarm' },
  { value: 'sunburst', label: 'Sunburst' },
  { value: 'waterfall', label: 'Waterfall' },
  { value: 'scatter', label: 'Scatter' },
];

const GROUPED: ChartType[] = ['treemap', 'beeswarm', 'sunburst', 'waterfall'];

export function SetupTab({ draft, onChange }: ChartTabProps) {
  const id = useId();
  const seriesKeys = new Set(draft.series.map((series) => series.key));
  const fields = dataFields(draft).filter((name) => name === draft.x || !seriesKeys.has(name));
  const seriesRows = useStableKeys(draft.series.length);
  const xOptions = draft.x && !fields.includes(draft.x) ? [draft.x, ...fields] : fields;

  return (
    <>
      <div className={s.field}>
        <span className={s.fieldLabel} id={`${id}-type`}>
          Type
        </span>
        <div aria-labelledby={`${id}-type`} role="group">
          <SegmentedControl
            fullWidth
            items={TYPE_ITEMS}
            value={draft.type ?? 'bar'}
            onChange={(type) => onChange(patchDraft(draft, { type }))}
          />
        </div>
        <Select
          value={MORE_TYPES.some((t) => t.value === draft.type) ? draft.type : null}
          onValueChange={(type) => {
            if (typeof type === 'string') onChange(patchDraft(draft, { type: type as ChartType }));
          }}
        >
          <SelectTrigger aria-label="More chart types" className={s.select}>
            <SelectValue placeholder="More types" />
          </SelectTrigger>
          <SelectContent>
            {MORE_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Field id={`${id}-title`} label="Title">
        <CommitInput
          id={`${id}-title`}
          value={draft.title ?? ''}
          onCommit={(title) => onChange(patchDraft(draft, { title }))}
        />
      </Field>
      <Field id={`${id}-x`} label="Category field (x)">
        <Select
          disabled={xOptions.length === 0}
          value={draft.x ?? null}
          onValueChange={(x) => {
            if (typeof x === 'string') onChange(patchDraft(draft, { x }));
          }}
        >
          <SelectTrigger className={s.select} id={`${id}-x`}>
            <SelectValue placeholder="No data" />
          </SelectTrigger>
          <SelectContent>
            {xOptions.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {draft.type && GROUPED.includes(draft.type) && (
        <Field id={`${id}-group`} label="Group field">
          <Select
            value={draft.group ?? null}
            onValueChange={(group) =>
              onChange(patchDraft(draft, { group: typeof group === 'string' ? group : undefined }))
            }
          >
            <SelectTrigger className={s.select} id={`${id}-group`}>
              <SelectValue placeholder="None" />
            </SelectTrigger>
            <SelectContent>
              {fields
                .filter((name) => name !== draft.x)
                .map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {draft.type === 'waterfall' ? (
        <WaterfallFields draft={draft} onChange={onChange} />
      ) : (
        <div className={s.field}>
          <span className={s.fieldLabel}>Series</span>
          {draft.series.map((series, index) => (
            <SeriesRow
              draft={draft}
              index={index}
              key={seriesRows.keys[index]}
              series={series}
              onChange={onChange}
              onRemove={() => {
                seriesRows.remove(index);
                onChange(removeSeries(draft, series.key));
              }}
            />
          ))}
          <ActionButton
            disabled={draft.series.length >= CHART_PALETTE_SIZE}
            size="md"
            variant="outline"
            onClick={() => {
              seriesRows.append();
              onChange(addSeries(draft));
            }}
          >
            <Plus />
            Add series
          </ActionButton>
        </div>
      )}
    </>
  );
}

interface SeriesRowProps extends ChartTabProps {
  index: number;
  onRemove: () => void;
  series: ChartSeries;
}

function SeriesRow({ draft, index, series, onChange, onRemove }: SeriesRowProps) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const n = index + 1;
  const color = series.color ?? n;

  const setSeries = (patch: Partial<ChartSeries>) => {
    const next: ChartDraft = {
      ...draft,
      series: draft.series.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    };
    onChange(next);
  };

  return (
    <>
      <div className={s.seriesRow}>
        <button
          aria-expanded={paletteOpen}
          aria-label={`Series ${n} color`}
          className={s.swatchButton}
          type="button"
          onClick={() => setPaletteOpen(!paletteOpen)}
        >
          <span
            className={s.swatch}
            style={{
              background: seriesColors[(color - 1 + CHART_PALETTE_SIZE) % CHART_PALETTE_SIZE],
            }}
          />
        </button>
        <CommitInput
          mono
          aria-label={`Series ${n} key`}
          className={s.seriesKey}
          value={series.key}
          onCommit={(key) => onChange(renameField(draft, series.key, key))}
        />
        <CommitInput
          aria-label={`Series ${n} label`}
          className={s.seriesLabel}
          placeholder={series.key}
          value={series.label ?? ''}
          onCommit={(label) => setSeries({ label: label || undefined })}
        />
        <ActionButton
          icon
          aria-label={`Remove series ${n}`}
          disabled={draft.series.length <= 1}
          size="md"
          onClick={onRemove}
        >
          <X />
        </ActionButton>
      </div>
      {paletteOpen && (
        <div className={s.palette}>
          {seriesColors.map((swatchColor, i) => (
            <button
              aria-label={`Color ${i + 1}`}
              aria-pressed={color === i + 1}
              className={s.paletteOption}
              key={swatchColor}
              type="button"
              onClick={() => {
                setSeries({ color: i + 1 });
                setPaletteOpen(false);
              }}
            >
              <span className={s.swatch} style={{ background: swatchColor }} />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
