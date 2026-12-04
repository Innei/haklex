import {
  EditorBlockContext,
  recyclerCanvas,
  recyclerContent,
  recyclerSlot,
  type Slot,
} from '@haklex/rich-editor/recycler';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import type { RendererSurfaceProps } from '../static-renderer/surface';
import { RendererRecycler } from './controller';
import { InitialRows } from './InitialRows';
import type { RendererVirtualizationOptions } from './plugin';

function RendererSlot({ controller, slot }: { controller: RendererRecycler; slot: Slot }) {
  const row = controller.rows[slot.index];
  const [host] = useState(() => {
    const host = document.createElement('div');
    host.style.display = 'contents';
    return host;
  });
  const mounted = slot.active || controller.preserve.has(slot.id);
  const binding = `${slot.generation}:${slot.active}`;
  const [settled, setSettled] = useState('');
  const content = useMemo(
    () => controller.document.render(slot.index, slot.id),
    [controller, slot.id, slot.index],
  );
  const context = useMemo(
    () => ({
      active: slot.active,
      blockId: row.id,
      editor: controller.document.editor,
      nodeState: (key?: string) => controller.nodeState(row.id, key),
      retain: () => {
        controller.retained.set(slot.id, (controller.retained.get(slot.id) ?? 0) + 1);
        let released = false;
        return () => {
          if (released) return;
          released = true;
          const count = (controller.retained.get(slot.id) ?? 1) - 1;
          if (count) controller.retained.set(slot.id, count);
          else controller.retained.delete(slot.id);
          controller.refresh(false);
        };
      },
    }),
    [controller, row.id, slot.active, slot.id],
  );
  const ref = useCallback(
    (element: HTMLDivElement | null) => controller.attach(slot, element),
    [controller, slot],
  );
  useLayoutEffect(() => controller.commitSlot(slot, host, mounted));
  useLayoutEffect(() => () => host.remove(), [host]);
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setSettled(binding));
    });
    return () => cancelAnimationFrame(frame);
  }, [binding]);
  return createPortal(
    <div
      className={recyclerSlot}
      data-pool={row.pool}
      data-restoring={binding !== settled ? '' : undefined}
      data-virtual-renderer-block={slot.active ? row.id : undefined}
      data-virtual-renderer-slot={slot.id}
      ref={ref}
      style={{
        display: slot.active ? undefined : 'none',
        transform: `translateY(${controller.slotOffset(slot)}px)`,
      }}
    >
      <div className={recyclerContent} data-virtual-renderer-content="">
        <EditorBlockContext value={context}>{mounted && content}</EditorBlockContext>
      </div>
    </div>,
    host,
    String(slot.id),
  );
}

function Contents({ controller }: { controller: RendererRecycler }) {
  const [, forceUpdate] = useReducer((version: number) => version + 1, 0);
  useLayoutEffect(() => controller.subscribe(forceUpdate), [controller]);
  useLayoutEffect(() => controller.commitLayout());
  return (
    <>
      {controller.pool.slots.map((slot) => (
        <RendererSlot controller={controller} key={slot.id} slot={slot} />
      ))}
    </>
  );
}

type RecyclerState = { controller: RendererRecycler } | { error: string };

function createRecycler(
  model: RendererSurfaceProps['document'],
  element: HTMLElement,
  options: RendererVirtualizationOptions,
): RecyclerState {
  try {
    return { controller: new RendererRecycler(model, element, options) };
  } catch (reason) {
    return { error: String(reason) };
  }
}

export function VirtualizedRenderer({
  document: model,
  options,
}: RendererSurfaceProps & { options: RendererVirtualizationOptions }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [recycler, setRecycler] = useState<RecyclerState | null>(null);
  const controller = recycler && 'controller' in recycler ? recycler.controller : null;
  const error = recycler && 'error' in recycler ? recycler.error : '';
  useEffect(() => {
    const element = canvasRef.current!;
    const result = createRecycler(model, element, options);
    setRecycler(result);
    if (!('controller' in result)) return;
    const instance = result.controller;
    Object.assign(element, { virtualRenderer: instance });
    return () => {
      instance.dispose();
      Reflect.deleteProperty(element, 'virtualRenderer');
    };
  }, [model, options]);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className={recyclerCanvas} data-virtual-renderer="" ref={canvasRef}>
        {controller ? <Contents controller={controller} /> : <InitialRows document={model} />}
      </div>
    </>
  );
}
