import { normalizeCommandItems } from '@haklex/rich-editor/command-registry';
import type { CommandItemConfig } from '@haklex/rich-editor/commands';
import { collectCommandItems } from '@haklex/rich-editor/commands';
import type { LexicalEditor } from 'lexical';
import { isValidElement } from 'react';

import { getBuiltinItems } from './builtinItems';
import { SlashMenuItem } from './SlashMenuItem';

function toSlashItem(config: CommandItemConfig): SlashMenuItem {
  return new SlashMenuItem(config.title, {
    description: config.description,
    icon: isValidElement(config.icon) ? config.icon : undefined,
    keywords: config.keywords,
    nested: config.nested,
    section: config.section,
    onSelect: config.onSelect,
  });
}

export function normalizeSlashItems(items: SlashMenuItem[]): SlashMenuItem[] {
  return normalizeCommandItems(
    items.map((item) => ({
      title: item.title,
      description: item.description || undefined,
      icon: item.icon,
      keywords: item.keywords,
      nested: item.nested,
      section: item.section,
      onSelect: item.onSelect,
    })),
  ).map(toSlashItem);
}

export function collectNodeSlashItems(editor: LexicalEditor): SlashMenuItem[] {
  const configs = collectCommandItems(editor).filter(
    (c) => !c.placement || c.placement.includes('slash'),
  );
  return normalizeCommandItems(configs).map(toSlashItem);
}

export function getDefaultSlashItems(
  editor: LexicalEditor,
  extraItems?: SlashMenuItem[],
): SlashMenuItem[] {
  return normalizeSlashItems([
    ...getBuiltinItems(),
    ...collectNodeSlashItems(editor),
    ...(extraItems ?? []),
  ]);
}

export function filterSlashItems(query: string, items: SlashMenuItem[]): SlashMenuItem[] {
  if (!query) return items;
  const lower = query.toLowerCase();
  return items.filter((item) => {
    if (item.title.toLowerCase().includes(lower)) return true;
    return item.keywords.some((kw) => kw.toLowerCase().includes(lower));
  });
}
