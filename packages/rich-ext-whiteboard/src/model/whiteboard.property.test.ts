import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { formatBarPosition } from '../editor/layout';
import { selectInBox } from '../editor/selection-utils';
import { createWhiteboardStore } from '../editor/store';
import { labelCuts } from '../scene/scene-utils';
import type { ExcalidrawElement, LinearElement, TextElement } from '../scene/types';
import { bindLinearEnd, updateBoundArrows } from './binding';
import { getElementBounds, getLinearAbsolutePoints, hitTestElement } from './bounds';
import { parseClipboard, serializeClipboard } from './clipboard';
import { newElement, newFreedrawElement, newLinearElement, newTextElement } from './create';
import { routeElbowArrow, updateElbowArrow } from './elbow';
import { generateKeyBetween, isValidIndex, syncIndices } from './fractional-index';
import type { Bounds, Point } from './geometry';
import { bumpVersion } from './mutate';
import { orderByIndex, reconcileElements, sameContent } from './reconcile';
import { normalizeElement } from './restore';
import { paragraphs } from './richtext';
import { resolveRichTextHeights } from './richtext-layout';
import { convertSkeletons } from './skeleton';

const NUM_RUNS = 60;

const finiteCoord = fc.integer({ min: -500, max: 500 });
const positiveDim = fc.integer({ min: 20, max: 240 });

function assertStrictlyOrderedIndices(elements: readonly ExcalidrawElement[]) {
  let prev: string | null = null;
  for (const el of elements) {
    if (!isValidIndex(el.index)) continue;
    if (prev !== null) {
      expect(prev <= el.index).toBe(true);
    }
    prev = el.index;
  }
}

describe('property: store reconcile, held-edit dominance & undo z-order', () => {
  interface StoreModel {
    inTransient: boolean;
    nextId: number;
    pendingHeld: Map<string, { localEdited: boolean; maxRemoteVersion: number; remoteX: number }>;
  }

  it('preserves fractional-index z-order across remote inserts, undo/redo, and transient gestures', () => {
    type RealStore = ReturnType<typeof createWhiteboardStore>;

    const makeRect = (id: string, x: number, index: string | null, version = 1) =>
      ({
        ...newElement('rectangle', { x, y: 0, width: 40, height: 30 }),
        id,
        index,
        version,
      }) as ExcalidrawElement;

    class CommitAdd implements fc.Command<StoreModel, RealStore> {
      constructor(readonly x: number) {}
      check = (m: StoreModel) => !m.inTransient;
      run(m: StoreModel, store: RealStore) {
        const id = `loc-${m.nextId++}`;
        store.commit(({ elements }) => ({
          elements: [...elements, makeRect(id, this.x, null)],
        }));
        assertStrictlyOrderedIndices(store.getState().elements);
      }
      toString = () => `CommitAdd(${this.x})`;
    }

    class CommitMove implements fc.Command<StoreModel, RealStore> {
      constructor(
        readonly pick: number,
        readonly dx: number,
      ) {}
      check = (m: StoreModel) => !m.inTransient;
      run(_m: StoreModel, store: RealStore) {
        const els = store.getState().elements.filter((e) => !e.isDeleted);
        if (els.length === 0) return;
        const target = els[this.pick % els.length];
        store.commit(({ elements }) => ({
          elements: elements.map((e) =>
            e.id === target.id ? bumpVersion(e, { x: e.x + this.dx }) : e,
          ),
        }));
        assertStrictlyOrderedIndices(store.getState().elements);
      }
      toString = () => `CommitMove(${this.pick}, ${this.dx})`;
    }

    class RemoteInsert implements fc.Command<StoreModel, RealStore> {
      constructor(
        readonly posRatio: number,
        readonly x: number,
      ) {}
      check = () => true;
      run(m: StoreModel, store: RealStore) {
        const valid = store
          .getState()
          .elements.map((e) => e.index)
          .filter((idx): idx is string => isValidIndex(idx))
          .sort();
        const pos = Math.min(valid.length, Math.floor(this.posRatio * (valid.length + 1)));
        const lower = pos > 0 ? valid[pos - 1] : null;
        const upper = pos < valid.length ? valid[pos] : null;
        const index = generateKeyBetween(lower, upper);
        const id = `rem-${m.nextId++}`;
        store.applyRemote({ elements: [makeRect(id, this.x, index, 2)] });
        assertStrictlyOrderedIndices(store.getState().elements);
      }
      toString = () => `RemoteInsert(${this.posRatio}, ${this.x})`;
    }

    class BeginTransient implements fc.Command<StoreModel, RealStore> {
      check = (m: StoreModel) => !m.inTransient;
      run(m: StoreModel, store: RealStore) {
        store.beginTransient();
        m.inTransient = true;
        m.pendingHeld.clear();
      }
      toString = () => 'BeginTransient()';
    }

    class TransientMove implements fc.Command<StoreModel, RealStore> {
      constructor(
        readonly pick: number,
        readonly newX: number,
      ) {}
      check = (m: StoreModel) => m.inTransient;
      run(m: StoreModel, store: RealStore) {
        const els = store.getState().elements.filter((e) => !e.isDeleted);
        if (els.length === 0) return;
        const target = els[this.pick % els.length];
        store.updateTransient(({ elements }) => ({
          elements: elements.map((e) =>
            e.id === target.id ? bumpVersion(e, { x: this.newX }) : e,
          ),
        }));
        const entry = m.pendingHeld.get(target.id);
        if (entry) entry.localEdited = true;
        else m.pendingHeld.set(target.id, { localEdited: true, maxRemoteVersion: 0, remoteX: 0 });
      }
      toString = () => `TransientMove(${this.pick}, ${this.newX})`;
    }

    class RemoteUpdateExisting implements fc.Command<StoreModel, RealStore> {
      constructor(
        readonly pick: number,
        readonly remoteX: number,
        readonly bumpBy: number,
      ) {}
      check = () => true;
      run(m: StoreModel, store: RealStore) {
        const els = store.getState().elements.filter((e) => !e.isDeleted);
        if (els.length === 0) return;
        const target = els[this.pick % els.length];
        const nextVersion = (target.version ?? 0) + this.bumpBy;
        const remote = { ...target, x: this.remoteX, version: nextVersion };
        store.applyRemote({ elements: [remote] });
        if (m.inTransient) {
          const entry = m.pendingHeld.get(target.id);
          if (entry && entry.localEdited && nextVersion > entry.maxRemoteVersion) {
            entry.maxRemoteVersion = nextVersion;
            entry.remoteX = this.remoteX;
          }
        }
        assertStrictlyOrderedIndices(store.getState().elements);
      }
      toString = () => `RemoteUpdateExisting(${this.pick}, ${this.remoteX}, +${this.bumpBy})`;
    }

    class EndTransient implements fc.Command<StoreModel, RealStore> {
      constructor(readonly keep: boolean) {}
      check = (m: StoreModel) => m.inTransient;
      run(m: StoreModel, store: RealStore) {
        const snapshotBeforeEnd = new Map(store.getState().elements.map((e) => [e.id, e]));
        store.endTransient(this.keep);
        m.inTransient = false;
        const after = new Map(store.getState().elements.map((e) => [e.id, e]));
        for (const [id, info] of m.pendingHeld) {
          if (info.maxRemoteVersion > 0) {
            const cur = after.get(id);
            const beforeEnd = snapshotBeforeEnd.get(id);
            if (this.keep && cur && beforeEnd) {
              expect(cur.x).toBe(beforeEnd.x);
              expect(cur.version).toBeGreaterThan(info.maxRemoteVersion);
            } else if (!this.keep && cur) {
              expect(cur.x).toBe(info.remoteX);
            }
          }
        }
        m.pendingHeld.clear();
        assertStrictlyOrderedIndices(store.getState().elements);
      }
      toString = () => `EndTransient(${this.keep})`;
    }

    class Undo implements fc.Command<StoreModel, RealStore> {
      check = (m: StoreModel) => !m.inTransient;
      run(_m: StoreModel, store: RealStore) {
        store.undo();
        assertStrictlyOrderedIndices(store.getState().elements);
      }
      toString = () => 'Undo()';
    }

    class Redo implements fc.Command<StoreModel, RealStore> {
      check = (m: StoreModel) => !m.inTransient;
      run(_m: StoreModel, store: RealStore) {
        store.redo();
        assertStrictlyOrderedIndices(store.getState().elements);
      }
      toString = () => 'Redo()';
    }

    const cmds = fc.commands(
      [
        fc.integer({ min: -200, max: 200 }).map((x) => new CommitAdd(x)),
        fc
          .tuple(fc.nat({ max: 20 }), fc.integer({ min: -50, max: 50 }))
          .map(([p, dx]) => new CommitMove(p, dx)),
        fc
          .tuple(
            fc.double({ min: 0, max: 0.999, noNaN: true }),
            fc.integer({ min: -200, max: 200 }),
          )
          .map(([r, x]) => new RemoteInsert(r, x)),
        fc.constant(new BeginTransient()),
        fc
          .tuple(fc.nat({ max: 20 }), fc.integer({ min: -200, max: 200 }))
          .map(([p, x]) => new TransientMove(p, x)),
        fc
          .tuple(
            fc.nat({ max: 20 }),
            fc.integer({ min: -500, max: 500 }),
            fc.integer({ min: 1, max: 30 }),
          )
          .map(([p, x, b]) => new RemoteUpdateExisting(p, x, b)),
        fc.boolean().map((keep) => new EndTransient(keep)),
        fc.constant(new Undo()),
        fc.constant(new Redo()),
      ],
      { maxCommands: 25 },
    );

    fc.assert(
      fc.property(cmds, (commands) => {
        const init = makeRect('init-0', 0, 'a1', 1);
        const store = createWhiteboardStore({ elements: [init] }, { sync: true });
        const model: StoreModel = { inTransient: false, nextId: 1, pendingHeld: new Map() };
        fc.modelRun(() => ({ model, real: store }), commands);
        const els = store.getState().elements;
        assertStrictlyOrderedIndices(els);
        expect(new Set(els.map((e) => e.id)).size).toBe(els.length);
        expect(store.getScene().elements.every((e) => !e.isDeleted)).toBe(true);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('reconcileElements is commutative for indexed elements and protects deferred IDs', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 1, max: 20 }), { minLength: 2, maxLength: 8 }),
        fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 8, maxLength: 8 }),
        (ids, versions) => {
          const mk = (id: number, v: number, nonce: number, idx: string) =>
            ({
              ...newElement('rectangle', { x: v * 10, y: 0, width: 20, height: 20 }),
              id: `e-${id}`,
              index: idx,
              version: v,
              versionNonce: nonce,
            }) as ExcalidrawElement;
          const a = orderByIndex(
            ids.map((id, i) => mk(id, versions[i % versions.length], i * 7 + 1, `a${id % 4}`)),
          );
          const b = orderByIndex(
            ids.map((id, i) =>
              mk(id, versions[(i + 3) % versions.length], i * 5 + 2, `a${id % 4}`),
            ),
          );
          const ab = reconcileElements(a, b).elements;
          const ba = reconcileElements(b, a).elements;
          expect(ab.map((e) => [e.id, e.version, e.versionNonce])).toEqual(
            ba.map((e) => [e.id, e.version, e.versionNonce]),
          );
          const protectedId = a[0].id;
          const res = reconcileElements(a, b, new Set([protectedId]));
          expect(res.elements.find((e) => e.id === protectedId)).toBe(a[0]);
          expect(res.deferred.some((e) => e.id === protectedId)).toBe(true);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('property: fractional indices & convertSkeletons label lifecycle', () => {
  it('generateKeyBetween and syncIndices always produce valid, strictly ascending keys', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 0.9999, noNaN: true }), { minLength: 1, maxLength: 40 }),
        (positions) => {
          const keys: string[] = [];
          for (const ratio of positions) {
            const idx = Math.floor(ratio * (keys.length + 1));
            const lower = idx > 0 ? keys[idx - 1] : null;
            const upper = idx < keys.length ? keys[idx] : null;
            const k = generateKeyBetween(lower, upper);
            expect(isValidIndex(k)).toBe(true);
            if (lower !== null) expect(lower < k).toBe(true);
            if (upper !== null) expect(k < upper).toBe(true);
            keys.splice(idx, 0, k);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );

    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            fc.constant(null),
            fc.constant('INVALID'),
            fc.constantFrom('a0', 'a1', 'a2', 'a2', 'a5', 'a9', 'b00'),
          ),
          { minLength: 1, maxLength: 25 },
        ),
        (rawIndices) => {
          const synced = syncIndices(rawIndices.map((index) => ({ index })));
          for (let i = 0; i < synced.length; i++) {
            expect(isValidIndex(synced[i].index)).toBe(true);
            if (i > 0)
              expect((synced[i - 1].index as string) < (synced[i].index as string)).toBe(true);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('convertSkeletons preserves container layer and leaves zero orphaned bound labels on replace', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: null }),
        fc.boolean(),
        (oldLabel, newLabel, useCustomId) => {
          const below = {
            ...newElement('rectangle', { x: 0, y: 0, width: 40, height: 40 }),
            id: 'lo',
            index: 'a0',
          };
          const above = {
            ...newElement('rectangle', { x: 0, y: 0, width: 40, height: 40 }),
            id: 'hi',
            index: 'a5',
          };

          const first = convertSkeletons(
            [
              {
                id: 'box1',
                type: 'rectangle',
                x: 0,
                y: 0,
                width: 140,
                height: 70,
                index: 'a2',
                label: { text: oldLabel },
              },
            ],
            [below, above],
          );
          const sceneAfterFirst = reconcileElements(
            [below, above],
            [...first.created, ...first.touched],
          ).elements;

          const replacement: Record<string, unknown> = {
            id: 'box1',
            type: 'rectangle',
            x: 20,
            y: 10,
            width: 160,
            height: 80,
          };
          if (newLabel !== null) {
            replacement.label = useCustomId
              ? { id: 'custom-lbl', text: newLabel }
              : { text: newLabel };
          }

          const second = convertSkeletons([replacement as { type: string }], sceneAfterFirst);
          const finalScene = reconcileElements(sceneAfterFirst, [
            ...second.created,
            ...second.touched,
          ]).elements;

          const box = finalScene.find((e) => e.id === 'box1')!;
          expect(box.index).toBe('a2');

          const liveTextsForBox = finalScene.filter(
            (e): e is TextElement => e.type === 'text' && !e.isDeleted && e.containerId === 'box1',
          );
          const boundTextIds = (box.boundElements ?? [])
            .filter((b) => b.type === 'text')
            .map((b) => b.id);

          if (newLabel !== null) {
            expect(liveTextsForBox).toHaveLength(1);
            expect(boundTextIds).toEqual([liveTextsForBox[0].id]);
            expect(liveTextsForBox[0].originalText).toBe(newLabel);
          } else {
            expect(liveTextsForBox).toHaveLength(0);
            expect(boundTextIds).toHaveLength(0);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('property: updateBoundArrows idempotence & elbow routing invariants', () => {
  it('updateBoundArrows is idempotent when both bound targets move simultaneously', () => {
    const shapeTypeArb = fc.constantFrom('rectangle', 'ellipse', 'diamond') as fc.Arbitrary<
      'rectangle' | 'ellipse' | 'diamond'
    >;

    fc.assert(
      fc.property(
        shapeTypeArb,
        shapeTypeArb,
        finiteCoord,
        finiteCoord,
        finiteCoord,
        finiteCoord,
        positiveDim,
        positiveDim,
        fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
        fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
        (t1, t2, x1, y1, x2, y2, w, h, a1, a2) => {
          const s1 = newElement(t1, { id: 's1', x: 0, y: 0, width: w, height: h, angle: a1 });
          const s2 = newElement(t2, { id: 's2', x: 300, y: 0, width: w, height: h, angle: a2 });
          const arrow = newLinearElement('arrow', {
            id: 'a1',
            x: w + 4,
            y: h / 2,
            points: [
              [0, 0],
              [200, 0],
            ],
          });
          let els: ExcalidrawElement[] = [s1, s2, arrow];
          els = bindLinearEnd(els, 'a1', 'start', 's1');
          els = bindLinearEnd(els, 'a1', 'end', 's2');

          const moved = els.map((el) => {
            if (el.id === 's1') return { ...el, x: x1, y: y1 };
            if (el.id === 's2') return { ...el, x: x2, y: y2 };
            return el;
          });
          const changed = new Set(['s1', 's2']);
          const pass1 = updateBoundArrows(moved, changed);
          const pass2 = updateBoundArrows(pass1, changed);
          const arr1 = pass1.find((e) => e.id === 'a1') as LinearElement;
          const arr2 = pass2.find((e) => e.id === 'a1') as LinearElement;

          expect(Number.isFinite(arr1.x) && Number.isFinite(arr1.y)).toBe(true);
          expect(arr1.points.flat().every(Number.isFinite)).toBe(true);
          expect(arr2.x).toBe(arr1.x);
          expect(arr2.y).toBe(arr1.y);
          expect(arr2.points).toEqual(arr1.points);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('routeElbowArrow and updateElbowArrow always produce >=2 orthogonal, deterministic points', () => {
    const obstacleArb = fc
      .tuple(finiteCoord, finiteCoord, positiveDim, positiveDim)
      .map(([x, y, w, h]): Bounds => [x, y, x + w, y + h]);

    fc.assert(
      fc.property(
        fc.tuple(finiteCoord, finiteCoord),
        fc.tuple(finiteCoord, finiteCoord),
        fc.array(obstacleArb, { minLength: 0, maxLength: 6 }),
        (start, end, obstacles) => {
          const pts = routeElbowArrow(start as Point, end as Point, { obstacles });
          expect(pts.length).toBeGreaterThanOrEqual(2);
          expect(pts[0]).toEqual(start);
          expect(pts.at(-1)).toEqual(end);
          for (let i = 1; i < pts.length; i++) {
            const dx = Math.abs(pts[i][0] - pts[i - 1][0]);
            const dy = Math.abs(pts[i][1] - pts[i - 1][1]);
            expect(dx === 0 || dy === 0).toBe(true);
          }
          expect(routeElbowArrow(start as Point, end as Point, { obstacles })).toEqual(pts);

          const arrow = newLinearElement('arrow', {
            id: 'eb',
            x: start[0],
            y: start[1],
            elbowed: true,
            points: [
              [0, 0],
              [end[0] - start[0], end[1] - start[1]],
            ],
          });
          const shapes = obstacles.map((b, i) =>
            newElement('rectangle', {
              id: `obs-${i}`,
              x: b[0],
              y: b[1],
              width: b[2] - b[0],
              height: b[3] - b[1],
            }),
          );
          const updated = updateElbowArrow(arrow, [...shapes, arrow]);
          expect(updated.points.length).toBeGreaterThanOrEqual(2);
          const abs = getLinearAbsolutePoints(updated);
          for (let i = 1; i < abs.length; i++) {
            const dx = Math.abs(abs[i][0] - abs[i - 1][0]);
            const dy = Math.abs(abs[i][1] - abs[i - 1][1]);
            expect(dx < 1e-6 || dy < 1e-6).toBe(true);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );

    fc.assert(
      fc.property(finiteCoord, finiteCoord, (x, y) => {
        const arrow = newLinearElement('arrow', {
          id: 'deg',
          x,
          y,
          elbowed: true,
          points: [
            [0, 0],
            [0, 0],
          ],
        });
        const updated = updateElbowArrow(arrow, [arrow]);
        expect(updated.points.length).toBeGreaterThanOrEqual(2);
      }),
      { numRuns: 30 },
    );
  });
});

describe('property: sameContent, parseClipboard, card defaults, geometry bounds & selection', () => {
  it('sameContent is invariant to key order (top-level and nested) and version metadata', () => {
    fc.assert(
      fc.property(
        finiteCoord,
        finiteCoord,
        positiveDim,
        fc.integer({ min: 1, max: 1000 }),
        fc.integer({ min: 1, max: 1000 }),
        fc.string({ minLength: 1, maxLength: 12 }),
        (x, y, w, v1, v2, tag) => {
          const base = {
            id: 'r1',
            type: 'rectangle',
            x,
            y,
            width: w,
            height: 50,
            customData: { alpha: 1, beta: tag },
          };
          const a = {
            ...base,
            version: v1,
            versionNonce: v1 * 3,
            updated: 100,
          } as unknown as ExcalidrawElement;
          const b = {
            updated: 999,
            customData: { beta: tag, alpha: 1 },
            height: 50,
            width: w,
            y,
            x,
            type: 'rectangle',
            id: 'r1',
            versionNonce: v2 * 7,
            version: v2,
          } as unknown as ExcalidrawElement;
          expect(sameContent(a, b)).toBe(true);

          const mutated = { ...b, x: x + 1 } as ExcalidrawElement;
          expect(sameContent(a, mutated)).toBe(false);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('parseClipboard handles roundtrip, plain text, invalid JSON, and foreign JSON consistently', () => {
    fc.assert(
      fc.property(
        fc
          .string({ minLength: 1, maxLength: 40 })
          .filter((s) => s.trim().length > 0 && !s.trim().startsWith('{')),
        (plain) => {
          expect(parseClipboard(plain)).toEqual({ text: plain });
        },
      ),
      { numRuns: NUM_RUNS },
    );

    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 20 }), fc.integer(), (k, v) => {
        const foreign = JSON.stringify({ [k]: v });
        expect(parseClipboard(foreign)).toBeNull();
        const invalid = `{not-json:${v}`;
        expect(parseClipboard(invalid)).toEqual({ text: invalid });
      }),
      { numRuns: NUM_RUNS },
    );

    fc.assert(
      fc.property(finiteCoord, finiteCoord, (x, y) => {
        const el = newElement('rectangle', { id: 'c1', x, y, width: 50, height: 30 });
        const serialized = serializeClipboard([el], {});
        const parsed = parseClipboard(serialized);
        expect(parsed).toEqual({ elements: [el], files: {} });
      }),
      { numRuns: 30 },
    );
  });

  it('card (richtext) restore applies defaults and resolves non-collapsing finite heights', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1, maxLength: 30 }), { minLength: 1, maxLength: 6 }),
        fc.integer({ min: 80, max: 400 }),
        fc.integer({ min: 1, max: 20 }),
        (lines, width, tinyHeight) => {
          const raw = {
            id: 'card-1',
            type: 'richtext',
            x: 0,
            y: 0,
            width,
            height: tinyHeight,
            content: paragraphs(lines),
          } as unknown as ExcalidrawElement;
          const normalized = normalizeElement(raw);
          expect(normalized.backgroundColor).toBe('#ffec99');
          expect(normalized.groupIds).toEqual([]);
          const [resolved] = resolveRichTextHeights([normalized]);
          expect(Number.isFinite(resolved.height)).toBe(true);
          expect(resolved.height).toBeGreaterThanOrEqual(tinyHeight);
          expect(resolved.height).toBeGreaterThan(20);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('formatBarPosition always clamps within canvas bounds', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -2000, max: 4000 }),
        fc.integer({ min: -2000, max: 4000 }),
        fc.integer({ min: 1, max: 3000 }),
        fc.integer({ min: 1, max: 2000 }),
        (left, top, width, height) => {
          const [x, y] = formatBarPosition(left, top, { width, height });
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(x).toBeGreaterThanOrEqual(8);
          if (width >= 456) expect(x).toBeLessThanOrEqual(width - 448);
          expect(y).toBeGreaterThanOrEqual(44);
          if (height >= 52) expect(y).toBeLessThanOrEqual(height - 8);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('labelCuts produces area enclosing the line and hole enclosing the bound text', () => {
    fc.assert(
      fc.property(
        finiteCoord,
        finiteCoord,
        finiteCoord,
        finiteCoord,
        positiveDim,
        positiveDim,
        (lx, ly, dx, dy, tw, th) => {
          const line = newLinearElement('arrow', {
            id: 'line-1',
            x: lx,
            y: ly,
            width: Math.abs(dx),
            height: Math.abs(dy),
            points: [
              [0, 0],
              [dx, dy],
            ],
          });
          const text: TextElement = {
            ...newTextElement({ text: 'lbl', containerId: 'line-1' }),
            id: 'txt-1',
            x: lx + dx / 2 - tw / 2,
            y: ly + dy / 2 - th / 2,
            width: tw,
            height: th,
          };
          const cuts = labelCuts([line, text]);
          const cut = cuts.get('line-1');
          expect(cut).toBeDefined();
          const [ax, ay, aw, ah] = cut!.area;
          const [hx, hy, hw, hh] = cut!.hole;
          expect(aw).toBeGreaterThan(0);
          expect(ah).toBeGreaterThan(0);
          expect(hx).toBe(text.x - 4);
          expect(hy).toBe(text.y - 4);
          expect(hw).toBe(text.width + 8);
          expect(hh).toBe(text.height + 8);
          expect(ax).toBeLessThanOrEqual(Math.min(lx, lx + dx) - 64);
          expect(ax + aw).toBeGreaterThanOrEqual(Math.max(lx, lx + dx) + 64);
          expect(ay).toBeLessThanOrEqual(Math.min(ly, ly + dy) - 64);
          expect(ay + ah).toBeGreaterThanOrEqual(Math.max(ly, ly + dy) + 64);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('hitTestElement and selectInBox preserve exact geometric invariants', () => {
    fc.assert(
      fc.property(
        finiteCoord,
        finiteCoord,
        fc.array(
          fc.tuple(fc.integer({ min: -100, max: 100 }), fc.integer({ min: -100, max: 100 })),
          {
            minLength: 2,
            maxLength: 20,
          },
        ),
        fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
        (x, y, pts, angle) => {
          const fd = newFreedrawElement({
            id: 'fd-1',
            x,
            y,
            angle,
            points: pts as Array<[number, number]>,
          });
          const abs = getLinearAbsolutePoints(fd);
          expect(hitTestElement(fd, abs[0], 4)).toBe(true);
          expect(hitTestElement(fd, abs.at(-1)!, 4)).toBe(true);
          const [minX, minY, maxX, maxY] = getElementBounds(fd);
          expect(hitTestElement(fd, [maxX + 100, maxY + 100], 4)).toBe(false);
          expect(hitTestElement(fd, [minX - 100, minY - 100], 4)).toBe(false);
        },
      ),
      { numRuns: NUM_RUNS },
    );

    fc.assert(
      fc.property(
        fc.array(fc.tuple(finiteCoord, finiteCoord, fc.integer({ min: 0, max: 3 })), {
          minLength: 1,
          maxLength: 16,
        }),
        finiteCoord,
        finiteCoord,
        positiveDim,
        positiveDim,
        (items, bx, by, bw, bh) => {
          const elements = items.map(([x, y, g], i) =>
            newElement('rectangle', {
              id: `r-${i}`,
              x,
              y,
              width: 30,
              height: 20,
              groupIds: g === 0 ? [] : [`g-${g}`],
            }),
          );
          const store = createWhiteboardStore({ elements });
          const box: Bounds = [bx, by, bx + bw, by + bh];
          const selected = selectInBox(store.getState(), box);
          for (const id of selected) {
            const el = elements.find((e) => e.id === id)!;
            const topGroup = el.groupIds?.at(-1);
            if (topGroup) {
              const members = elements.filter((e) => e.groupIds?.includes(topGroup));
              for (const m of members) expect(selected.has(m.id)).toBe(true);
            }
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
