import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { TablePlugin } from '@lexical/react/LexicalTablePlugin';
import { TableCellNode, TableNode, TableRowNode } from '@lexical/table';

import { useNestedEditorPlugins } from '../../context/NestedEditorPluginsContext';
import { PasteLinkPlugin } from '../../plugins/PasteLinkPlugin';

export function NestedEditorCorePlugins() {
  const [editor] = useLexicalComposerContext();
  const nestedEditorPlugins = useNestedEditorPlugins();
  const hasTables = editor.hasNodes([TableNode, TableRowNode, TableCellNode]);

  return (
    <>
      <ListPlugin />
      <LinkPlugin />
      <PasteLinkPlugin />
      {hasTables && <TablePlugin hasHorizontalScroll />}
      {nestedEditorPlugins}
    </>
  );
}
