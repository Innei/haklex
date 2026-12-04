import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { getThemeExtensions, loadLanguageExtension } from '@haklex/cm-editor';
import type { ColorScheme } from '@haklex/rich-editor/static';
import {
  ModalShell,
  ModalShellBody,
  ModalShellFooter,
  ModalShellHeader,
} from '@haklex/rich-editor-ui';
import { normalizeLanguage } from '@haklex/rich-renderer-codeblock/constants';
import { FileIcon } from '@haklex/rich-renderer-codeblock/icons';
import { usePortalTheme } from '@haklex/rich-style-token';
import { FileCode2, GripVertical, Plus, Trash2 } from 'lucide-react';
import type { CSSProperties, FC } from 'react';
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import * as styles from './styles.css';
import type { CodeFile } from './types';
import { getLanguageFromFilename } from './utils';

export interface CodeEditorModalProps {
  colorScheme: ColorScheme;
  dismiss: () => void;
  files: CodeFile[];
  onDirtyChange?: (dirty: boolean) => void;
  onFilesChange?: (files: CodeFile[]) => void;
  requestDismiss?: () => void;
}

const SortableFileItem: FC<{
  file: CodeFile;
  isActive: boolean;
  isEditing: boolean;
  editValue: string;
  canDelete: boolean;
  onSelect: () => void;
  onStartRename: () => void;
  onEditChange: (v: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onDelete: () => void;
}> = ({
  file,
  isActive,
  isEditing,
  editValue,
  canDelete,
  onSelect,
  onStartRename,
  onEditChange,
  onCommitRename,
  onCancelRename,
  onDelete,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: file.filename,
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      className={`${styles.fileItem({ active: isActive, dragging: isDragging })} ${styles.semanticClassNames.fileItem} ${isActive ? styles.semanticClassNames.fileItemActive : ''} ${isDragging ? styles.semanticClassNames.fileItemDragging : ''}`.trim()}
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      onDoubleClick={onStartRename}
    >
      <span
        className={`${styles.fileDragHandle} ${styles.semanticClassNames.fileDragHandle}`}
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
      >
        <GripVertical size={12} />
      </span>
      <FileIcon
        className={`${styles.fileIcon} ${styles.semanticClassNames.fileIcon}`}
        filename={file.filename}
        size={14}
      />
      {isEditing ? (
        <input
          autoFocus
          className={`${styles.renameInput} ${styles.semanticClassNames.renameInput}`}
          value={editValue}
          onBlur={onCommitRename}
          onChange={(e) => onEditChange(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onCommitRename();
            if (e.key === 'Escape') onCancelRename();
          }}
        />
      ) : (
        <span className={`${styles.fileName} ${styles.semanticClassNames.fileName}`}>
          {file.filename}
        </span>
      )}
      {canDelete && (
        <button
          aria-label={`Delete ${file.filename}`}
          className={`${styles.fileDelete} ${styles.semanticClassNames.fileDelete}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <Trash2 size={12} />
        </button>
      )}
    </div>
  );
};

export const CodeEditorModal: FC<CodeEditorModalProps> = ({
  files: initialFiles,
  onFilesChange,
  onDirtyChange,
  dismiss,
  requestDismiss,
  colorScheme,
}) => {
  const [editFiles, setEditFiles] = useState<CodeFile[]>(() => initialFiles.map((f) => ({ ...f })));
  const [activeFilename, setActiveFilename] = useState(initialFiles[0]?.filename ?? '');

  const [editingFilename, setEditingFilename] = useState<string | null>(null);
  const [newFilenameInput, setNewFilenameInput] = useState('');
  const [dragActiveId, setDragActiveId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<EditorView | null>(null);
  const themeCompartmentRef = useRef<Compartment | null>(null);

  const dirty = useMemo(
    () => JSON.stringify(editFiles) !== JSON.stringify(initialFiles),
    [editFiles, initialFiles],
  );

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const activeFile = editFiles.find((f) => f.filename === activeFilename) ?? editFiles[0];

  // Editor creation reads the latest files and scheme without re-creating on every keystroke
  const readEditorSeed = useEffectEvent((filename: string) => ({
    file: editFiles.find((f) => f.filename === filename),
    colorScheme,
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { file, colorScheme: initialColorScheme } = readEditorSeed(activeFilename);
    if (!file) return;

    let cancelled = false;

    const lang = normalizeLanguage(file.language ?? getLanguageFromFilename(file.filename));
    const languageCompartment = new Compartment();
    const themeCompartment = new Compartment();

    const editor = new EditorView({
      parent: container,
      state: EditorState.create({
        doc: file.code,
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return;
            const code = update.state.doc.toString();
            setEditFiles((prev) =>
              prev.map((f) => (f.filename === activeFilename ? { ...f, code } : f)),
            );
          }),
          lineNumbers(),
          themeCompartment.of(getThemeExtensions(initialColorScheme)),
          languageCompartment.of([]),
        ],
      }),
    });

    editorRef.current = editor;
    themeCompartmentRef.current = themeCompartment;
    (async () => {
      const extension = await loadLanguageExtension(lang);
      if (cancelled) return;
      editor.dispatch({
        effects: languageCompartment.reconfigure(extension),
      });
    })();

    return () => {
      cancelled = true;
      editor.destroy();
      editorRef.current = null;
      themeCompartmentRef.current = null;
    };
  }, [activeFilename]);

  useEffect(() => {
    const editor = editorRef.current;
    const themeCompartment = themeCompartmentRef.current;
    if (!editor || !themeCompartment) return;
    editor.dispatch({
      effects: themeCompartment.reconfigure(getThemeExtensions(colorScheme)),
    });
  }, [colorScheme]);

  const handleSave = useCallback(() => {
    onFilesChange?.(editFiles);
    dismiss();
  }, [editFiles, onFilesChange, dismiss]);

  const handleCancel = requestDismiss ?? dismiss;

  const handleAddFile = useCallback(() => {
    const name = `untitled-${editFiles.length + 1}.ts`;
    const newFile: CodeFile = {
      filename: name,
      code: '',
      language: 'typescript',
    };
    setEditFiles((prev) => [...prev, newFile]);
    setActiveFilename(name);
  }, [editFiles.length]);

  const handleDeleteFile = useCallback(
    (filename: string) => {
      if (editFiles.length <= 1) return;
      const newFiles = editFiles.filter((f) => f.filename !== filename);
      setEditFiles(newFiles);
      if (activeFilename === filename) {
        setActiveFilename(newFiles[0]?.filename ?? '');
      }
    },
    [editFiles, activeFilename],
  );

  const handleRenameFile = useCallback(
    (oldName: string, newName: string) => {
      if (
        !newName.trim() ||
        editFiles.some((f) => f.filename === newName && f.filename !== oldName)
      ) {
        setEditingFilename(null);
        return;
      }
      setEditFiles((prev) =>
        prev.map((f) =>
          f.filename === oldName ? { ...f, filename: newName, language: undefined } : f,
        ),
      );
      if (activeFilename === oldName) {
        setActiveFilename(newName);
      }
      setEditingFilename(null);
    },
    [editFiles, activeFilename],
  );

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const fileIds = useMemo(() => editFiles.map((f) => f.filename), [editFiles]);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setDragActiveId(null);
      if (!over || active.id === over.id) return;

      const oldIndex = editFiles.findIndex((f) => f.filename === active.id);
      const newIndex = editFiles.findIndex((f) => f.filename === over.id);
      if (oldIndex === -1 || newIndex === -1) return;

      setEditFiles(arrayMove(editFiles, oldIndex, newIndex));
    },
    [editFiles],
  );

  const dragActiveFile = dragActiveId ? editFiles.find((f) => f.filename === dragActiveId) : null;

  const { className: portalThemeClassName } = usePortalTheme();

  const language = activeFile
    ? (activeFile.language ?? getLanguageFromFilename(activeFile.filename))
    : '';

  return (
    <ModalShell
      className={`${styles.modal} ${styles.semanticClassNames.modal}`}
      onSave={handleSave}
    >
      <ModalShellHeader icon={<FileCode2 />} title="Code snippet" onClose={handleCancel} />
      <ModalShellBody className={`${styles.modalBody} ${styles.semanticClassNames.modalBody}`}>
        <div className={`${styles.modalSidebar} ${styles.semanticClassNames.modalSidebar}`}>
          <div className={`${styles.sidebarHeader} ${styles.semanticClassNames.sidebarHeader}`}>
            <span>Files</span>
            <button
              aria-label="Add file"
              className={`${styles.sidebarAddButton} ${styles.semanticClassNames.sidebarAddButton}`}
              type="button"
              onClick={handleAddFile}
            >
              <Plus size={14} />
            </button>
          </div>
          <div className={`${styles.fileList} ${styles.semanticClassNames.fileList}`}>
            <DndContext
              collisionDetection={closestCenter}
              sensors={sensors}
              onDragCancel={() => setDragActiveId(null)}
              onDragEnd={handleDragEnd}
              onDragStart={(event) => setDragActiveId(event.active.id as string)}
            >
              <SortableContext items={fileIds} strategy={verticalListSortingStrategy}>
                {editFiles.map((file) => (
                  <SortableFileItem
                    canDelete={editFiles.length > 1}
                    editValue={newFilenameInput}
                    file={file}
                    isActive={file.filename === activeFilename}
                    isEditing={editingFilename === file.filename}
                    key={file.filename}
                    onCancelRename={() => setEditingFilename(null)}
                    onCommitRename={() => handleRenameFile(file.filename, newFilenameInput)}
                    onDelete={() => handleDeleteFile(file.filename)}
                    onEditChange={setNewFilenameInput}
                    onSelect={() => setActiveFilename(file.filename)}
                    onStartRename={() => {
                      setEditingFilename(file.filename);
                      setNewFilenameInput(file.filename);
                    }}
                  />
                ))}
              </SortableContext>

              {typeof document !== 'undefined'
                ? createPortal(
                    <DragOverlay>
                      <div className={portalThemeClassName} style={{ display: 'contents' }}>
                        {dragActiveFile ? (
                          <div
                            className={`${styles.fileItem()} ${styles.semanticClassNames.fileItem} ${styles.dragOverlay} ${styles.semanticClassNames.dragOverlay}`}
                          >
                            <FileIcon
                              className={`${styles.fileIcon} ${styles.semanticClassNames.fileIcon}`}
                              filename={dragActiveFile.filename}
                              size={14}
                            />
                            <span
                              className={`${styles.fileName} ${styles.semanticClassNames.fileName}`}
                            >
                              {dragActiveFile.filename}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </DragOverlay>,
                    document.body,
                  )
                : null}
            </DndContext>
          </div>
        </div>

        <div className={`${styles.modalEditor} ${styles.semanticClassNames.modalEditor}`}>
          <div className={`${styles.breadcrumb} ${styles.semanticClassNames.breadcrumb}`}>
            <div className={`${styles.breadcrumbLeft} ${styles.semanticClassNames.breadcrumbLeft}`}>
              {activeFile && (
                <>
                  <FileIcon
                    className={`${styles.fileIcon} ${styles.semanticClassNames.fileIcon}`}
                    filename={activeFile.filename}
                    size={14}
                  />
                  <span
                    className={`${styles.breadcrumbName} ${styles.semanticClassNames.breadcrumbName}`}
                  >
                    {activeFile.filename}
                  </span>
                  {language && (
                    <span
                      className={`${styles.breadcrumbLang} ${styles.semanticClassNames.breadcrumbLang}`}
                    >
                      {language}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <div
            className={`${styles.editorContainer} ${styles.semanticClassNames.editorContainer}`}
            ref={containerRef}
          />
        </div>
      </ModalShellBody>
      <ModalShellFooter
        dirty={dirty}
        status={`${editFiles.length} ${editFiles.length === 1 ? 'file' : 'files'}`}
        onCancel={handleCancel}
        onSave={handleSave}
      />
    </ModalShell>
  );
};
