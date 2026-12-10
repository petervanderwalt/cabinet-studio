import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import initOC from '../lib/cad/opencascade.js';
import { measureVolume, setOC } from '../lib/cad/replicad.js?v=20261103c';
import { buildCadPanel, placeStepPart } from '../js/cad-solids.js';
import { cabinetTypeLabel, computePanels, defaultCabinet, validateCabinet } from '../js/cabinet-math.js';
import { buildNestingPlan } from '../js/nesting.js';
import { panelSolidData } from '../js/panel-solid.js';
import { addCabinet, buildProjectPanels, createProjectFromConfig, getActiveCabinet, normalizeProject, serializeProject } from '../js/project-io.js';

globalThis.window = { JSZip: (await import('../lib/jszip.min.js')).default };
const { downloadManufacturingZip, getPanelOutline, panelToDxf, sheetToDxf } = await import('../js/dxf-writer.js');

const mixed = { ...defaultCabinet(), variant: 'drawer-door', upperFrontHeight: 165 };
const mixedParts = computePanels(mixed);
const drawer = mixedParts.find(p => p.type === 'drawer');
const doors = mixedParts.filter(p => p.type === 'door');
assert.equal(doors.length, 2);
assert.equal(drawer.cutHeight, 165);
assert.equal(drawer.posY - drawer.sizeY / 2 - (doors[0].posY + doors[0].sizeY / 2), mixed.reveal);
assert.equal(mixedParts.filter(p => p.type === 'drawer-box').length, 5);
for (const side of mixedParts.filter(p => p.id.startsWith('side-'))) {
  assert.ok(side.holes.some(h => h.purpose === 'hinge-mounting-plate'));
  assert.ok(side.holes.some(h => h.purpose === 'drawer-runner-reference'));
}
assert.ok(mixedParts.filter(p => p.type === 'shelf').every(p => p.posY + p.sizeY / 2 < drawer.posY - drawer.sizeY / 2));

const sink = { ...mixed, variant: 'sink', hasTop: true };
const sinkParts = computePanels(sink);
assert.equal(sinkParts.find(p => p.id === 'sink-false-front').holes.length, 0);
assert.equal(sinkParts.filter(p => p.type === 'door').length, 2);
assert.ok(sinkParts.some(p => p.id === 'stretcher-front'));
assert.ok(sinkParts.every(p => !['shelf', 'drawer', 'drawer-box'].includes(p.type) && p.id !== 'top'));
assert.deepEqual(computePanels({ ...sink, upperFrontHeight: 500 }), []);
assert.match(validateCabinet({ ...sink, upperFrontHeight: 500 }).join(' '), /upper front height/);

const shallow = { ...mixed, depth: 60 };
assert.deepEqual(computePanels(shallow), []);
assert.match(validateCabinet(shallow).join(' '), /increase cabinet depth/i);
const crowded = { ...mixed, height: 600, shelves: { count: 20, thickness: 18 } };
assert.deepEqual(computePanels(crowded), []);
assert.match(validateCabinet(crowded).join(' '), /reduce shelf count or thickness/i);

let download;
globalThis.URL.createObjectURL = blob => { download = blob; return 'blob:test'; };
globalThis.URL.revokeObjectURL = () => {};
globalThis.document = { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } };
const blindManifestConfig = { ...defaultCabinet(), variant: 'blind' };
for (const config of [mixed, sink, blindManifestConfig]) {
  const project = createProjectFromConfig(config);
  await downloadManufacturingZip({ config: project.cabinets[0].config, panels: buildProjectPanels(project), project });
  const zip = await window.JSZip.loadAsync(await download.arrayBuffer());
  const manifest = await zip.file('manifest.txt').async('string');
  assert.ok(manifest.includes(cabinetTypeLabel(config)));
  assert.match(manifest, config.variant === 'drawer-door' ? /DRAWERS\s+Count:\s+1/ : /DRAWERS\s+Count:\s+0/);
  if (config.variant === 'blind') {
    assert.match(manifest, /Blind section:\s+right, 350 mm nominal/);
    assert.match(manifest, /Blind panel cut width:\s+333\.5 mm/);
  }
}
const invalidProject = addCabinet(createProjectFromConfig(defaultCabinet()), { ...sink, upperFrontHeight: 500 });
const beforeRejectedExport = download;
await assert.rejects(downloadManufacturingZip({
  config: getActiveCabinet(invalidProject).config, project: invalidProject, panels: buildProjectPanels(invalidProject),
}), /No parts were generated for Cabinet 2/);
assert.equal(download, beforeRejectedExport);

setOC(await initOC({
  print: () => {},
  wasmBinary: readFileSync(new URL('../lib/cad/replicad_single.wasm', import.meta.url)),
}));

for (const category of ['base', 'wall']) {
  for (const blindSide of ['left', 'right']) {
    const blind = { ...defaultCabinet(), category, variant: 'blind', blindSide, blindWidth: 320 };
    const parts = computePanels(blind);
    const fixed = parts.find(p => p.id === 'blind-front');
    const door = parts.find(p => p.type === 'door');
    assert.equal(parts.filter(p => p.type === 'door').length, 1);
    const wallThickness = blind.materials.caseThickness;
    const doorThickness = blind.materials.doorThickness;
    assert.equal(fixed.cutWidth, blind.blindWidth + blind.reveal / 2 - wallThickness);
    assert.equal(fixed.holes.length, 0);
    assert.equal(fixed.posZ - fixed.sizeZ / 2, door.posZ + doorThickness / 2);
    assert.equal(blindSide === 'left' ? fixed.posX - fixed.sizeX / 2 : blind.width - (fixed.posX + fixed.sizeX / 2), wallThickness);
    assert.ok(parts.filter(p => p.type === 'shelf').every(p => p.posZ - p.sizeZ / 2 >= fixed.posZ + fixed.sizeZ / 2));
    assert.equal(fixed.posX < door.posX, blindSide === 'left');
    assert.equal(Math.abs(fixed.posX - door.posX) - (fixed.sizeX + door.sizeX) / 2, blind.reveal);
    assert.equal(door.hingeSide, blindSide === 'left' ? 'right' : 'left');
    assert.ok(parts.find(p => p.id === `side-${door.hingeSide}`).holes.some(h => h.purpose === 'hinge-mounting-plate'));
  }

  const corner = { ...defaultCabinet(), category, variant: 'corner', width: 960, depth: 880, cornerLegDepth: 520 };
  const project = normalizeProject(JSON.parse(serializeProject(createProjectFromConfig(corner))));
  const restored = project.cabinets[0].config;
  assert.match(cabinetTypeLabel(restored), /90° Corner/);
  assert.equal(restored.cornerLegDepth, 520);
  const parts = computePanels(restored);
  assert.equal(parts.filter(p => p.type === 'door').length, 2);
  assert.equal(parts.some(p => p.id === 'top'), category === 'wall');
  assert.equal(parts.some(p => p.id === 'toe-kick-return'), category === 'base');
  assert.ok(parts.every(p => p.cutWidth > 0 && p.cutHeight > 0 && p.cutThickness > 0));
  const floor = parts.find(p => p.id === 'bottom');
  const [recess] = floor.notches;
  const expectedVolume = (floor.cutWidth * floor.cutHeight - recess.width * recess.height) * floor.cutThickness;
  assert.equal(panelSolidData(floor).volume, expectedVolume);
  const localFloor = buildCadPanel(floor);
  assert.ok(Math.abs(measureVolume(localFloor) - expectedVolume) < 0.001);
  localFloor.delete();
  assert.equal(getPanelOutline(floor).length, 6);
  assert.equal(panelToDxf(floor).match(/\nVERTEX\n/g).length, 6);

  const returnDoor = parts.find(p => p.id === 'door-2');
  assert.equal(returnDoor.rotationY, 90);
  const localDoor = buildCadPanel(returnDoor);
  const placed = placeStepPart(localDoor, returnDoor);
  const [lo, hi] = placed.boundingBox.bounds;
  assert.ok(Math.abs(hi[0] - lo[0] - returnDoor.cutThickness) < 0.001);
  assert.ok(Math.abs(hi[1] - lo[1] - returnDoor.cutWidth) < 0.001);
  assert.ok(Math.abs(hi[2] - lo[2] - returnDoor.cutHeight) < 0.001);
  assert.ok(localDoor.mesh().triangles.length > 0);
  placed.delete();
  localDoor.delete();

  const allParts = buildProjectPanels(project);
  assert.equal(allParts.length, parts.length);
  const plan = buildNestingPlan(allParts, corner.nesting);
  const sheet = plan.groups.flatMap(group => group.sheets).find(s => s.placements.some(p => p.panel.id.endsWith('__bottom')));
  assert.ok(sheet);
  assert.match(sheetToDxf(sheet, plan.options), /CUTLINE/);
}

console.log('PASS: six cabinet types, blind handing, invalid dimensions, project reload, nesting, DXF and rotated STEP solids');
