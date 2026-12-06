import type { CSSProperties, FC } from 'react';
import { memo, use, useId, useMemo } from 'react';

import { getElementCenter } from '../model/bounds';
import { angleOf } from '../model/geometry';
import { resolveRichTextHeights } from '../model/richtext-layout';
import { hasShadow } from '../model/shadow';
import { SceneDarkContext, SceneHandFontContext } from './context';
import { ElementContent } from './elements';
import { computeSceneBounds, DARK_SCENE_FILTER, labelCuts } from './scene-utils';
import { ShadowFilter } from './shadow';
import type { BinaryFiles, ExcalidrawElement, ExcalidrawScene } from './types';

// Exact inverse of DARK_SCENE_FILTER, applied to embedded images so photos keep
// their colours while the drawing around them is inverted. CSS filters run in
// sRGB, so the SVG filter must too.
const CounterInvertFilter: FC<{ id: string }> = ({ id }) => (
  <filter colorInterpolationFilters="sRGB" id={id}>
    <feColorMatrix type="hueRotate" values="180" />
    <feColorMatrix
      type="matrix"
      values="-1.16279 0 0 0 1.081395 0 -1.16279 0 0 1.081395 0 0 -1.16279 0 1.081395 0 0 0 1 0"
    />
  </filter>
);

export type ElementPropsFn = (el: ExcalidrawElement) => Record<string, unknown> | undefined;

export interface SceneContentProps {
  dark?: boolean;
  elementProps?: ElementPropsFn;
  files?: BinaryFiles;
  handFontOverride?: string;
  hiddenIds?: ReadonlySet<string>;
  scene: ExcalidrawScene;
}

const isFrame = (el: ExcalidrawElement) => el.type === 'frame' || el.type === 'magicframe';

export const SceneContent: FC<SceneContentProps> = memo(
  ({ dark = false, elementProps, files, handFontOverride, hiddenIds, scene }) => {
    const elements = useMemo(
      () => resolveRichTextHeights(scene.elements.filter((el) => !el.isDeleted)),
      [scene.elements],
    );
    const inheritedHandFont = use(SceneHandFontContext);
    const handFont = handFontOverride ?? inheritedHandFont;
    const uid = useId().replaceAll(/[^\w-]/g, '');
    // One filter per scene: `url(#id)` resolves to the first match in the page, and
    // a match inside a hidden subtree may not render in every engine.
    const filterId = `rich-excalidraw-counter-invert-${uid}`;
    const darkContextValue = useMemo(() => (dark ? { filterId } : null), [dark, filterId]);
    const { anyShadow, cuts, frames, usedFrames } = useMemo(() => {
      const nextFrames = new Map(elements.filter(isFrame).map((f) => [f.id, f]));
      const nextUsedFrames = new Set(
        elements.map((el) => el.frameId).filter((id): id is string => !!id && nextFrames.has(id)),
      );
      return {
        frames: nextFrames,
        usedFrames: nextUsedFrames,
        anyShadow: elements.some(hasShadow),
        cuts: labelCuts(elements),
      };
    }, [elements]);
    const clipId = (frameId: string) =>
      `rich-excalidraw-frame-${uid}-${frameId.replaceAll(/[^\w-]/g, '')}`;
    const shadowId = `rich-excalidraw-shadow-${uid}`;
    const cutId = (id: string) => `rich-excalidraw-label-${uid}-${id.replaceAll(/[^\w-]/g, '')}`;
    const hasDefs = dark || usedFrames.size > 0 || anyShadow || cuts.size > 0;

    return (
      <SceneDarkContext value={darkContextValue}>
        <SceneHandFontContext value={handFont}>
          {hasDefs && (
            <defs>
              {dark && <CounterInvertFilter id={filterId} />}
              {anyShadow && <ShadowFilter dark={dark} id={shadowId} />}
              {[...usedFrames].map((id) => {
                const f = frames.get(id)!;
                return (
                  <clipPath id={clipId(id)} key={id}>
                    <rect height={f.height} width={f.width} x={f.x} y={f.y} />
                  </clipPath>
                );
              })}
              {[...cuts].map(([id, { area, hole }]) => (
                <mask
                  height={area[3]}
                  id={cutId(id)}
                  key={id}
                  maskUnits="userSpaceOnUse"
                  width={area[2]}
                  x={area[0]}
                  y={area[1]}
                >
                  <rect fill="#fff" height={area[3]} width={area[2]} x={area[0]} y={area[1]} />
                  <rect fill="#000" height={hole[3]} width={hole[2]} x={hole[0]} y={hole[1]} />
                </mask>
              ))}
            </defs>
          )}
          {elements.map((el) => {
            if (hiddenIds?.has(el.id)) return null;
            const drawn = (
              <ElementGroup
                el={el}
                extra={elementProps?.(el)}
                files={el.type === 'image' ? files : undefined}
                key={el.id}
              />
            );
            const element = cuts.has(el.id) ? (
              <g key={el.id} mask={`url(#${cutId(el.id)})`}>
                {drawn}
              </g>
            ) : (
              drawn
            );
            const group = hasShadow(el) ? (
              <g filter={`url(#${shadowId})`} key={el.id}>
                {element}
              </g>
            ) : (
              element
            );
            if (el.frameId && usedFrames.has(el.frameId)) {
              return (
                <g clipPath={`url(#${clipId(el.frameId)})`} key={el.id}>
                  {group}
                </g>
              );
            }
            return group;
          })}
        </SceneHandFontContext>
      </SceneDarkContext>
    );
  },
);
SceneContent.displayName = 'SceneContent';

interface SceneProps extends SceneContentProps {
  className?: string;
  style?: CSSProperties;
  theme?: 'light' | 'dark';
}

export const Scene: FC<SceneProps> = ({
  className,
  files,
  handFontOverride,
  scene,
  style,
  theme = 'light',
}) => {
  const elements = scene.elements.filter((el) => !el.isDeleted);
  const bounds = computeSceneBounds(elements);
  const isDark = theme === 'dark';

  return (
    <svg
      className={className}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      viewBox={`${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`}
      xmlns="http://www.w3.org/2000/svg"
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        ...(isDark ? { filter: DARK_SCENE_FILTER } : null),
        ...style,
      }}
    >
      <SceneContent
        dark={isDark}
        files={files ?? scene.files}
        handFontOverride={handFontOverride}
        scene={scene}
      />
    </svg>
  );
};

function shallowEqualRecord(
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown> | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!Object.is(a[k], b[k])) return false;
  }
  return true;
}

interface ElementGroupProps {
  el: ExcalidrawElement;
  extra?: Record<string, unknown>;
  files?: BinaryFiles;
}

const ElementGroup: FC<ElementGroupProps> = memo(
  ({ el, extra, files }) => {
    const angleDeg = (angleOf(el) * 180) / Math.PI;
    const [cx, cy] = getElementCenter(el);
    const transform = `translate(${el.x} ${el.y}) rotate(${angleDeg} ${cx - el.x} ${cy - el.y})`;

    return (
      <g
        data-cx={cx}
        data-cy={cy}
        data-id={el.id}
        data-type={el.type}
        opacity={el.opacity != null ? el.opacity / 100 : 1}
        transform={transform}
        {...extra}
      >
        <ElementContent el={el} files={files} />
      </g>
    );
  },
  (prev, next) =>
    prev.el === next.el && prev.files === next.files && shallowEqualRecord(prev.extra, next.extra),
);
ElementGroup.displayName = 'ElementGroup';
