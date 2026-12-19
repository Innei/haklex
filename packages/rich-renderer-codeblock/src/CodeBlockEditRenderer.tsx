import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { Compartment, EditorSelection, EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import {
  getThemeExtensions,
  isOnFirstLine,
  isOnLastLine,
  loadLanguageExtension,
} from '@haklex/cm-editor';
import type { CodeBlockRendererProps } from '@haklex/rich-editor/renderers';
import { useColorScheme, useVariant } from '@haklex/rich-editor/static';
import type { ComponentType } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { CodeBlockCard } from './CodeBlockCard';
import { normalizeLanguage } from './constants';
import { LanguageCombobox } from './LanguageCombobox';
import * as styles from './styles.css';

function stopHandledEvent(event: KeyboardEvent) {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}

export const CodeBlockEditRenderer: ComponentType<CodeBlockRendererProps> = ({
  code,
  language,
  showLineNumbers: showLineNumbersProp,
  editable = false,
  selected = false,
  cursorPlacement = 'start',
  onCodeChange,
  onLanguageChange,
  onDelete,
  onExitBlock,
}) => {
  const variant = useVariant();
  const colorScheme = useColorScheme();
  const showLineNumbers = showLineNumbersProp ?? (variant !== 'comment' && variant !== 'chat');
  const normalizedLanguage = normalizeLanguage(language);
  const [mounted, setMounted] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<EditorView | null>(null);
  const suppressChangeRef = useRef(false);

  const editableRef = useRef(editable);
  const onCodeChangeRef = useRef(onCodeChange);
  const onDeleteRef = useRef(onDelete);
  const onExitBlockRef = useRef(onExitBlock);
  useLayoutEffect(() => {
    editableRef.current = editable;
    onCodeChangeRef.current = onCodeChange;
    onDeleteRef.current = onDelete;
    onExitBlockRef.current = onExitBlock;
  });

  const [languageCompartment] = useState(() => new Compartment());
  const [editableCompartment] = useState(() => new Compartment());
  const [lineNumbersCompartment] = useState(() => new Compartment());
  const [themeCompartment] = useState(() => new Compartment());

  // The view is created once; later prop changes are applied by the
  // reconfigure effects below, so only the values at mount are read here.
  const createEditor = useEffectEvent(
    (container: HTMLDivElement) =>
      new EditorView({
        parent: container,
        state: EditorState.create({
          doc: code,
          extensions: [
            history(),
            keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
            EditorView.updateListener.of((update) => {
              if (!update.docChanged || suppressChangeRef.current) return;
              onCodeChangeRef.current?.(update.state.doc.toString());
            }),
            Prec.high(
              EditorView.domEventHandlers({
                keydown: (event, view) => {
                  if (!editableRef.current) return false;

                  // Prevent Lexical root key commands from handling keystrokes while
                  // focus is inside CodeMirror.
                  event.stopPropagation();

                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                    stopHandledEvent(event);
                    onExitBlockRef.current?.('after');
                    return true;
                  }

                  if (event.key === 'Backspace' && view.state.doc.length === 0) {
                    stopHandledEvent(event);
                    onDeleteRef.current?.();
                    return true;
                  }

                  if (event.key === 'ArrowUp' && isOnFirstLine(view)) {
                    stopHandledEvent(event);
                    onExitBlockRef.current?.('before');
                    return true;
                  }

                  if (event.key === 'ArrowDown' && isOnLastLine(view)) {
                    stopHandledEvent(event);
                    onExitBlockRef.current?.('after');
                    return true;
                  }

                  return false;
                },
              }),
            ),
            editableCompartment.of([
              EditorView.editable.of(editable),
              EditorState.readOnly.of(!editable),
            ]),
            lineNumbersCompartment.of(showLineNumbers ? lineNumbers() : []),
            themeCompartment.of(getThemeExtensions(colorScheme)),
            languageCompartment.of([]),
          ],
        }),
      }),
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const editor = createEditor(container);

    editorRef.current = editor;
    setMounted(true);

    return () => {
      editor.destroy();
      editorRef.current = null;
      setMounted(false);
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.dispatch({
      effects: editableCompartment.reconfigure([
        EditorView.editable.of(editable),
        EditorState.readOnly.of(!editable),
      ]),
    });
  }, [editable, editableCompartment]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.dispatch({
      effects: lineNumbersCompartment.reconfigure(showLineNumbers ? lineNumbers() : []),
    });
  }, [lineNumbersCompartment, showLineNumbers]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.dispatch({
      effects: themeCompartment.reconfigure(getThemeExtensions(colorScheme)),
    });
  }, [colorScheme, themeCompartment]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const current = editor.state.doc.toString();
    if (current === code) return;

    // Replace only the differing middle so the caret and selection map through a remote edit.
    const limit = Math.min(current.length, code.length);
    let start = 0;
    while (start < limit && current[start] === code[start]) start++;
    let end = 0;
    while (end < limit - start && current[current.length - 1 - end] === code[code.length - 1 - end])
      end++;
    suppressChangeRef.current = true;
    editor.dispatch({
      changes: {
        from: start,
        to: current.length - end,
        insert: code.slice(start, code.length - end),
      },
    });
    suppressChangeRef.current = false;
  }, [code]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    let cancelled = false;

    (async () => {
      const extension = await loadLanguageExtension(normalizedLanguage);
      if (cancelled) return;

      editor.dispatch({
        effects: languageCompartment.reconfigure(extension),
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [languageCompartment, normalizedLanguage]);

  useEffect(() => {
    if (!editable || !selected) return;

    const editor = editorRef.current;
    if (!editor) return;

    const raf = requestAnimationFrame(() => {
      if (editor.hasFocus) return;
      const nextCursor = cursorPlacement === 'end' ? editor.state.doc.length : 0;
      editor.focus();
      editor.dispatch({
        selection: EditorSelection.cursor(nextCursor),
        scrollIntoView: true,
      });
    });

    return () => cancelAnimationFrame(raf);
  }, [cursorPlacement, editable, mounted, selected]);

  const fallbackLines = useMemo(() => {
    const occurrences = new Map<string, number>();
    return code.split('\n').map((line) => {
      const occurrence = occurrences.get(line) ?? 0;
      occurrences.set(line, occurrence + 1);
      return { key: `${occurrence}:${line}`, line };
    });
  }, [code]);

  const fallbackClassName = [
    showLineNumbers && styles.lined,
    showLineNumbers && styles.semanticClassNames.lined,
    showLineNumbers && styles.linedWithNumbers,
    showLineNumbers && styles.semanticClassNames.linedWithNumbers,
  ]
    .filter(Boolean)
    .join(' ');

  const bodyClassName = [
    styles.body,
    styles.semanticClassNames.body,
    !editable && styles.bodyReadonly,
    !editable && styles.semanticClassNames.bodyReadonly,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <CodeBlockCard
      code={code}
      collapsible={!editable}
      language={language}
      langSlot={
        editable ? (
          <LanguageCombobox language={language} onLanguageChange={onLanguageChange} />
        ) : undefined
      }
    >
      {!mounted && (
        <pre className={fallbackClassName}>
          <code>
            {fallbackLines.map(({ key, line }) => (
              <span className="line" key={key}>
                {line}
              </span>
            ))}
          </code>
        </pre>
      )}
      <div
        className={bodyClassName}
        ref={containerRef}
        style={!mounted ? { height: 0, overflow: 'hidden', visibility: 'hidden' } : undefined}
      />
    </CodeBlockCard>
  );
};
