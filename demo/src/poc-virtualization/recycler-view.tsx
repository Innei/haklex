import { RichRenderer } from '@haklex/rich-compose';
import type { ImageRendererProps } from '@haklex/rich-editor/renderers';
import {
  ColorSchemeProvider,
  FootnoteDefinitionsProvider,
  getVariantClass,
  NestedContentRendererProvider,
  RendererConfigProvider,
} from '@haklex/rich-editor/static';
import type { DynamicHostRendererProps } from '@haklex/rich-ext-dynamic/static';
import { DynamicNode } from '@haklex/rich-ext-dynamic/static';
import { ImageRenderer } from '@haklex/rich-renderer-image/static';
import { PortalThemeProvider } from '@haklex/rich-style-token';
import type { ReactElement, ReactNode } from 'react';
import {
  createContext,
  createElement,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';

import type { BuiltinNodeRenderer } from '../../../packages/rich-compose/src/static-renderer/types';
import type {
  DynamicMountHandle,
  DynamicMountInput,
} from '../../../packages/rich-dynamic-protocol/src';
import { isDynamicComponentModule } from '../../../packages/rich-dynamic-protocol/src';
import { isAllowedDynamicUrl } from '../fixtures/dynamic-catalog';
import type { RecyclerModel, Slot } from './recycler-model';

interface Binding {
  active: boolean;
  id: string;
  model: RecyclerModel;
}
const BindingContext = createContext<Binding | null>(null);
function useBinding() {
  return use(BindingContext)!;
}

const bump = (value: number) => value + 1;

/** Flattens nested child arrays and re-keys every child by its position path. */
function stableChildren(children: ReactNode, path: string): ReactNode[] {
  const result: ReactNode[] = [];
  const visit = (child: ReactNode) => {
    if (Array.isArray(child)) {
      for (const item of child) visit(item);
      return;
    }
    result.push(stableKeys(child, `${path}.${result.length}`));
  };
  visit(children);
  return result;
}

function stableKeys(node: ReactNode, path = '0'): ReactNode {
  if (!isValidElement<{ children?: ReactNode }>(node)) return node;
  const { children, ...props } = node.props;
  if (children === undefined) return createElement(node.type, { ...props, key: path });
  return createElement(node.type, { ...props, key: path }, stableChildren(children, path));
}

function PooledDetails({
  element,
  path,
  initialOpen,
}: {
  element: ReactNode;
  path: string;
  initialOpen: boolean;
}) {
  const { id, model, active } = useBinding();
  const [, redraw] = useReducer(bump, 0);
  const open = model.state(id).details[path] ?? initialOpen;
  const rendered = stableKeys(element) as ReactElement<Record<string, unknown>>;
  return createElement(rendered.type, {
    ...rendered.props,
    'key': rendered.key ?? undefined,
    'data-details-path': path,
    'data-details-owner': id,
    open,
    'onToggle': (event: { currentTarget: HTMLDetailsElement }) => {
      if (!active || event.currentTarget.dataset.detailsOwner !== id) return;
      model.state(id).details[path] = event.currentTarget.open;
      redraw();
    },
  });
}

function PooledImage(props: ImageRendererProps) {
  const { id, model, active } = useBinding();
  const [, redraw] = useReducer(bump, 0);
  const delayed = props.altText.startsWith('delayed-');
  const ready = !delayed || model.state(id).imageReady;
  useEffect(() => {
    if (!active || ready) return;
    const timer = setTimeout(
      () => {
        model.state(id).imageReady = true;
        redraw();
      },
      500 + (Number(props.altText.split('-')[1]) % 7) * 170,
    );
    return () => clearTimeout(timer);
  }, [active, id, model, props.altText, ready]);
  return (
    <ImageRenderer
      {...props}
      src={
        ready
          ? props.src
          : 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="24" height="16"/%3E'
      }
    />
  );
}

interface DynamicLoad {
  error: string;
  model: RecyclerModel;
  url: string;
}

function PooledDynamic({ url, componentProps, initialHeight }: DynamicHostRendererProps) {
  const { id, model, active } = useBinding();
  const hostRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<DynamicMountHandle | null>(null);
  const ownerRef = useRef<string | undefined>(undefined);
  const theme = useTheme();
  const latestRef = useRef({
    id,
    initialHeight,
    input: { props: componentProps, host: { theme } } as DynamicMountInput,
  });
  // Declared before the bind effect so it always sees this render's values.
  useLayoutEffect(() => {
    latestRef.current = { id, initialHeight, input: { props: componentProps, host: { theme } } };
  });
  const urlAllowed = isAllowedDynamicUrl(url);
  // Load outcome of the widget mounted for this url/model; a newer mount starts out loading.
  const [load, setLoad] = useState<DynamicLoad | null>(null);
  const currentLoad = load && load.url === url && load.model === model ? load : null;
  const error = urlAllowed ? (currentLoad?.error ?? '') : '组件 URL 不在本机测试目录内';
  const loaded = currentLoad !== null && !currentLoad.error;
  const propsJson = JSON.stringify(componentProps);
  const capture = useCallback(() => {
    if (handleRef.current?.getState && ownerRef.current)
      model.state(ownerRef.current).dynamic = handleRef.current.getState();
  }, [model]);
  const bind = useCallback(() => {
    const widget = handleRef.current;
    if (!widget) return;
    capture();
    const next = latestRef.current;
    widget.update?.(next.input);
    widget.setState!(model.state(next.id).dynamic);
    ownerRef.current = next.id;
    model.recordWidgetBind();
  }, [capture, model]);

  useLayoutEffect(() => {
    if (active) bind();
    else capture();
    return capture;
  }, [active, bind, capture, id, propsJson, theme]);

  useEffect(() => {
    if (!urlAllowed) return;
    let cancelled = false;
    const host = hostRef.current!;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    shadow.replaceChildren();
    const container = document.createElement('div');
    container.style.minHeight = `${latestRef.current.initialHeight}px`;
    shadow.append(container);
    import(/* @vite-ignore */ url)
      .then((module) => {
        if (cancelled) return;
        if (!isDynamicComponentModule(module.default)) throw new Error('组件没有实现 mount 协议');
        const widget = module.default.mount(container, latestRef.current.input);
        if (!widget.getState || !widget.setState) {
          widget.unmount();
          throw new Error('此组件没有实现运行状态保存与恢复');
        }
        handleRef.current = widget;
        widget.setState(model.state(latestRef.current.id).dynamic);
        ownerRef.current = latestRef.current.id;
        model.recordWidgetMount();
        setLoad({ error: '', model, url });
      })
      .catch((reason: unknown) => {
        if (!cancelled) setLoad({ error: String(reason), model, url });
      });
    return () => {
      cancelled = true;
      capture();
      handleRef.current?.unmount();
      if (handleRef.current) model.recordWidgetUnmount();
      handleRef.current = null;
      ownerRef.current = undefined;
    };
  }, [capture, model, url, urlAllowed]);
  return (
    <div className="rich-dynamic-root" style={{ minHeight: initialHeight }}>
      <div className="rich-dynamic-host" ref={hostRef} />
      {error ? (
        <p role="alert">{error}</p>
      ) : !loaded ? (
        <p className="recycler-loading">正在加载交互组件…</p>
      ) : null}
    </div>
  );
}

const ThemeContext = createContext<'light' | 'dark'>('light');
function useTheme() {
  return use(ThemeContext);
}
const rendererConfig = { Image: PooledImage, Dynamic: PooledDynamic };
const extraNodes = [DynamicNode];

function PoolSlot({ slot, model }: { slot: Slot; model: RecyclerModel }) {
  const plan = model.plan;
  const slotIndex = slot.index;
  const row = plan.rows[slotIndex];
  const binding = `${slot.generation}:${slot.active}`;
  const [settled, setSettled] = useState('');
  useLayoutEffect(() => {
    // Paint the restored state once before enabling user-triggered transitions.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setSettled(binding));
    });
    return () => cancelAnimationFrame(frame);
  }, [binding]);
  const content = useMemo(() => {
    model.recordRender();
    const overrides: Record<string, BuiltinNodeRenderer> = {
      details: (node, key, _children, renderDefault) => (
        <PooledDetails
          element={renderDefault()}
          initialOpen={Boolean(node.open)}
          key={key}
          path={row.paths.get(key) ?? '0'}
        />
      ),
    };
    return stableKeys(plan.render(slotIndex, overrides));
  }, [model, plan, row, slotIndex]);
  const value = useMemo(
    () => ({ id: row.id, model, active: slot.active }),
    [model, row.id, slot.active],
  );
  const ref = useCallback(
    (element: HTMLDivElement | null) => model.attach(slot, element),
    [model, slot],
  );
  useLayoutEffect(() => {
    model.setBeforeRelease(slot, () => {
      for (const details of slot.element?.querySelectorAll<HTMLDetailsElement>(
        'details[data-details-path]',
      ) ?? []) {
        if (details.dataset.detailsOwner === row.id)
          model.state(row.id).details[details.dataset.detailsPath!] = details.open;
      }
    });
    model.commit(slot);
    return () => {
      model.setBeforeRelease(slot, undefined);
    };
  }, [model, row, slot, slot.active, slot.generation]);
  return (
    <div
      className="recycler-slot"
      data-generation={slot.generation}
      data-pool={slot.pool}
      data-probe-block={slot.active ? row.id : undefined}
      data-recycler-restoring={settled !== binding ? '' : undefined}
      data-slot-id={slot.id}
      ref={ref}
      style={{
        display: slot.active ? undefined : 'none',
        transform: `translateY(${model.heights.offset(slot.index)}px)`,
      }}
    >
      <BindingContext value={value}>{content}</BindingContext>
    </div>
  );
}

export function RecyclerContents({
  model,
  theme,
}: {
  model: RecyclerModel;
  theme: 'light' | 'dark';
}) {
  const [, update] = useReducer(bump, 0);
  useLayoutEffect(() => model.subscribe(update), [model]);
  const nested = useCallback(
    (value: Parameters<typeof RichRenderer>[0]['value']) => (
      <RichRenderer
        extraNodes={extraNodes}
        rendererConfig={rendererConfig}
        theme={theme}
        value={value}
      />
    ),
    [theme],
  );
  return (
    <ThemeContext value={theme}>
      <PortalThemeProvider className={getVariantClass('article')} theme={theme}>
        <ColorSchemeProvider colorScheme={theme}>
          <RendererConfigProvider config={rendererConfig} mode="renderer" variant="article">
            <FootnoteDefinitionsProvider
              definitions={model.plan.footnotes.definitions}
              displayNumberMap={model.plan.footnotes.displayNumberMap}
            >
              <NestedContentRendererProvider value={nested}>
                <div className={`rich-content ${getVariantClass('article')}`} data-theme={theme}>
                  {model.pool.slots.map((slot) => (
                    <PoolSlot key={slot.id} model={model} slot={slot} />
                  ))}
                </div>
              </NestedContentRendererProvider>
            </FootnoteDefinitionsProvider>
          </RendererConfigProvider>
        </ColorSchemeProvider>
      </PortalThemeProvider>
    </ThemeContext>
  );
}
