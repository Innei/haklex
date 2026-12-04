import type { ComponentProps } from 'react';
import { useDeferredValue, useSyncExternalStore } from 'react';

import { Panel } from '../../components/Panel';
import { JsonPanel } from '../../components/workbench/JsonPanel';
import { LexicalRenderer } from '../../lexical';
import type { LiveEditorState } from './live-editor-store';

function useLiveValue(store: LiveEditorState) {
  return useDeferredValue(useSyncExternalStore(store.subscribe, store.get, store.get));
}

export function LiveJsonPanel({ store }: { store: LiveEditorState }) {
  const data = useLiveValue(store);
  return <JsonPanel data={data} note="Live EditorState. Updates as you type." />;
}

type RendererProps = Omit<ComponentProps<typeof LexicalRenderer>, 'value'>;

export function LiveRendererPanel({ store, ...props }: RendererProps & { store: LiveEditorState }) {
  const value = useLiveValue(store);
  return (
    <Panel badge={props.variant} title="Renderer (readonly)">
      <LexicalRenderer {...props} value={value} />
    </Panel>
  );
}
