import { getElementBounds, hitTestElement } from '../model/bounds';
import type { Bounds, Point } from '../model/geometry';
import { boundsContain } from '../model/geometry';
import type { ExcalidrawElement } from '../scene/types';
import type { EditorState } from './types';

export interface SelectionTarget {
  hitId: string;
  ids: string[];
}

const isAlive = (el: ExcalidrawElement) => !el.isDeleted;

export function isSelectable(el: ExcalidrawElement): boolean {
  return !el.isDeleted && !el.locked;
}

export function getContainerId(el: ExcalidrawElement): string | null {
  return el.type === 'text' ? (el.containerId ?? null) : null;
}

export function groupMembers(elements: readonly ExcalidrawElement[], groupId: string): string[] {
  return elements.filter((el) => isAlive(el) && el.groupIds?.includes(groupId)).map((el) => el.id);
}

function targetGroupFor(el: ExcalidrawElement, editingGroupId: string | null): string | null {
  const groups = el.groupIds ?? [];
  if (groups.length === 0) return null;
  const depth = editingGroupId ? groups.indexOf(editingGroupId) : -1;
  if (depth === 0) return null;
  return depth > 0 ? groups[depth - 1] : groups.at(-1)!;
}

export function selectionForElement(state: EditorState, el: ExcalidrawElement): string[] {
  const target = targetGroupFor(el, state.editingGroupId);
  if (!target) return [el.id];
  return groupMembers(state.elements, target);
}

export function getHitElement(
  elements: readonly ExcalidrawElement[],
  p: Point,
  tolerance: number,
  byId?: ReadonlyMap<string, ExcalidrawElement>,
): ExcalidrawElement | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (!isSelectable(el)) continue;
    if (!hitTestElement(el, p, tolerance)) continue;
    const containerId = getContainerId(el);
    if (!containerId) return el;
    const container = byId
      ? byId.get(containerId)
      : elements.find((candidate) => candidate.id === containerId);
    if (container && isSelectable(container)) return container;
    return el;
  }
  return null;
}

export function getSelectionTarget(
  state: EditorState,
  p: Point,
  tolerance: number,
): SelectionTarget | null {
  const hit = getHitElement(state.elements, p, tolerance);
  if (!hit) return null;
  return { hitId: hit.id, ids: selectionForElement(state, hit) };
}

export function withBoundText(
  elements: readonly ExcalidrawElement[],
  ids: ReadonlySet<string>,
): Set<string> {
  const out = new Set(ids);
  for (const el of elements) {
    const containerId = getContainerId(el);
    if (containerId && ids.has(containerId) && isAlive(el)) out.add(el.id);
  }
  return out;
}

export function selectInBox(state: EditorState, box: Bounds): Set<string> {
  const insideElements: ExcalidrawElement[] = [];
  const inside = new Set<string>();
  for (const el of state.elements) {
    if (!isSelectable(el) || getContainerId(el)) continue;
    if (boundsContain(box, getElementBounds(el))) {
      insideElements.push(el);
      inside.add(el.id);
    }
  }
  if (inside.size === 0) return new Set();

  const neededGroups = new Set<string>();
  for (const el of insideElements) {
    const group = targetGroupFor(el, state.editingGroupId);
    if (group) neededGroups.add(group);
  }

  let membersByGroup: Map<string, string[]> | null = null;
  if (neededGroups.size > 0) {
    membersByGroup = new Map();
    for (const el of state.elements) {
      if (!isAlive(el) || !el.groupIds || el.groupIds.length === 0) continue;
      for (const gid of el.groupIds) {
        if (!neededGroups.has(gid)) continue;
        let list = membersByGroup.get(gid);
        if (!list) {
          list = [];
          membersByGroup.set(gid, list);
        }
        list.push(el.id);
      }
    }
  }

  const result = new Set<string>();
  const checkedGroups = new Set<string>();
  for (const el of insideElements) {
    const group = targetGroupFor(el, state.editingGroupId);
    if (!group) {
      result.add(el.id);
      continue;
    }
    if (checkedGroups.has(group)) continue;
    checkedGroups.add(group);
    const members = membersByGroup!.get(group) ?? [el.id];
    if (members.every((member) => inside.has(member))) {
      for (const member of members) result.add(member);
    }
  }
  return result;
}

export function getSelectedElements(state: EditorState): ExcalidrawElement[] {
  return state.elements.filter((el) => isAlive(el) && state.selectedIds.has(el.id));
}
