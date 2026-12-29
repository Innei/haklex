import { ActionButton } from '@haklex/rich-editor-ui';
import { useAtomValue } from 'jotai';
import { ImageUp, LoaderCircle, TriangleAlert } from 'lucide-react';

import { dropTargetAtom, replaceStateAtom } from './atoms';
import * as controls from './controls.css';
import { useImageHost } from './ImageHostContext';
import { stopMouseDown } from './stop-mouse-down';
import { useReplaceImage } from './useReplaceImage';

/** Over the old image while its replacement is saved, or after saving failed. */
export function ImageReplaceState() {
  const state = useAtomValue(replaceStateAtom);
  const dropTarget = useAtomValue(dropTargetAtom);
  const { labels } = useImageHost();
  const { cancel, dismiss, retry } = useReplaceImage();
  if (!state) {
    if (!dropTarget) return null;
    return (
      <div className={`${controls.overlay} ${controls.dropOverlay}`} data-replace-state="drop">
        <span className={controls.chip}>
          <ImageUp className={controls.chipIcon} />
          {labels.dropToReplace}
        </span>
      </div>
    );
  }

  if (state.status === 'saving') {
    const percent = state.progress === undefined ? null : Math.round(state.progress * 100);
    return (
      <div className={controls.overlay} data-replace-state="saving" onMouseDown={stopMouseDown}>
        <span className={controls.chip} role="status">
          <LoaderCircle className={controls.spin} />
          {labels.saving(state.name)}
          {percent !== null && <span className={controls.percent}>{`${percent}%`}</span>}
        </span>
        {percent !== null && (
          <span className={controls.bar}>
            <span className={controls.barFill} style={{ width: `${percent}%` }} />
          </span>
        )}
        <ActionButton size="md" variant="outline" onClick={cancel}>
          {labels.cancel}
        </ActionButton>
      </div>
    );
  }

  return (
    <div className={controls.overlay} data-replace-state="failed" onMouseDown={stopMouseDown}>
      <span className={`${controls.chip} ${controls.chipError}`} role="alert">
        <TriangleAlert className={controls.chipIcon} />
        {labels.saveFailed(state.name, state.reason)}
      </span>
      <span className={controls.overlayActions}>
        {state.retryable && (
          <ActionButton data-action="retry" size="md" variant="solid" onClick={retry}>
            {labels.tryAgain}
          </ActionButton>
        )}
        <ActionButton
          data-action="keep"
          size="md"
          variant={state.retryable ? 'outline' : 'solid'}
          onClick={dismiss}
        >
          {labels.keepCurrent}
        </ActionButton>
      </span>
    </div>
  );
}
