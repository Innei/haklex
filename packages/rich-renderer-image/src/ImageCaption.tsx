import { useAtomValue } from 'jotai';
import type { MouseEvent } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';

import { captionTextAtom, toolbarVisibleAtom } from './atoms';
import { useImageHost } from './ImageHostContext';
import * as styles from './styles.css';
import { useImageActions } from './useImageActions';
import { useImageSelected } from './useImageSelection';

const captionClassName = `${styles.caption} ${styles.captionEditable} ${styles.semanticClassNames.caption}`;

export function ImageCaption() {
  const captionText = useAtomValue(captionTextAtom);
  const { handleSetCaption } = useImageActions();
  const [caret, setCaret] = useState<number | null>(null);
  const { labels } = useImageHost();
  const hovering = useAtomValue(toolbarVisibleAtom);
  const selected = useImageSelected();

  if (caret === null) {
    if (!captionText) {
      // An empty caption is offered only while the image has attention, so a page of images stays quiet.
      if (!hovering && !selected) return null;
      return (
        <figcaption className={`${captionClassName} ${styles.captionPlaceholder}`}>
          <button
            data-add-caption=""
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              setCaret(0);
            }}
          >
            {labels.addCaption}
          </button>
        </figcaption>
      );
    }
    return (
      <figcaption
        className={captionClassName}
        onClick={(event) => {
          event.stopPropagation();
          setCaret(caretOffset(event, captionText.length));
        }}
      >
        {captionText}
      </figcaption>
    );
  }

  const initial = captionText ?? '';
  return (
    <figcaption className={captionClassName}>
      <CaptionField
        caret={caret}
        initial={initial}
        label={labels.caption}
        onDone={(next) => {
          setCaret(null);
          if (next !== null && next !== initial) handleSetCaption(next);
        }}
      />
    </figcaption>
  );
}

interface CaptionFieldProps {
  caret: number;
  initial: string;
  label: string;
  onDone: (next: string | null) => void;
}

function CaptionField({ caret, initial, label, onDone }: CaptionFieldProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(initial);
  const valueRef = useRef(initial);
  const onDoneRef = useRef(onDone);
  const doneRef = useRef(false);

  useLayoutEffect(() => {
    onDoneRef.current = onDone;
  });

  useLayoutEffect(() => {
    const field = ref.current!;
    field.focus({ preventScroll: true });
    field.setSelectionRange(caret, caret);
  }, [caret]);

  useLayoutEffect(() => {
    const field = ref.current!;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [value]);

  useLayoutEffect(() => {
    const field = ref.current!;
    const finish = (next: string | null) => {
      if (doneRef.current) return;
      doneRef.current = true;
      onDoneRef.current(next);
    };
    // The editor root listens for keys and clipboard events natively, above any React handler;
    // left to bubble, Backspace or Enter here would edit the document around the image.
    const onKeyDown = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.isComposing) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        finish(valueRef.current);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        finish(null);
      }
    };
    const stop = (event: Event) => event.stopPropagation();
    const onBlur = () => finish(valueRef.current);
    field.addEventListener('keydown', onKeyDown);
    field.addEventListener('paste', stop);
    field.addEventListener('cut', stop);
    field.addEventListener('copy', stop);
    field.addEventListener('blur', onBlur);
    return () => {
      field.removeEventListener('keydown', onKeyDown);
      field.removeEventListener('paste', stop);
      field.removeEventListener('cut', stop);
      field.removeEventListener('copy', stop);
      field.removeEventListener('blur', onBlur);
    };
  }, []);

  return (
    <textarea
      aria-label={label}
      className={`${styles.captionField} ${styles.semanticClassNames.captionField}`}
      ref={ref}
      rows={1}
      value={value}
      onChange={(event) => {
        valueRef.current = event.target.value;
        setValue(event.target.value);
      }}
    />
  );
}

function caretOffset(event: MouseEvent<HTMLElement>, fallback: number): number {
  const doc = event.currentTarget.ownerDocument;
  const position = doc.caretPositionFromPoint?.(event.clientX, event.clientY);
  if (position && event.currentTarget.contains(position.offsetNode)) return position.offset;
  const range = doc.caretRangeFromPoint?.(event.clientX, event.clientY);
  if (range && event.currentTarget.contains(range.startContainer)) return range.startOffset;
  return fallback;
}
