import {
  LexicalComposerContext,
  useLexicalComposerContext,
} from '@lexical/react/LexicalComposerContext';
import {
  CAN_REDO_COMMAND,
  CAN_UNDO_COMMAND,
  COMMAND_PRIORITY_LOW,
  type LexicalEditor,
} from 'lexical';
import type { ReactNode } from 'react';
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import type { Surface } from './EditorSurfaceContext';
import { EditorSurfaceContext, useActiveEditor, useEditorSurface } from './EditorSurfaceContext';

interface Registration {
  priority: number;
  surface: Surface | null;
}
interface SurfaceLease {
  count: number;
  surface: Surface | null;
}
interface ActiveEditorState {
  documentEditor: LexicalEditor;
  editor: LexicalEditor | null;
  surface: Surface | null;
}

export function EditorSurfaceProvider({ children }: { children: ReactNode }) {
  const [documentEditor] = useLexicalComposerContext();
  const [surfaces, setSurfaces] = useState(() => new Map<string, Registration>());
  const [injections, setInjections] = useState(() => new Map<string, ReactNode>());
  const registerSurface = useCallback((key: string, surface: Surface | null, priority: number) => {
    setSurfaces((previous) => new Map(previous).set(key, { surface, priority }));
    return () =>
      setSurfaces((previous) => {
        const next = new Map(previous);
        next.delete(key);
        return next;
      });
  }, []);
  const registerPlugins = useCallback((key: string, plugins: ReactNode) => {
    setInjections((previous) => new Map(previous).set(key, plugins));
    return () =>
      setInjections((previous) => {
        const next = new Map(previous);
        next.delete(key);
        return next;
      });
  }, []);
  const requested = useMemo(() => {
    let selected: Registration | undefined;
    for (const entry of surfaces.values())
      if (!selected || entry.priority >= selected.priority) selected = entry;
    return selected?.surface ?? null;
  }, [surfaces]);
  const [lease, setLease] = useState<SurfaceLease>({ count: 0, surface: null });
  const leaseCountRef = useRef(0);
  const heldSurfaceRef = useRef<Surface | null>(null);
  const surface = lease.count > 0 ? lease.surface : requested;
  const currentSurfaceRef = useRef(surface);
  useLayoutEffect(() => {
    currentSurfaceRef.current = surface;
  });
  const retainSurface = useCallback(() => {
    const publish = () => {
      const count = leaseCountRef.current;
      const held = heldSurfaceRef.current;
      setLease((previous) =>
        previous.count === count && previous.surface === held ? previous : { count, surface: held },
      );
    };
    if (leaseCountRef.current++ === 0) heldSurfaceRef.current = currentSurfaceRef.current;
    publish();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      leaseCountRef.current--;
      publish();
    };
  }, []);

  // The standard surface edits the document editor directly; plugin surfaces report their own.
  const [active, setActive] = useState<ActiveEditorState>(() => ({
    documentEditor,
    surface,
    editor: surface ? null : documentEditor,
  }));
  if (active.surface !== surface || active.documentEditor !== documentEditor) {
    setActive({ documentEditor, surface, editor: surface ? null : documentEditor });
  }
  const activeEditor = active.editor;
  const activateEditor = useCallback(
    (owner: Surface | null, editor: LexicalEditor | null) =>
      setActive((previous) =>
        previous.surface === owner && previous.editor !== editor
          ? { ...previous, editor }
          : previous,
      ),
    [],
  );

  const activeEditorRef = useRef(activeEditor);
  useLayoutEffect(() => {
    activeEditorRef.current = activeEditor;
  });
  const historyRef = useRef({ undo: false, redo: false });
  useEffect(() => {
    const register = (command: typeof CAN_UNDO_COMMAND, key: 'undo' | 'redo') =>
      documentEditor.registerCommand(
        command,
        (value, fromEditor) => {
          if (fromEditor !== documentEditor) return false;
          historyRef.current[key] = value;
          const target = activeEditorRef.current;
          if (target && target !== documentEditor) target.dispatchCommand(command, value);
          return false;
        },
        COMMAND_PRIORITY_LOW,
      );
    const unregister = [register(CAN_UNDO_COMMAND, 'undo'), register(CAN_REDO_COMMAND, 'redo')];
    return () => unregister.forEach((dispose) => dispose());
  }, [documentEditor]);
  useEffect(() => {
    if (activeEditor && activeEditor !== documentEditor) {
      activeEditor.dispatchCommand(CAN_UNDO_COMMAND, historyRef.current.undo);
      activeEditor.dispatchCommand(CAN_REDO_COMMAND, historyRef.current.redo);
    }
  }, [activeEditor, documentEditor]);
  const plugins = useMemo(
    () => [...injections].map(([key, node]) => <Fragment key={key}>{node}</Fragment>),
    [injections],
  );
  const value = useMemo(
    () => ({
      surface,
      activeEditor,
      activateEditor,
      documentEditor,
      plugins,
      registerSurface,
      registerPlugins,
      retainSurface,
    }),
    [
      surface,
      activeEditor,
      documentEditor,
      activateEditor,
      plugins,
      registerSurface,
      registerPlugins,
      retainSurface,
    ],
  );
  return <EditorSurfaceContext value={value}>{children}</EditorSurfaceContext>;
}
/** Register an editing surface; null explicitly selects the standard surface. */
export function EditorSurfacePlugin({
  surface,
  priority = 0,
}: {
  surface: Surface | null;
  priority?: number;
}) {
  const id = useId();
  const { registerSurface } = useEditorSurface();
  useLayoutEffect(
    () => registerSurface(id, surface, priority),
    [id, priority, registerSurface, surface],
  );
  return null;
}
/** Mount DOM/selection plugins inside whichever editing surface is installed. */
export function EditorSurfacePlugins({ children }: { children: ReactNode }) {
  const id = useId();
  const { registerPlugins } = useEditorSurface();
  const [slot] = useState(() => createPluginSlot(children));
  useLayoutEffect(
    () => registerPlugins(id, <PluginSlotOutlet slot={slot} />),
    [id, registerPlugins, slot],
  );
  useLayoutEffect(() => slot.set(children), [children, slot]);
  return null;
}
interface PluginSlot {
  get: () => ReactNode;
  set: (children: ReactNode) => void;
  subscribe: (listener: () => void) => () => void;
}
function createPluginSlot(initial: ReactNode): PluginSlot {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (children) => {
      if (children === current) return;
      current = children;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
function PluginSlotOutlet({ slot }: { slot: PluginSlot }) {
  return useSyncExternalStore(slot.subscribe, slot.get, slot.get);
}
/** Keep document-level history/save outside this scope; toolbar actions belong inside it. */
export function ActiveEditorScope({ children }: { children: ReactNode }) {
  const [documentEditor, context] = useLexicalComposerContext();
  const activeEditor = useActiveEditor();
  const value = useMemo<[LexicalEditor, typeof context]>(
    () => [activeEditor ?? documentEditor, context],
    [activeEditor, context, documentEditor],
  );
  return <LexicalComposerContext value={value}>{children}</LexicalComposerContext>;
}
