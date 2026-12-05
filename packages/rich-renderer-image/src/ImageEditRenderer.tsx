import {
  imageDisplayCssVars,
  imageDisplayDataAttr,
  resolveImageDisplaySize,
} from '@haklex/rich-editor/nodes';
import { useRendererMode } from '@haklex/rich-editor/static';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useAtomValue, useSetAtom } from 'jotai';
import type { CSSProperties } from 'react';
import { useCallback } from 'react';

import {
  altTextAtom,
  captionTextAtom,
  displayWidthAtom,
  fixedHeightAtom,
  fixedWidthAtom,
  focusCaptionOnOpenAtom,
  frameStyleAtom,
  heightAtom,
  hoveringAtom,
  layoutAtom,
  loadStateAtom,
  metaOpenAtom,
  replaceOpenAtom,
  srcAtom,
  widthAtom,
  wrapperRefAtom,
} from './atoms';
import { ImageEditProvider } from './ImageEditContext';
import { ImageEditToolbar } from './ImageEditToolbar';
import { ImageRenderer, type ImageRendererInteractiveProps } from './ImageRenderer';
import { ReplacePopover } from './ReplacePopover';
import { ResizeHandles } from './ResizeHandles';
import * as styles from './styles.css';
import { useImageDragLayout } from './useImageDragLayout';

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
  const [editor] = useLexicalComposerContext();
  const editable = editor.isEditable();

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
  const setHovering = useSetAtom(hoveringAtom);
  const src = useAtomValue(srcAtom);
  const loadState = useAtomValue(loadStateAtom);
  const setLoadState = useSetAtom(loadStateAtom);
  const frameStyle = useAtomValue(frameStyleAtom);
  const altText = useAtomValue(altTextAtom);
  const width = useAtomValue(widthAtom);
  const height = useAtomValue(heightAtom);
  const captionText = useAtomValue(captionTextAtom);
  const setMetaOpen = useSetAtom(metaOpenAtom);
  const setReplaceOpen = useSetAtom(replaceOpenAtom);
  const setFocusCaptionOnOpen = useSetAtom(focusCaptionOnOpenAtom);
  const displayWidth = useAtomValue(displayWidthAtom);
  const fixedWidth = useAtomValue(fixedWidthAtom);
  const fixedHeight = useAtomValue(fixedHeightAtom);
  const layout = useAtomValue(layoutAtom);
  const displaySize = resolveImageDisplaySize({ displayWidth, fixedWidth, fixedHeight });
  const dragLayoutProps = useImageDragLayout();

  const handleCaptionClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const scrollY = window.scrollY;
      setReplaceOpen(false);
      setMetaOpen(true);
      setFocusCaptionOnOpen(true);
      // BaseUI Popover focus management may cause scroll; restore position
      requestAnimationFrame(() => {
        window.scrollTo({ top: scrollY });
      });
    },
    [setMetaOpen, setReplaceOpen, setFocusCaptionOnOpen],
  );

  const figureStyle = imageDisplayCssVars(displaySize) as CSSProperties | undefined;

  return (
    <div
      className={`${styles.editTrigger} ${styles.semanticClassNames.editTrigger}`}
      ref={wrapperRef}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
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
            style={frameStyle}
          >
            <img
              alt={altText}
              className={`${styles.image} ${loadState === 'loaded' ? styles.imageVisible : ''} ${styles.semanticClassNames.image}`}
              height={height}
              loading="lazy"
              src={src}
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
            {loadState === 'error' && (
              <span className={`${styles.errorBadge} ${styles.semanticClassNames.errorBadge}`}>
                Image failed to load
              </span>
            )}
            <ResizeHandles />
          </div>
          {captionText && (
            <figcaption
              className={`${styles.caption} ${styles.semanticClassNames.caption}`}
              onClick={handleCaptionClick}
            >
              {captionText}
            </figcaption>
          )}
        </figure>
      ) : (
        <ReplacePopover />
      )}

      {src && <ImageEditToolbar />}
    </div>
  );
}
