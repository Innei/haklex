import { $isImageNode } from '@haklex/rich-editor/nodes';
import type { LiveApply } from '@haklex/rich-editor-ui';
import {
  ActionButton,
  AnimatedCheckbox,
  Popover,
  PopoverPanel,
  PopoverTrigger,
  TextInput,
  useLiveEdit,
} from '@haklex/rich-editor-ui';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useAtom, useAtomValue, useStore } from 'jotai';
import { $getNearestNodeFromDOMNode, HISTORY_MERGE_TAG } from 'lexical';
import { useCallback, useId, useMemo, useRef, useState } from 'react';

import { altTextAtom, decorativeAtom, openPanelAtom, wrapperRefAtom } from './atoms';
import * as controls from './controls.css';
import { useImageHost } from './ImageHostContext';
import { stopMouseDown } from './stop-mouse-down';
import * as styles from './styles.css';

interface AltValues {
  altText: string;
}

function useSetDecorative() {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  return useCallback(
    (decorative: boolean) => {
      const wrapper = store.get(wrapperRefAtom).current;
      if (!wrapper) return;
      editor.update(
        () => {
          const node = $getNearestNodeFromDOMNode(wrapper);
          if (!$isImageNode(node)) return;
          node.setDecorative(decorative);
          // A decorative image has no alt text, so screen readers skip it.
          if (decorative) node.setAltText('');
        },
        { tag: 'skip-scroll-into-view' },
      );
    },
    [editor, store],
  );
}

function useApplyAlt(): LiveApply<AltValues> {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  return useCallback(
    (patch, merge) => {
      const wrapper = store.get(wrapperRefAtom).current;
      if (!wrapper || patch.altText === undefined) return;
      editor.update(
        () => {
          const node = $getNearestNodeFromDOMNode(wrapper);
          if ($isImageNode(node)) node.setAltText(patch.altText!);
        },
        { tag: merge ? [HISTORY_MERGE_TAG, 'skip-scroll-into-view'] : 'skip-scroll-into-view' },
      );
    },
    [editor, store],
  );
}

export function ImageAltControl() {
  const { labels, onAction } = useImageHost();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useAtom(openPanelAtom);
  const altText = useAtomValue(altTextAtom);
  const decorative = useAtomValue(decorativeAtom);
  const setDecorative = useSetDecorative();
  const open = panel === 'alt';
  const values = useMemo(() => ({ altText }), [altText]);
  const { apply, revert } = useLiveEdit(values, open, useApplyAlt());
  const [draft, setDraft] = useState(altText);
  // What the image said when the popover opened, to tell an edit from a look.
  const [openedWith, setOpenedWith] = useState({ altText, decorative });

  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setDraft(altText);
      setOpenedWith({ altText, decorative });
    }
  }
  const missing = !altText && !decorative;

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (!next && details?.reason === 'escape-key') revert();
        if (
          !next &&
          (altText !== openedWith.altText || decorative !== openedWith.decorative) &&
          details?.reason !== 'escape-key'
        )
          onAction?.('alt', 'toolbar');
        setPanel(next ? 'alt' : null);
      }}
    >
      <PopoverTrigger
        render={
          <ActionButton
            aria-label={missing ? `${labels.alt}, ${labels.altMissing}` : labels.alt}
            className={`${styles.textButton} ${controls.triggerButton}`}
            size="md"
            onMouseDown={stopMouseDown}
          >
            <span>{labels.alt}</span>
            {missing && <span className={controls.altMissingDot} data-alt-missing="" />}
          </ActionButton>
        }
      />
      <PopoverPanel className={controls.panel} initialFocus={inputRef} side="bottom" size="md">
        <div className={controls.panelSection}>
          <label className={controls.panelLabel} htmlFor={`${id}-alt`}>
            {labels.alt}
          </label>
          <TextInput
            disabled={decorative}
            id={`${id}-alt`}
            placeholder={labels.altPlaceholder}
            ref={inputRef}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              apply({ altText: event.target.value });
            }}
          />
        </div>
        <div className={controls.panelSection}>
          <AnimatedCheckbox
            checked={decorative}
            description={labels.decorativeHint}
            label={labels.decorative}
            onChange={(checked) => {
              setDecorative(checked);
              if (checked) setDraft('');
            }}
          />
        </div>
        <div className={controls.panelHint}>{labels.altHint}</div>
      </PopoverPanel>
    </Popover>
  );
}
