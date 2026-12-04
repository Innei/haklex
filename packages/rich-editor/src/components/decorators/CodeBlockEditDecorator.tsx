import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useLexicalNodeSelection } from '@lexical/react/useLexicalNodeSelection';
import {
  $createNodeSelection,
  $createParagraphNode,
  $getNodeByKey,
  $getSelection,
  $isDecoratorNode,
  $isElementNode,
  $isNodeSelection,
  $setSelection,
  COMMAND_PRIORITY_HIGH,
  KEY_DOWN_COMMAND,
} from 'lexical';
import { useCallback, useEffect, useState } from 'react';

import { $isCodeBlockNode } from '../../nodes/CodeBlockNode';
import { CODE_BLOCK_NODE_KEY } from '../../types/renderer-keys';
import {
  type CodeBlockCursorPlacement,
  consumeCodeBlockCursorIntent,
  peekCodeBlockCursorIntent,
  setCodeBlockCursorIntent,
} from '../../utils/codeBlockSelectionIntent';
import { CodeBlockRenderer } from '../renderers/CodeBlockRenderer';
import { RendererWrapper } from '../RendererWrapper';

interface CodeBlockEditDecoratorProps {
  code: string;
  language: string;
  nodeKey: string;
}

interface FocusTarget {
  cursorPlacement: CodeBlockCursorPlacement;
  editable: boolean;
  isSelected: boolean;
  nodeKey: string;
  shouldFocusEditor: boolean;
}

export function CodeBlockEditDecorator({ nodeKey, code, language }: CodeBlockEditDecoratorProps) {
  const [editor] = useLexicalComposerContext();
  const [isSelected] = useLexicalNodeSelection(nodeKey);
  const editable = editor.isEditable();
  const [focusTarget, setFocusTarget] = useState<FocusTarget>({
    cursorPlacement: 'start',
    editable: false,
    isSelected: false,
    nodeKey,
    shouldFocusEditor: false,
  });

  // Re-evaluate focus whenever selection/editability changes: the renderer takes focus only when
  // this node is the sole node selection, placing the cursor where the navigation intent asked.
  if (
    focusTarget.editable !== editable ||
    focusTarget.isSelected !== isSelected ||
    focusTarget.nodeKey !== nodeKey
  ) {
    let shouldFocusEditor = false;
    let { cursorPlacement } = focusTarget;
    if (editable && isSelected) {
      editor.getEditorState().read(() => {
        const selection = $getSelection();
        const selectedNodes = $isNodeSelection(selection) ? selection.getNodes() : null;
        shouldFocusEditor =
          selectedNodes !== null &&
          selectedNodes.length === 1 &&
          selectedNodes[0]?.getKey() === nodeKey;
      });
      if (shouldFocusEditor) cursorPlacement = peekCodeBlockCursorIntent(nodeKey) ?? 'start';
    }
    setFocusTarget({ cursorPlacement, editable, isSelected, nodeKey, shouldFocusEditor });
  }
  const { shouldFocusEditor, cursorPlacement } = focusTarget;

  useEffect(() => {
    if (focusTarget.shouldFocusEditor) consumeCodeBlockCursorIntent(focusTarget.nodeKey);
  }, [focusTarget]);

  useEffect(() => {
    if (!editable || !isSelected) return;

    // The renderer focuses its own editor a few frames after the node is
    // selected; keys typed in that gap would land on the Lexical root and be
    // dropped. Moving focus during keydown makes the browser deliver the
    // character to the renderer's editor instead.
    return editor.registerCommand(
      KEY_DOWN_COMMAND,
      (event) => {
        if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) {
          return false;
        }
        if (event.isComposing) return false;

        const isOnlySelectedNode = editor.getEditorState().read(() => {
          const selection = $getSelection();
          if (!$isNodeSelection(selection)) return false;
          const nodes = selection.getNodes();
          return nodes.length === 1 && nodes[0]?.getKey() === nodeKey;
        });
        if (!isOnlySelectedNode) return false;

        editor
          .getElementByKey(nodeKey)
          ?.querySelector<HTMLElement>('[contenteditable="true"]')
          ?.focus();
        return false;
      },
      COMMAND_PRIORITY_HIGH,
    );
  }, [editable, editor, isSelected, nodeKey]);

  const handleCodeChange = useCallback(
    (newCode: string) => {
      editor.update(() => {
        const node = $getNodeByKey(nodeKey);
        if ($isCodeBlockNode(node)) {
          node.setCode(newCode);
        }
      });
    },
    [editor, nodeKey],
  );

  const handleLanguageChange = useCallback(
    (newLanguage: string) => {
      editor.update(() => {
        const node = $getNodeByKey(nodeKey);
        if ($isCodeBlockNode(node)) {
          node.setLanguage(newLanguage);
        }
      });
    },
    [editor, nodeKey],
  );

  const handleDelete = useCallback(() => {
    editor.getRootElement()?.focus({ preventScroll: true });
    editor.update(() => {
      const node = $getNodeByKey(nodeKey);
      if (!node) return;

      const prev = node.getPreviousSibling();
      const next = node.getNextSibling();
      const parent = node.getParent();
      node.remove();

      if (prev) {
        if ($isElementNode(prev)) {
          prev.selectEnd();
        } else {
          if ($isDecoratorNode(prev) && prev.getType() === 'code-block') {
            setCodeBlockCursorIntent(prev.getKey(), 'end');
          }
          const selection = $createNodeSelection();
          selection.add(prev.getKey());
          $setSelection(selection);
        }
        return;
      }

      if (next) {
        if ($isElementNode(next)) {
          next.selectStart();
        } else {
          if ($isDecoratorNode(next) && next.getType() === 'code-block') {
            setCodeBlockCursorIntent(next.getKey(), 'start');
          }
          const selection = $createNodeSelection();
          selection.add(next.getKey());
          $setSelection(selection);
        }
        return;
      }

      if (parent) {
        const p = $createParagraphNode();
        parent.append(p);
        p.selectStart();
      }
    });
  }, [editor, nodeKey]);

  const handleExitBlock = useCallback(
    (direction: 'before' | 'after') => {
      editor.getRootElement()?.focus({ preventScroll: true });
      editor.update(() => {
        const node = $getNodeByKey(nodeKey);
        if (!node) return;

        if (direction === 'before') {
          const prev = node.getPreviousSibling();
          if (!prev) return;

          if ($isElementNode(prev)) {
            prev.selectEnd();
          } else {
            if ($isDecoratorNode(prev) && prev.getType() === 'code-block') {
              setCodeBlockCursorIntent(prev.getKey(), 'end');
            }
            const selection = $createNodeSelection();
            selection.add(prev.getKey());
            $setSelection(selection);
          }
          return;
        }

        let next = node.getNextSibling();
        if (!next) {
          const p = $createParagraphNode();
          node.insertAfter(p);
          next = p;
        }

        if ($isElementNode(next)) {
          next.selectStart();
        } else {
          if ($isDecoratorNode(next) && next.getType() === 'code-block') {
            setCodeBlockCursorIntent(next.getKey(), 'start');
          }
          const selection = $createNodeSelection();
          selection.add(next.getKey());
          $setSelection(selection);
        }
      });
    },
    [editor, nodeKey],
  );

  return (
    <RendererWrapper
      defaultRenderer={CodeBlockRenderer}
      rendererKey={CODE_BLOCK_NODE_KEY}
      props={{
        code,
        language,
        editable,
        onCodeChange: editable ? handleCodeChange : undefined,
        onLanguageChange: editable ? handleLanguageChange : undefined,
        onDelete: editable ? handleDelete : undefined,
        onExitBlock: editable ? handleExitBlock : undefined,
        selected: editable ? shouldFocusEditor : false,
        cursorPlacement: editable ? cursorPlacement : 'start',
      }}
    />
  );
}
