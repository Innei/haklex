import { TooltipContent, TooltipRoot, TooltipTrigger } from '@haklex/rich-editor-ui';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { LexicalNestedComposer } from '@lexical/react/LexicalNestedComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import type { LexicalEditor } from 'lexical';
import { $getNodeByKey, $getRoot } from 'lexical';
import { LayoutGrid, Minus, Plus } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';

import { $isGridContainerNode } from '../../nodes/GridContainerNode';
import { $isGridEditNode } from '../../nodes/GridEditNode';
import { gridClassNames, gridStyles } from '../../styles/grid.css';
import { clsx } from '../utils';
import { scheduleGridCellAutoFocus } from './gridAutoFocus';
import { NestedEditorCorePlugins } from './NestedEditorCorePlugins';
import { useNestedEditorSync } from './useNestedEditorSync';

interface GridEditDecoratorProps {
  autoFocusOnMount?: boolean;
  cellEditors: LexicalEditor[];
  cols: number;
  gap: string;
  nodeKey: string;
}

const COL_OPTIONS = [1, 2, 3, 4] as const;

function GridToolbarButton({
  children,
  className,
  label,
  pressed,
  onClick,
}: {
  children: ReactNode;
  className: string;
  label: string;
  onClick: () => void;
  pressed?: boolean;
}): ReactElement {
  return (
    <TooltipRoot>
      <TooltipTrigger
        render={
          <button
            aria-label={label}
            aria-pressed={pressed}
            className={className}
            type="button"
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </TooltipRoot>
  );
}

export function GridEditDecorator({
  nodeKey,
  autoFocusOnMount,
  cols: initialCols,
  gap,
  cellEditors,
}: GridEditDecoratorProps) {
  const [editor] = useLexicalComposerContext();
  const [currentCols, setCurrentCols] = useState(initialCols);
  useNestedEditorSync(cellEditors, nodeKey);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const node = $getNodeByKey(nodeKey);
        if ($isGridContainerNode(node)) {
          setCurrentCols(node.getCols());
        }
      });
    });
  }, [editor, nodeKey]);

  useEffect(() => {
    if (!autoFocusOnMount) return;

    return scheduleGridCellAutoFocus({
      cellEditors,
      clearAutoFocusIntent: () => {
        editor.update(
          () => {
            const node = $getNodeByKey(nodeKey);
            if ($isGridEditNode(node)) {
              node.setShouldAutoFocusOnMount(false);
            }
          },
          { discrete: true },
        );
      },
    });
  }, [autoFocusOnMount, cellEditors, editor, nodeKey]);

  const handleSetCols = useCallback(
    (cols: number) => {
      editor.update(() => {
        const node = $getNodeByKey(nodeKey);
        if ($isGridContainerNode(node)) {
          node.setCols(cols);
        }
      });
    },
    [editor, nodeKey],
  );

  const handleAddRow = useCallback(() => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if ($isGridContainerNode(node)) {
        node.addCells(node.getCols());
      }
    });
  }, [editor, nodeKey]);

  const handleRemoveRow = useCallback(() => {
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!$isGridEditNode(node)) return;
      const cols = node.getCols();
      const editors = node.getCellEditors();
      if (editors.length <= cols) return;

      const lastRow = editors.slice(-cols);
      const allEmpty = lastRow.every((cellEditor) =>
        cellEditor.getEditorState().read(() => $getRoot().getTextContentSize() === 0),
      );
      if (!allEmpty) return;
      node.removeCells(cols);
    });
  }, [editor, nodeKey]);

  return (
    <>
      <div
        aria-label="Grid"
        className={clsx(gridClassNames.toolbar, gridStyles.toolbar)}
        role="toolbar"
        onMouseDown={(e) => e.preventDefault()}
      >
        <span className={clsx(gridClassNames.toolbarIcon, gridStyles.toolbarIcon)}>
          <LayoutGrid size={16} />
        </span>
        {COL_OPTIONS.map((n) => (
          <GridToolbarButton
            key={n}
            label={`${n} columns`}
            pressed={n === currentCols}
            className={clsx(
              gridClassNames.colButton,
              gridStyles.colButton,
              n === currentCols && gridClassNames.colButtonActive,
              n === currentCols && gridStyles.colButtonActive,
            )}
            onClick={() => handleSetCols(n)}
          >
            {n}
          </GridToolbarButton>
        ))}
        <div className={clsx(gridClassNames.toolbarDivider, gridStyles.toolbarDivider)} />
        <GridToolbarButton
          className={clsx(gridClassNames.actionButton, gridStyles.actionButton)}
          label="Add row"
          onClick={handleAddRow}
        >
          <Plus size={16} />
        </GridToolbarButton>
        <GridToolbarButton
          className={clsx(gridClassNames.actionButton, gridStyles.actionButton)}
          label="Remove last row"
          onClick={handleRemoveRow}
        >
          <Minus size={16} />
        </GridToolbarButton>
      </div>
      <div
        className={clsx(gridClassNames.inner, gridStyles.inner)}
        style={{
          gridTemplateColumns: `repeat(${currentCols}, 1fr)`,
          gap,
        }}
      >
        {cellEditors.map((cellEditor) => (
          <div className={clsx(gridClassNames.cell, gridStyles.cell)} key={cellEditor.getKey()}>
            <LexicalNestedComposer initialEditor={cellEditor}>
              <RichTextPlugin
                ErrorBoundary={LexicalErrorBoundary}
                contentEditable={
                  <ContentEditable
                    aria-placeholder=""
                    className={clsx(gridClassNames.cellEditable, gridStyles.cellEditable)}
                    placeholder={<span style={{ display: 'none' }} />}
                  />
                }
              />
              <NestedEditorCorePlugins />
            </LexicalNestedComposer>
          </div>
        ))}
      </div>
    </>
  );
}
