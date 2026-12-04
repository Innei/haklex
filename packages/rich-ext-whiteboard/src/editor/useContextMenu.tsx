import type { ReactNode } from 'react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { Point } from '../model/geometry';
import type { ContextMenuItem, ContextMenuItemsFn, ContextMenuRequest } from './context-menu';
import { contextMenuItems } from './context-menu';
import { ContextMenu } from './ContextMenu';
import type { WhiteboardStore } from './store';
import type { PointerInfo } from './tools/types';

interface OpenMenu {
  at: Point;
  items: ContextMenuItem[];
}

export function useContextMenu(
  store: WhiteboardStore,
  hostItems: ContextMenuItemsFn | undefined,
  onRequest?: (request: ContextMenuRequest) => void,
): { menu: ReactNode; open: (info: PointerInfo) => boolean } {
  const [state, setState] = useState<OpenMenu | null>(null);
  const hostItemsRef = useRef(hostItems);
  const onRequestRef = useRef(onRequest);
  useLayoutEffect(() => {
    hostItemsRef.current = hostItems;
    onRequestRef.current = onRequest;
  });

  const open = useCallback(
    (info: PointerInfo) => {
      const { editingRichTextId, editingTextId } = store.getState();
      if (editingTextId || editingRichTextId) return false;
      const items = contextMenuItems(store, info.scene, hostItemsRef.current);
      if (onRequestRef.current) {
        onRequestRef.current({ items, scenePoint: info.scene, screenPoint: info.screen });
        return true;
      }
      setState({ at: info.screen, items });
      return true;
    },
    [store],
  );
  const close = useCallback(() => setState(null), []);

  return {
    open,
    menu: state ? <ContextMenu at={state.at} items={state.items} onClose={close} /> : null,
  };
}
