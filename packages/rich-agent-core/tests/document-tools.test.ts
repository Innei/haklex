import { createDefaultRegistry } from '@haklex/rich-litexml';
import { describe, expect, it } from 'vitest';

import { createDocumentTools } from '../src/document-tools';
import type { EditorSnapshot } from '../src/snapshot';
import { createSnapshot } from '../src/snapshot';
import type { AgentOperation } from '../src/types';

function makeSnapshot(): { snapshot: EditorSnapshot; operations: AgentOperation[] } {
  const state = {
    root: {
      type: 'root',
      children: [
        {
          type: 'paragraph',
          children: [
            {
              type: 'text',
              text: 'Hello world',
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              version: 1,
            },
          ],
          direction: null,
          format: '',
          indent: 0,
          version: 1,
          textFormat: 0,
          textStyle: '',
          $: { blockId: 'p1' },
        },
        {
          type: 'heading',
          children: [
            {
              type: 'text',
              text: 'Title',
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              version: 1,
            },
          ],
          direction: null,
          format: '',
          indent: 0,
          version: 1,
          textFormat: 0,
          textStyle: '',
          tag: 'h1',
          $: { blockId: 'h1' },
        },
      ],
      direction: null,
      format: '',
      indent: 0,
      version: 1,
    },
  };
  return { snapshot: createSnapshot(state as any), operations: [] };
}

describe('createDocumentTools', () => {
  it('returns 4 tools', () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    expect(tools).toHaveLength(4);
    expect(tools.map((t) => t.name)).toEqual([
      'insert_node',
      'replace_node',
      'delete_node',
      'search_document',
    ]);
  });

  it('insert_node accepts XML and creates operation', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const insertTool = tools.find((t) => t.name === 'insert_node')!;

    const result = await insertTool.execute({
      position: { type: 'after', blockId: 'p1' },
      xml: '<p>New paragraph</p>',
    });

    expect(result.ok).toBe(true);
    expect(operations).toHaveLength(1);
    expect(operations[0].op).toBe('insert');
    expect((operations[0] as any).node.type).toBe('paragraph');
  });

  it('insert_node with multiple XML elements creates multiple operations', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const insertTool = tools.find((t) => t.name === 'insert_node')!;

    const result = await insertTool.execute({
      position: { type: 'after', blockId: 'p1' },
      xml: '<h2>Title</h2><p>Content</p>',
    });

    expect(result.ok).toBe(true);
    expect(operations).toHaveLength(2);
  });

  it('replace_node accepts XML', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const replaceTool = tools.find((t) => t.name === 'replace_node')!;

    const result = await replaceTool.execute({
      blockId: 'p1',
      xml: '<p>Replaced content</p>',
    });

    expect(result.ok).toBe(true);
    expect(operations[0].op).toBe('replace');
  });

  it('uses a caller-provided LiteXML registry to parse tool XML', async () => {
    const registry = createDefaultRegistry();
    registry.registerReader('callout', (element) => ({
      type: 'callout',
      tone: element.getAttribute('tone') ?? 'info',
      children: [],
      direction: null,
      format: '',
      indent: 0,
      version: 1,
    }));

    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations, { litexmlRegistry: registry });
    const insertTool = tools.find((t) => t.name === 'insert_node')!;

    const result = await insertTool.execute({
      position: { type: 'after', blockId: 'p1' },
      xml: '<callout tone="warning" />',
    });

    expect(result.ok).toBe(true);
    expect(operations).toHaveLength(1);
    expect((operations[0] as any).node).toMatchObject({
      type: 'callout',
      tone: 'warning',
    });
  });

  it('replace_node preserves original blockId on the primary replacement node', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const replaceTool = tools.find((t) => t.name === 'replace_node')!;

    await replaceTool.execute({
      blockId: 'p1',
      xml: '<p>New text</p>',
    });

    expect((operations[0] as any).node.$?.blockId).toBe('p1');
  });

  it('replace_node keeps the original blockId as the anchor for trailing inserts', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const replaceTool = tools.find((t) => t.name === 'replace_node')!;

    await replaceTool.execute({
      blockId: 'p1',
      xml: '<p>New first block</p><p>Trailing block</p>',
    });

    expect(operations).toHaveLength(2);
    expect((operations[0] as any).node.$?.blockId).toBe('p1');
    expect((operations[1] as any).position).toEqual({ type: 'after', blockId: 'p1' });
  });

  it('delete_node with valid blockId adds operation', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const deleteTool = tools.find((t) => t.name === 'delete_node')!;

    const result = await deleteTool.execute({ blockId: 'p1' });
    expect(result.ok).toBe(true);
    expect(operations).toHaveLength(1);
    expect(operations[0].op).toBe('delete');
  });

  it('delete_node with unknown blockId returns error', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const deleteTool = tools.find((t) => t.name === 'delete_node')!;

    const result = await deleteTool.execute({ blockId: 'nonexistent' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.error).toBe('block_not_found');
    }
  });

  it('search_document finds blocks by text query', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const searchTool = tools.find((t) => t.name === 'search_document')!;

    const result = await searchTool.execute({ query: 'Hello' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content).toContain('p1');
    }
  });

  it('search_document filters by blockType', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const searchTool = tools.find((t) => t.name === 'search_document')!;

    const result = await searchTool.execute({ query: '', blockType: 'heading' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.content).toContain('h1');
      expect(result.content).not.toContain('p1');
    }
  });

  it('search_document overlays staged edits on the snapshot', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const replaceTool = tools.find((t) => t.name === 'replace_node')!;
    const deleteTool = tools.find((t) => t.name === 'delete_node')!;
    const insertTool = tools.find((t) => t.name === 'insert_node')!;
    const searchTool = tools.find((t) => t.name === 'search_document')!;

    await replaceTool.execute({ blockId: 'p1', xml: '<p>Bye <b>world</b></p>' });
    await deleteTool.execute({ blockId: 'h1' });
    await insertTool.execute({ position: { type: 'after', blockId: 'p1' }, xml: '<p>Fresh</p>' });

    const result = await searchTool.execute({ query: '' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const matches = JSON.parse(result.content) as Array<{ blockId: string; textContent: string }>;
    expect(matches.map((m) => m.textContent)).toEqual(['Bye world', 'Fresh']);
    expect(matches[0].blockId).toBe('p1');
  });

  it('search_document preserves FIFO order for multi-node replace_node and root insert (B21/B24)', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const replaceTool = tools.find((t) => t.name === 'replace_node')!;
    const insertTool = tools.find((t) => t.name === 'insert_node')!;
    const searchTool = tools.find((t) => t.name === 'search_document')!;

    await replaceTool.execute({ blockId: 'p1', xml: '<p>A</p><p>B</p><p>C</p>' });
    await insertTool.execute({
      position: { type: 'root', index: 0 },
      xml: '<p>First</p><p>Second</p>',
    });

    const result = await searchTool.execute({ query: '' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const matches = JSON.parse(result.content) as Array<{ textContent: string }>;
    expect(matches.map((m) => m.textContent)).toEqual(['First', 'Second', 'A', 'B', 'C', 'Title']);
  });

  it('rejects ops targeting a block already deleted in the same turn (B25)', async () => {
    const { snapshot, operations } = makeSnapshot();
    const tools = createDocumentTools(snapshot, operations);
    const deleteTool = tools.find((t) => t.name === 'delete_node')!;
    const insertTool = tools.find((t) => t.name === 'insert_node')!;
    const replaceTool = tools.find((t) => t.name === 'replace_node')!;

    expect((await deleteTool.execute({ blockId: 'p1' })).ok).toBe(true);
    expect(
      (
        await insertTool.execute({
          position: { type: 'after', blockId: 'p1' },
          xml: '<p>Ghost</p>',
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await insertTool.execute({
          position: { type: 'before', blockId: 'p1' },
          xml: '<p>Ghost</p>',
        })
      ).ok,
    ).toBe(false);
    expect((await replaceTool.execute({ blockId: 'p1', xml: '<p>Ghost</p>' })).ok).toBe(false);
    expect((await deleteTool.execute({ blockId: 'p1' })).ok).toBe(false);
    expect(operations).toHaveLength(1);
  });
});
