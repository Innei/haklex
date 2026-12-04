import { ActionButton } from '@haklex/rich-editor-ui';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Copy,
  Group,
  Trash2,
  Ungroup,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { newElement, newLinearElement, newTextElement } from '../model/create';
import type { ElementStyle } from '../model/defaults';
import type { ExcalidrawElement } from '../scene/types';
import {
  bringForward,
  bringToFront,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  sendBackward,
  sendToBack,
  ungroupSelection,
} from './actions';
import * as css from './chrome.css';
import { getSelectedElements } from './selection-utils';
import type { WhiteboardStore } from './store';
import { useStore } from './store';
import {
  ARROW_TYPES,
  ARROWHEADS,
  BACKGROUND_COLORS,
  FILL_STYLES,
  FONT_FAMILIES,
  FONT_SIZES,
  ROUGHNESS,
  ROUNDNESS,
  SHADOWS,
  STROKE_COLORS,
  STROKE_STYLES,
  STROKE_WIDTHS,
  TEXT_ALIGNS,
} from './style-options';
import { applyStyle, getApplicableProps, getCommonValue } from './style-props';
import { Row, Segment } from './StyleControls';
import type { EditorState } from './types';

function previewElements(state: EditorState): ExcalidrawElement[] {
  const selected = getSelectedElements(state).filter(
    (el) => !(el.type === 'text' && el.containerId),
  );
  if (selected.length > 0) return selected;
  switch (state.tool) {
    case 'rectangle':
    case 'diamond':
    case 'ellipse': {
      return [newElement(state.tool, {}, state.currentStyle)];
    }
    case 'arrow':
    case 'line':
    case 'freedraw': {
      return state.tool === 'freedraw'
        ? [{ ...newElement('rectangle', {}), type: 'freedraw' } as unknown as ExcalidrawElement]
        : [newLinearElement(state.tool, {}, state.currentStyle)];
    }
    case 'text': {
      return [newTextElement({ text: '' }, state.currentStyle)];
    }
    default: {
      return [];
    }
  }
}

export function useStyleRows(store: WhiteboardStore): ReactNode[] | null {
  const state = useStore(store, (s) => s);
  if (state.editingTextId || state.selectionBox) return null;
  const elements = previewElements(state);
  if (elements.length === 0) return null;
  const props = getApplicableProps(elements);
  const hasSelection = state.selectedIds.size > 0;
  const value = (key: keyof ElementStyle | 'strokeColor') => getCommonValue(elements, key);
  const set = (patch: Partial<ElementStyle>) => applyStyle(store, patch);
  const swatches = (key: 'strokeColor' | 'backgroundColor', colors: string[]) => (
    <div className={css.options}>
      {colors.map((color) => (
        <button
          aria-label={color}
          aria-pressed={value(key) === color}
          className={`${css.swatch}${color === 'transparent' ? ` ${css.transparentSwatch}` : ''}`}
          data-swatch={`${key}:${color}`}
          key={color}
          style={color === 'transparent' ? undefined : { background: color }}
          type="button"
          onClick={() => set({ [key]: color })}
        />
      ))}
    </div>
  );
  const action = (label: string, icon: ReactNode, run: (s: WhiteboardStore) => void) => (
    <ActionButton
      icon
      aria-label={label}
      key={label}
      size="sm"
      title={label}
      variant="ghost"
      onClick={() => run(store)}
    >
      {icon}
    </ActionButton>
  );
  const grouped = elements.some((el) => (el.groupIds ?? []).length > 0);

  const rows: ReactNode[] = [];
  if (props.has('stroke'))
    rows.push(
      <Row key="stroke" label="Stroke">
        {swatches('strokeColor', STROKE_COLORS)}
      </Row>,
    );
  if (props.has('background'))
    rows.push(
      <Row key="background" label="Background">
        {swatches('backgroundColor', BACKGROUND_COLORS)}
      </Row>,
    );
  if (props.has('fillStyle'))
    rows.push(
      <Row key="fillStyle" label="Fill">
        <Segment
          choices={FILL_STYLES}
          current={value('fillStyle')}
          onPick={(v) => set({ fillStyle: v })}
        />
      </Row>,
    );
  if (props.has('strokeWidth'))
    rows.push(
      <Row key="strokeWidth" label="Stroke width">
        <Segment
          choices={STROKE_WIDTHS}
          current={value('strokeWidth')}
          onPick={(v) => set({ strokeWidth: v })}
        />
      </Row>,
    );
  if (props.has('strokeStyle'))
    rows.push(
      <Row key="strokeStyle" label="Stroke style">
        <Segment
          choices={STROKE_STYLES}
          current={value('strokeStyle')}
          onPick={(v) => set({ strokeStyle: v })}
        />
      </Row>,
    );
  if (props.has('roughness'))
    rows.push(
      <Row key="roughness" label="Sloppiness">
        <Segment
          choices={ROUGHNESS}
          current={value('roughness')}
          onPick={(v) => set({ roughness: v })}
        />
      </Row>,
    );
  if (props.has('roundness'))
    rows.push(
      <Row key="roundness" label="Edges">
        <Segment
          choices={ROUNDNESS}
          current={value('roundness')}
          onPick={(v) => set({ roundness: v })}
        />
      </Row>,
    );
  if (props.has('shadow'))
    rows.push(
      <Row key="shadow" label="Shadow" name="shadow">
        <Segment choices={SHADOWS} current={value('shadow')} onPick={(v) => set({ shadow: v })} />
      </Row>,
    );
  if (props.has('arrowType'))
    rows.push(
      <Row key="arrowType" label="Arrow type">
        <Segment
          choices={ARROW_TYPES}
          current={value('arrowType')}
          onPick={(v) => set({ arrowType: v })}
        />
      </Row>,
    );
  if (props.has('arrowheads'))
    rows.push(
      <Row key="arrowheads" label="Arrowheads">
        <Segment
          choices={ARROWHEADS}
          current={value('startArrowhead')}
          onPick={(v) => set({ startArrowhead: v })}
        />
        <Segment
          choices={ARROWHEADS}
          current={value('endArrowhead')}
          onPick={(v) => set({ endArrowhead: v })}
        />
      </Row>,
    );
  if (props.has('fontSize'))
    rows.push(
      <Row key="fontSize" label="Font size">
        <Segment
          choices={FONT_SIZES}
          current={value('fontSize')}
          onPick={(v) => set({ fontSize: v })}
        />
      </Row>,
    );
  if (props.has('fontFamily'))
    rows.push(
      <Row key="fontFamily" label="Font">
        <Segment
          choices={FONT_FAMILIES}
          current={value('fontFamily')}
          onPick={(v) => set({ fontFamily: v })}
        />
      </Row>,
    );
  if (props.has('textAlign'))
    rows.push(
      <Row key="textAlign" label="Align">
        <Segment
          choices={TEXT_ALIGNS}
          current={value('textAlign')}
          onPick={(v) => set({ textAlign: v })}
        />
      </Row>,
    );
  rows.push(
    <Row key="opacity" label="Opacity">
      <input
        aria-label="Opacity"
        className={css.range}
        max={100}
        min={0}
        step={10}
        type="range"
        value={typeof value('opacity') === 'number' ? (value('opacity') as number) : 100}
        onChange={(e) => set({ opacity: Number(e.target.value) })}
      />
    </Row>,
  );
  if (hasSelection) {
    rows.push(
      <Row key="layers" label="Layers">
        <div className={css.options}>
          {action('Send to back', <ArrowDownToLine />, sendToBack)}
          {action('Send backward', <ArrowDown />, sendBackward)}
          {action('Bring forward', <ArrowUp />, bringForward)}
          {action('Bring to front', <ArrowUpToLine />, bringToFront)}
        </div>
      </Row>,
      <Row key="actions" label="Actions">
        <div className={css.options}>
          {action('Duplicate', <Copy />, duplicateSelection)}
          {elements.length > 1 && action('Group', <Group />, groupSelection)}
          {grouped && action('Ungroup', <Ungroup />, ungroupSelection)}
          {action('Delete', <Trash2 />, deleteSelection)}
        </div>
      </Row>,
    );
  }
  return rows;
}
