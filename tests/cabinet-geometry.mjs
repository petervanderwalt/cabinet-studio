import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import initOC from '../lib/cad/opencascade.js';
import { measureVolume, setOC } from '../lib/cad/replicad.js?v=20261103c';
import { buildCadPanel, placeStepPart } from '../js/cad-solids.js';
import { CABINET_TYPES, computePanels, defaultCabinet } from '../js/cabinet-math.js';
import { frontLayout } from '../js/front-layout.js';
import { applyHardwarePreset } from '../js/hardware-library.js';
import { panelSolidData, panelVoids } from '../js/panel-solid.js';

globalThis.window = {};
const { getPanelOutline, panelToDxf } = await import('../js/dxf-writer.js');

function occupiedBoxes(panel) {
  const size = [panel.sizeX, panel.sizeY, panel.sizeZ];
  const voids = panelVoids(panel);
  const axes = size.map((length, i) => [...new Set([0, length, ...voids.flatMap(box =>
    box[i].map(value => Math.max(0, Math.min(length, value))))])].sort((a, b) => a - b));
  const boxes = [];
  for (let x = 1; x < axes[0].length; x++) {
    for (let y = 1; y < axes[1].length; y++) {
      for (let z = 1; z < axes[2].length; z++) {
        const ranges = [x, y, z].map((index, axis) => [axes[axis][index - 1], axes[axis][index]]);
        const centers = ranges.map(([lo, hi]) => (hi + lo) / 2);
        if (voids.some(box => box.every(([lo, hi], i) => centers[i] > lo && centers[i] < hi))) continue;
        const [px, py, pz] = ranges.map((range, i) => range.map(value => value - size[i] / 2));
        boxes.push(panel.rotationY
          ? [pz.map(value => panel.posX + value), py.map(value => panel.posY + value), px.reverse().map(value => panel.posZ - value)]
          : [px, py, pz].map((range, i) => range.map(value => value + [panel.posX, panel.posY, panel.posZ][i])));
      }
    }
  }
  return boxes;
}

function hasIntersection(a, b) {
  return a.every(([lo, hi], axis) => Math.min(hi, b[axis][1]) - Math.max(lo, b[axis][0]) > 0.001);
}

const source = readFileSync(new URL('../js/three-viewport.js', import.meta.url), 'utf8');
const motion = source.match(/_applyConcealedHingeMotion\(state\) \{([\s\S]*?)\n  \}/)[1];
const applyMotion = runInNewContext(`(state) => {${motion}}`);
const toggle = source.match(/_toggleAnim\(panel\) \{([\s\S]*?)\n  \}/)[1];
const render = source.match(/_renderFrame\(\) \{([\s\S]*?)\n  \}/)[1];
const cornerPreview = {
  _lastWasCorner: true,
  _cadRevision: 0,
  _readyRevision: null,
  _toggleAnim: runInNewContext(`(function(panel) {${toggle}})`),
  _renderFrame: runInNewContext(`(function() {${render}})`),
  _updateFog() {},
  renderer: { render() {} },
  _applyConcealedHingeMotion() {},
  _requestRender() { this.queued = true; },
};
const previewMain = { type: 'door', current: 1.5, target: 1.5, max: 1.5 };
const previewReturn = { type: 'door', current: 0, target: 0, max: 1.5 };
cornerPreview.animStates = new Map([['main', previewMain], ['return', previewReturn]]);
cornerPreview._toggleAnim({ id: 'return' });
for (let frame = 0; cornerPreview.queued && frame < 100; frame++) {
  cornerPreview.queued = false;
  cornerPreview._renderFrame();
  assert.ok(previewMain.current === 0 || previewReturn.current === 0, 'corner preview opens only one leaf at a time');
}
assert.equal(previewMain.current, 0);
assert.equal(previewReturn.current, previewReturn.max);

function frontPolygon(panel, angle = 0) {
  const thickness = panel.sizeZ;
  const sign = panel.hingeSide === 'right' ? -1 : 1;
  const pivot = { position: {}, rotation: {} };
  const pivotBaseX = -sign * panel.sizeX / 2;
  applyMotion({
    current: angle, doorThickness: thickness, hingeClearance: 1.5,
    hingeForwardTravel: Math.max(25, thickness * 1.4), sign,
    pivotGroup: pivot, pivotBaseX, pivotBaseZ: thickness / 2,
  });
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([w, d]) => {
    const x = (w - 0.5) * panel.sizeX - pivotBaseX;
    const z = (d - 1) * thickness;
    const turn = pivot.rotation.y;
    const lx = pivot.position.x + x * Math.cos(turn) + z * Math.sin(turn);
    const lz = pivot.position.z - x * Math.sin(turn) + z * Math.cos(turn);
    return panel.rotationY ? [panel.posX + lz, panel.posZ - lx] : [panel.posX + lx, panel.posZ + lz];
  });
}

function frontsIntersect(a, b) {
  return [a, b].every(points => points.slice(0, 2).every(([x, z], i) => {
    const [nx, nz] = points[i + 1];
    const project = polygon => polygon.map(([px, pz]) => px * (nz - z) - pz * (nx - x));
    const aa = project(a), bb = project(b);
    return Math.min(Math.max(...aa), Math.max(...bb)) - Math.max(Math.min(...aa), Math.min(...bb)) > 0.001;
  }));
}

function boxFootprint([[x0, x1], , [z0, z1]]) {
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

const configs = CABINET_TYPES.map(([key, label]) => {
  const [category, kind] = key.split(':');
  const config = defaultCabinet();
  config.category = category;
  config.hasTop = category === 'wall';
  config.depth = category === 'wall' ? 320 : 560;
  if (kind === 'doors' || kind === 'drawers') config.front.mode = kind;
  else config.variant = kind;
  if (kind === 'drawers') {
    config.drawers.count = 3;
    config.drawers.heights = Array(3).fill((frontLayout(config).height - 2 * config.reveal) / 3);
  }
  if (kind === 'corner') {
    config.width = config.depth = category === 'wall' ? 650 : 950;
    config.cornerLegDepth = category === 'wall' ? 320 : 560;
  }
  return [label, config];
});

for (const [label, config] of [...configs,
  ...configs.filter(([, config]) => config.variant === 'blind').map(([label, config]) =>
    [label + ' (left)', { ...config, blindSide: 'left' }]),
  ...configs.filter(([, config]) => config.variant !== 'corner').map(([label, config]) =>
    [label + ' (grooved back)', { ...config, backMount: 'grooved-in' }]),
  ...configs.filter(([, config]) => config.variant !== 'corner').map(([label, config]) =>
    [label + ' (inset fronts)', { ...config, overlay: { type: 'inset' } }]),
  ...configs.filter(([, config]) => ['blind', 'sink', 'standard'].includes(config.variant) && config.front.mode === 'doors')
    .map(([label, config]) => [label + ' (face frame)', { ...config, construction: 'face-frame' }]),
  ...configs.filter(([, config]) => config.variant === 'corner').map(([label, config]) =>
    [label + ' (unequal spans, thick front)', { ...config, width: 975, depth: 830, cornerLegDepth: 510,
      hasTop: true, reveal: 1, materials: { ...config.materials, caseThickness: 19, doorThickness: 26 } }]),
  ...configs.filter(([, config]) => config.variant === 'corner').map(([label, config]) =>
    [label + ' (short doors)', { ...config, width: 475, depth: 500, cornerLegDepth: 340, reveal: 0 }]),
  ...configs.filter(([, config]) => config.variant === 'corner').map(([label, config]) =>
    [label + ' (matched Blum hinges)', applyHardwarePreset(config, 'hinge-blum-71b3550')]),
]) {
  const panels = computePanels(config);
  assert.ok(panels.length, label);
  const solids = panels.map(occupiedBoxes);
  for (const [i, panel] of panels.entries()) {
    const localSolid = panelSolidData(panel);
    const points = getPanelOutline(panel);
    assert.ok(localSolid.volume > 0 && localSolid.positions.every(Number.isFinite), `${label} / ${panel.name}`);
    const vertices = panelToDxf(panel).split('\nSEQEND\n')[0].split('\nVERTEX\n').slice(1);
    assert.deepEqual(vertices.map(vertex => {
      const [, x, y] = vertex.match(/^8\nCUTLINE\n10\n([^\n]+)\n20\n([^\n]+)/);
      return [Number(x), Number(y)];
    }), points.map(({ x, y }) => [x, y]));
    const outlineVolume = Math.abs(points.reduce((area, point, index) => {
      const next = points[(index + 1) % points.length];
      return area + point.x * next.y - next.x * point.y;
    }, 0)) * panel.cutThickness / 2;
    if (!panel.grooves.length) assert.ok(Math.abs(outlineVolume - localSolid.volume) < 0.001, `${label} / ${panel.name} DXF volume`);
    for (let j = i + 1; j < panels.length; j++) {
      assert.ok(!solids[i].some(a => solids[j].some(b => hasIntersection(a, b))),
        `${label}: ${panel.name} intersects ${panels[j].name}`);
    }
  }
  const doors = panels.filter(panel => panel.type === 'door');
  const fixed = panels.filter(panel => ['fixed-front', 'drawer'].includes(panel.type));
  const angles = Array.from({ length: 56 }, (_, i) => i * Math.PI / 90);
  for (const [i, door] of doors.entries()) {
    const adjacent = [...doors.slice(i + 1), ...fixed].filter(other =>
      Math.abs(door.posY - other.posY) < (door.sizeY + other.sizeY) / 2 - 0.001);
    for (const other of adjacent) for (const a of angles) for (const b of other.type === 'door' ? angles : [0]) {
      if (config.variant === 'corner' && a > 0 && b > 0) continue;
      assert.ok(!frontsIntersect(frontPolygon(door, a), frontPolygon(other, b)),
        `${label}: ${door.name} and ${other.name} during opening (${a}, ${b})`);
    }
    for (const [index, panel] of panels.entries()) {
      if (panel.type === 'door') continue;
      const yMin = door.posY - door.sizeY / 2, yMax = door.posY + door.sizeY / 2;
      for (const box of solids[index]) {
        if (Math.min(yMax, box[1][1]) - Math.max(yMin, box[1][0]) < 0.001) continue;
        for (const angle of angles) {
          assert.ok(!frontsIntersect(frontPolygon(door, angle), boxFootprint(box)),
            `${label}: ${door.name} hits ${panel.name} during opening (${angle})`);
        }
      }
    }
  }
  for (const front of panels.filter(panel => panel.type === 'drawer')) {
    const travel = front.runnerTravel || (front.drawDepth || 400) * 0.8;
    const inDrawer = panel => panel.id === front.id || panel.id.startsWith(front.id + '-');
    for (const [i, panel] of panels.entries()) {
      if (!inDrawer(panel)) continue;
      for (const [j, fixed] of panels.entries()) {
        if (inDrawer(fixed)) continue;
        for (const [x, y, z] of solids[i]) {
          assert.ok(!solids[j].some(box => hasIntersection([x, y, [z[0] - travel, z[1]]], box)),
            `${label}: ${panel.name} hits ${fixed.name} during drawer travel`);
        }
      }
    }
  }
}

setOC(await initOC({
  print: () => {},
  wasmBinary: readFileSync(new URL('../lib/cad/replicad_single.wasm', import.meta.url)),
}));

for (const [label, config] of configs) {
  for (const panel of computePanels(config)) {
    const local = buildCadPanel(panel);
    const placed = placeStepPart(local, panel);
    const [low, high] = placed.boundingBox.bounds;
    const x = panel.rotationY ? panel.sizeZ : panel.sizeX;
    const z = panel.rotationY ? panel.sizeX : panel.sizeZ;
    const center = [panel.posX, -panel.posZ, panel.posY];
    const size = [x, z, panel.sizeY];
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Math.abs(low[axis] - (center[axis] - size[axis] / 2)) < 0.001
        && Math.abs(high[axis] - (center[axis] + size[axis] / 2)) < 0.001,
      `${label}: ${panel.name} STEP size and position on axis ${axis}`);
    }
    const volume = measureVolume(placed);
    assert.ok(volume > 0 && volume <= panelSolidData(panel).volume + 0.001,
      `${label}: ${panel.name} STEP solid volume`);
    placed.delete();
    local.delete();
  }
}

console.log('Checked cabinet assemblies, front motion, DXF profiles, and STEP panel positions for all ten types');
