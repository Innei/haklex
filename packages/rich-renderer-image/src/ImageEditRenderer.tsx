import {
  imageDisplayCssVars,
  imageDisplayDataAttr,
  resolveImageDisplaySize,
} from '@haklex/rich-editor/nodes';
import { useRendererMode } from '@haklex/rich-editor/static';
import { useLexicalEditable } from '@lexical/react/useLexicalEditable';
import { useAtomValue, useSetAtom } from 'jotai';
import type { CSSProperties } from 'react';
import { useEffect, useRef } from 'react';

import {
  altTextAtom,
  displayWidthAtom,
  fixedHeightAtom,
  fixedWidthAtom,
  frameStyleAtom,
  heightAtom,
  hoveringAtom,
  layoutAtom,
  loadStateAtom,
  reloadKeyAtom,
  srcAtom,
  widthAtom,
  wrapperRefAtom,
} from './atoms';
import { withReload } from './image-file';
import { ImageBrokenState } from './ImageBrokenState';
import { ImageCaption } from './ImageCaption';
import { ImageEditProvider } from './ImageEditContext';
import { ImageEditToolbar } from './ImageEditToolbar';
import { ImageRenderer, type ImageRendererInteractiveProps } from './ImageRenderer';
import { ImageReplaceState } from './ImageReplaceState';
import { ReplacePopover } from './ReplacePopover';
import { ResizeHandles } from './ResizeHandles';
import * as styles from './styles.css';
import { useImageDragLayout } from './useImageDragLayout';
import { useImageInputs } from './useImageInputs';
import { useWatchedImage } from './useWatchedImage';

const frameStateSemanticClass = {
  loading: styles.semanticClassNames.frameLoading,
  loaded: styles.semanticClassNames.frameLoaded,
  error: styles.semanticClassNames.frameError,
} as const;

export function ImageEditRenderer(props: ImageRendererInteractiveProps) {
  const mode = useRendererMode();

  if (mode !== 'editor') {
    return <ImageRenderer {...props} />;
  }

  return <ImageEditRendererInner {...props} />;
}

function ImageEditRendererInner({ onActivate, ref, ...props }: ImageRendererInteractiveProps) {
  const editable = useLexicalEditable();

  if (!editable) {
    return <ImageRenderer {...props} ref={ref} onActivate={onActivate} />;
  }

  return (
    <ImageEditProvider props={props} onActivate={onActivate}>
      <ImageEditContent />
    </ImageEditProvider>
  );
}

function ImageEditContent() {
  const wrapperRef = useAtomValue(wrapperRefAtom);
  const src = useAtomValue(srcAtom);
  const loadState = useAtomValue(loadStateAtom);
  const setLoadState = useSetAtom(loadStateAtom);
  const frameStyle = useAtomValue(frameStyleAtom);
  const altText = useAtomValue(altTextAtom);
  const width = useAtomValue(widthAtom);
  const height = useAtomValue(heightAtom);
  const displayWidth = useAtomValue(displayWidthAtom);
  const fixedWidth = useAtomValue(fixedWidthAtom);
  const fixedHeight = useAtomValue(fixedHeightAtom);
  const layout = useAtomValue(layoutAtom);
  const reloadKey = useAtomValue(reloadKeyAtom);
  const displaySize = resolveImageDisplaySize({ displayWidth, fixedWidth, fixedHeight });
  const dragLayoutProps = useImageDragLayout();
  useImageInputs();
  useWatchedImage();

  const hover = useToolbarHover();
  const figureStyle = imageDisplayCssVars(displaySize) as CSSProperties | undefined;

  return (
    <div
      className={`${styles.editTrigger} ${styles.semanticClassNames.editTrigger}`}
      ref={wrapperRef}
      onMouseEnter={hover.enter}
      onMouseLeave={hover.leave}
    >
      {src ? (
        <figure
          className={`${styles.root} ${styles.semanticClassNames.root}`}
          data-display={imageDisplayDataAttr(displaySize)}
          data-layout={layout}
          style={figureStyle}
          {...dragLayoutProps}
        >
          <div
            className={`${styles.frame} ${styles.semanticClassNames.frame} ${styles.frameEditMode} ${styles.imageState[loadState]} ${frameStateSemanticClass[loadState]}`.trim()}
            data-broken={loadState === 'error' ? '' : undefined}
            style={frameStyle}
          >
            <img
              alt={altText}
              className={`${styles.image} ${loadState === 'loaded' ? styles.imageVisible : ''} ${styles.semanticClassNames.image}`}
              height={height}
              loading="lazy"
              src={withReload(src, reloadKey)}
              width={width}
              style={
                displaySize.mode === 'fixed-height'
                  ? { width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '100%' }
                  : undefined
              }
              onError={() => setLoadState('error')}
              onLoad={() => setLoadState('loaded')}
            />
            {loadState === 'loading' && (
              <span className={`${styles.loader} ${styles.semanticClassNames.loader}`} />
            )}
            {loadState === 'error' && <ImageBrokenState />}
            <ResizeHandles />
            <ImageReplaceState />
          </div>
          <ImageCaption />
        </figure>
      ) : (
        <ReplacePopover />
      )}

      {src && <ImageEditToolbar />}
    </div>
  );
}

const HOVER_GRACE_MS = 160;

// The pointer crosses a strip outside the wrapper on its way up to the toolbar, so leaving
// only hides after a grace period that re-entering, the toolbar included, cancels.
function useToolbarHover() {
  const setHovering = useSetAtom(hoveringAtom);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  return {
    enter: () => {
      clearTimeout(timerRef.current);
      setHovering(true);
    },
    leave: () => {
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setHovering(false), HOVER_GRACE_MS);
    },
  };
}
