import type { LitexmlRegistry } from '../registry';

function extractBlockId(el: Element): Record<string, any> {
  const id = el.getAttribute('id');
  return id ? { $: { blockId: id } } : {};
}

const ELEMENT_DEFAULTS = {
  direction: 'ltr' as const,
  format: '',
  indent: 0,
  textFormat: 0,
  textStyle: '',
  version: 1,
};

export function registerBuiltinReaders(registry: LitexmlRegistry): void {
  // paragraph
  registry.registerReader(
    'p',
    (el, ctx) =>
      ({
        type: 'paragraph',
        ...extractBlockId(el),
        children: ctx.parseChildren(el),
        ...ELEMENT_DEFAULTS,
      }) as any,
  );

  // headings h1-h6
  for (let level = 1; level <= 6; level++) {
    registry.registerReader(
      `h${level}`,
      (el, ctx) =>
        ({
          type: 'heading',
          tag: `h${level}`,
          ...extractBlockId(el),
          children: ctx.parseChildren(el),
          ...ELEMENT_DEFAULTS,
        }) as any,
    );
  }

  // blockquote
  //
  // A rich quote is marked by the `rich` flag or, for documents written before
  // that flag existed, by a non-empty `attribution`. An empty or whitespace-only
  // attribution normalizes to null, matching what the editor stores.
  registry.registerReader('blockquote', (el, ctx) => {
    const attribution = el.getAttribute('attribution');
    const isRichQuote = el.getAttribute('rich') !== null || attribution !== null;
    const base = {
      ...extractBlockId(el),
      children: ctx.parseChildren(el),
      ...ELEMENT_DEFAULTS,
    };
    if (isRichQuote) {
      return {
        type: 'rich-quote',
        attribution: attribution?.trim() ? attribution : null,
        ...base,
      } as any;
    }
    return { type: 'quote', ...base } as any;
  });

  // horizontal rule
  registry.registerReader(
    'hr',
    (el) =>
      ({
        type: 'horizontalrule',
        ...extractBlockId(el),
        version: 1,
      }) as any,
  );

  // unordered list
  registry.registerReader('ul', (el, ctx) => {
    const isCheck = el.getAttribute('type') === 'check';
    return {
      type: 'list',
      listType: isCheck ? 'check' : 'bullet',
      tag: 'ul',
      start: 1,
      ...extractBlockId(el),
      children: ctx.parseChildren(el),
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
    } as any;
  });

  // ordered list
  registry.registerReader('ol', (el, ctx) => {
    const startAttr = el.getAttribute('start');
    const parsedStart = startAttr !== null ? Number(startAttr) : 1;
    const start = Number.isFinite(parsedStart) ? parsedStart : 1;
    return {
      type: 'list',
      listType: 'number',
      tag: 'ol',
      start,
      ...extractBlockId(el),
      children: ctx.parseChildren(el),
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
    } as any;
  });

  // list item
  registry.registerReader('li', (el, ctx) => {
    const checked = el.getAttribute('checked');
    return {
      type: 'listitem',
      ...extractBlockId(el),
      ...(checked !== null ? { checked: checked === 'true' } : {}),
      children: ctx.parseChildren(el),
      ...ELEMENT_DEFAULTS,
      value: 1,
    } as any;
  });

  // link
  registry.registerReader(
    'a',
    (el, ctx) =>
      ({
        type: 'link',
        url: el.getAttribute('href') ?? '',
        target: el.getAttribute('target') ?? null,
        title: el.getAttribute('title') ?? null,
        rel: el.getAttribute('rel'),
        children: ctx.parseChildren(el),
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      }) as any,
  );

  // table
  registry.registerReader(
    'table',
    (el, ctx) =>
      ({
        type: 'table',
        ...extractBlockId(el),
        children: ctx.parseChildren(el),
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      }) as any,
  );

  // table row
  registry.registerReader(
    'tr',
    (el, ctx) =>
      ({
        type: 'tablerow',
        children: ctx.parseChildren(el),
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      }) as any,
  );

  const readTableCell =
    (defaultHeaderState: number) =>
    (el: Element, ctx: { parseChildren: (el: Element) => any[] }) => {
      const headerStateAttr = el.getAttribute('header-state');
      const parsedHeaderState =
        headerStateAttr !== null ? Number(headerStateAttr) : defaultHeaderState;
      const headerState = Number.isFinite(parsedHeaderState)
        ? parsedHeaderState
        : defaultHeaderState;

      const colSpanAttr = el.getAttribute('colspan');
      const parsedColSpan = colSpanAttr !== null ? Number(colSpanAttr) : undefined;
      const colSpan =
        parsedColSpan !== undefined && Number.isFinite(parsedColSpan) && parsedColSpan > 1
          ? Math.floor(parsedColSpan)
          : undefined;

      const rowSpanAttr = el.getAttribute('rowspan');
      const parsedRowSpan = rowSpanAttr !== null ? Number(rowSpanAttr) : undefined;
      const rowSpan =
        parsedRowSpan !== undefined && Number.isFinite(parsedRowSpan) && parsedRowSpan > 1
          ? Math.floor(parsedRowSpan)
          : undefined;

      return {
        type: 'tablecell',
        headerState,
        ...(colSpan !== undefined ? { colSpan } : {}),
        ...(rowSpan !== undefined ? { rowSpan } : {}),
        children: ctx.parseChildren(el),
        direction: 'ltr',
        format: '',
        indent: 0,
        version: 1,
      } as any;
    };

  registry.registerReader('th', readTableCell(1));

  // table data cell
  registry.registerReader('td', readTableCell(0));
}
