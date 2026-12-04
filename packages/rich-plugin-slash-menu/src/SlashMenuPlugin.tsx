import { PortalThemeWrapper } from '@haklex/rich-style-token';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  LexicalTypeaheadMenuPlugin,
  useBasicTypeaheadTriggerMatch,
} from '@lexical/react/LexicalTypeaheadMenuPlugin';
import type { TextNode } from 'lexical';
import { $getSelection, $isRangeSelection } from 'lexical';
import { useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { filterSlashItems, getDefaultSlashItems } from './slash-items';
import type { SlashMenuItem } from './SlashMenuItem';
import { SlashMenuList } from './SlashMenuList';

export interface SlashMenuPluginProps {
  extraItems?: SlashMenuItem[];
  items?: SlashMenuItem[];
  nested?: boolean;
  triggerChar?: string;
}

export function SlashMenuPlugin({
  items,
  extraItems,
  nested,
  triggerChar = '/',
}: SlashMenuPluginProps) {
  const [editor] = useLexicalComposerContext();
  const [queryString, setQueryString] = useState<string | null>(null);

  const allItems = useMemo(() => {
    const combined = items ?? getDefaultSlashItems(editor, extraItems);
    return nested ? combined.filter((item) => item.nested !== false) : combined;
  }, [items, extraItems, nested, editor]);

  const filteredItems = useMemo(
    () => filterSlashItems(queryString ?? '', allItems),
    [queryString, allItems],
  );

  const checkForTriggerMatch = useBasicTypeaheadTriggerMatch(triggerChar, {
    minLength: 0,
  });

  const onSelectOption = useCallback(
    (
      option: SlashMenuItem,
      textNodeContainingQuery: TextNode | null,
      closeMenu: () => void,
      matchingString: string,
    ) => {
      editor.update(() => {
        if (textNodeContainingQuery) {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) {
            textNodeContainingQuery.remove();
          }
        }
      });
      closeMenu();
      option.onSelect(editor, matchingString);
    },
    [editor],
  );

  return (
    <LexicalTypeaheadMenuPlugin<SlashMenuItem>
      options={filteredItems}
      triggerFn={checkForTriggerMatch}
      menuRenderFn={(
        anchorElementRef,
        { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex },
        matchingString,
      ) => {
        const anchorElement = anchorElementRef.current;
        if (!anchorElement) return null;
        return createPortal(
          <PortalThemeWrapper>
            <SlashMenuList
              anchorElement={anchorElement}
              options={filteredItems}
              query={matchingString}
              selectOptionAndCleanUp={selectOptionAndCleanUp}
              selectedIndex={selectedIndex}
              setHighlightedIndex={setHighlightedIndex}
            />
          </PortalThemeWrapper>,
          anchorElement,
        );
      }}
      onQueryChange={setQueryString}
      onSelectOption={onSelectOption}
    />
  );
}
