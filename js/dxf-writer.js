import { dimension, formatLength, isImperial, toDisplay, stockDimension, unitLabel } from './units.js?v=20261020h';
import { cabinetTypeLabel, inferFrontMode } from './cabinet-math.js?v=20261210a';
import { HARDWARE_CATEGORIES, hardwareBom, selectedHardware } from './hardware-library.js?v=20261209a';

const JSZip = window.JSZip;

function pair(lines, code, value) {
  lines.push(`${code}\n${value}`);
}

function writeLayer(lines, name, color, ltype = 'CONTINUOUS') {
  pair(lines, 0, 'LAYER');
  pair(lines, 2, name);
  pair(lines, 70, 0);
  pair(lines, 62, color);
  pair(lines, 6, ltype);
}

function createDxfDocument(entitiesWriter, drillLayers = []) {
  const lines = [];

  pair(lines, 0, 'SECTION');
  pair(lines, 2, 'HEADER');
  pair(lines, 9, '$ACADVER');
  pair(lines, 1, 'AC1009');
  pair(lines, 9, '$INSUNITS');
  pair(lines, 70, isImperial() ? 1 : 4);
  pair(lines, 0, 'ENDSEC');

  pair(lines, 0, 'SECTION');
  pair(lines, 2, 'TABLES');
  pair(lines, 0, 'TABLE');
  pair(lines, 2, 'LAYER');
  pair(lines, 70, 9 + drillLayers.length);
  writeLayer(lines, '0', 7);
  writeLayer(lines, 'CUTLINE', 1);
  writeLayer(lines, 'DRILL', 3);
  writeLayer(lines, 'GROOVE', 5);
  writeLayer(lines, 'DOOR_DETAIL', 6);
  writeLayer(lines, 'LABEL', 7);
  writeLayer(lines, 'SHEET', 8);
  writeLayer(lines, 'GAP', 2, 'DASHED');
  writeLayer(lines, 'OFFCUT', 9, 'DASHED');
  for (const layer of drillLayers) writeLayer(lines, layer, 3);
  pair(lines, 0, 'ENDTAB');
  pair(lines, 0, 'ENDSEC');

  pair(lines, 0, 'SECTION');
  pair(lines, 2, 'ENTITIES');
  entitiesWriter({
    polyline: (points, layer = 'CUTLINE', closed = true) => writePolyline(lines, points.map(p => ({ ...p, x: toDisplay(p.x), y: toDisplay(p.y) })), layer, closed),
    circle: (x, y, radius, layer = 'DRILL') => writeCircle(lines, toDisplay(x), toDisplay(y), toDisplay(radius), layer),
    text: (x, y, height, value, layer = 'LABEL', rotation = 0) => writeText(lines, toDisplay(x), toDisplay(y), toDisplay(height), value, layer, rotation),
    rect: (x, y, width, height, layer = 'CUTLINE') => writeRect(lines, toDisplay(x), toDisplay(y), toDisplay(width), toDisplay(height), layer),
  });
  pair(lines, 0, 'ENDSEC');
  pair(lines, 0, 'EOF');

  return lines.join('\n');
}

function writePolyline(lines, points, layer, closed = true) {
  pair(lines, 0, 'POLYLINE');
  pair(lines, 8, layer);
  pair(lines, 66, 1);
  pair(lines, 70, closed ? 1 : 0);
  pair(lines, 10, 0.0);
  pair(lines, 20, 0.0);
  pair(lines, 30, 0.0);

  for (const point of points) {
    pair(lines, 0, 'VERTEX');
    pair(lines, 8, layer);
    pair(lines, 10, point.x);
    pair(lines, 20, point.y);
    pair(lines, 30, 0.0);
  }

  pair(lines, 0, 'SEQEND');
  pair(lines, 8, layer);
}

function writeCircle(lines, x, y, radius, layer) {
  pair(lines, 0, 'CIRCLE');
  pair(lines, 8, layer);
  pair(lines, 10, x);
  pair(lines, 20, y);
  pair(lines, 30, 0.0);
  pair(lines, 40, radius);
}

function writeText(lines, x, y, height, value, layer, rotation = 0) {
  pair(lines, 0, 'TEXT');
  pair(lines, 8, layer);
  pair(lines, 10, x);
  pair(lines, 20, y);
  pair(lines, 30, 0.0);
  pair(lines, 40, height);
  pair(lines, 1, value);
  pair(lines, 50, rotation);
  pair(lines, 41, 0.8);
  pair(lines, 7, 'LABEL_STYLE');
}

function writeRect(lines, x, y, width, height, layer) {
  writePolyline(lines, [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ], layer, true);
}

function safeName(value) {
  return String(value || 'export').replace(/[^a-zA-Z0-9_\- ]/g, '_');
}

function traceOutlineWithNotches(width, height, notches) {
  const points = [];
  const bottomLeftNotch = notches.find((notch) => notch.x === 0 && notch.y === 0);
  const bottomRightNotch = notches.find((notch) => notch.x + notch.width === width && notch.y === 0);

  if (bottomLeftNotch && bottomRightNotch) {
    points.push(
      { x: 0, y: bottomLeftNotch.height },
      { x: 0, y: height },
      { x: width, y: height },
      { x: width, y: bottomRightNotch.height },
      { x: bottomRightNotch.x, y: bottomRightNotch.height },
      { x: bottomRightNotch.x, y: 0 },
      { x: bottomLeftNotch.width, y: 0 },
      { x: bottomLeftNotch.width, y: bottomLeftNotch.height },
    );
  } else if (bottomLeftNotch) {
    points.push({ x: 0, y: bottomLeftNotch.height });
    points.push({ x: 0, y: height });
    points.push({ x: width, y: height });
    points.push({ x: width, y: 0 });
    points.push({ x: bottomLeftNotch.width, y: 0 });
    points.push({ x: bottomLeftNotch.width, y: bottomLeftNotch.height });
  } else if (bottomRightNotch) {
    const startX = width - bottomRightNotch.width;
    points.push({ x: startX, y: 0 });
    points.push({ x: startX, y: bottomRightNotch.height });
    points.push({ x: width, y: bottomRightNotch.height });
    points.push({ x: width, y: height });
    points.push({ x: 0, y: height });
    points.push({ x: 0, y: 0 });
  } else {
    points.push({ x: 0, y: 0 });
    points.push({ x: width, y: 0 });
    points.push({ x: width, y: height });
    points.push({ x: 0, y: height });
  }

  return points;
}

export function getPanelOutline(panel) {
  const width = Number(panel.cutWidth || 0);
  const height = Number(panel.cutHeight || 0);
  const notches = panel.notches || [];
  if (notches.length > 0) {
    return traceOutlineWithNotches(width, height, notches);
  }
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
}

function transformPoint(point, placement) {
  if (!placement.rotated) {
    return {
      x: placement.x + point.x,
      y: placement.y + point.y,
    };
  }

  return {
    x: placement.x + (placement.width - point.y),
    y: placement.y + point.x,
  };
}

function transformRect(rect, placement) {
  const corners = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
  return corners.map((corner) => transformPoint(corner, placement));
}

function transformHole(hole, placement) {
  const point = transformPoint({ x: hole.x, y: hole.y }, placement);
  return {
    ...hole,
    x: point.x,
    y: point.y,
  };
}

function panelLabel(panel) {
  return `${panel.name}  ${formatLength(panel.cutWidth)} x ${formatLength(panel.cutHeight)} x ${formatLength(panel.cutThickness)} ${unitLabel()}`;
}

export function panelToDxf(panel) {
  return createDxfDocument((writer) => {
    writer.polyline(getPanelOutline(panel), 'CUTLINE', true);

    for (const hole of panel.holes || []) {
      writer.circle(hole.x, hole.y, Number(hole.diameter || 0) / 2, drillLayer(hole));
    }

    for (const groove of panel.grooves || []) {
      writer.rect(groove.x, groove.y, groove.width, groove.height, grooveLayer(groove));
    }

    for (const path of panel.detailPaths || []) writer.polyline(path, 'DOOR_DETAIL', panel.detailPathsClosed !== false);

    writer.text(5, Math.max(5, Number(panel.cutHeight || 0) - 5), 3, panelLabel(panel), 'LABEL', 0);
    for (const [index, b] of (panel.edgeBores || []).entries()) {
      writer.text(5, -8 - index * 5, 3, `EDGE SETUP ${b.edge}: x ${dimension(b.x)}, y ${dimension(b.y)}, offset ${dimension(b.offset)}, dia ${dimension(b.diameter)}, depth ${dimension(b.depth)}`, 'LABEL');
    }
  }, depthLayers([panel]));
}

export function sheetToDxf(sheet, options = {}) {
  const gap = Math.max(0, Number(options.gap ?? options.kerf) || 0);
  return createDxfDocument((writer) => {
    writer.rect(0, 0, sheet.sheetWidth, sheet.sheetHeight, 'SHEET');

    for (const rect of sheet.freeRects || []) {
      writer.rect(rect.x, rect.y, rect.width, rect.height, 'OFFCUT');
    }

    for (let index = 0; index < sheet.placements.length; index += 1) {
      const placement = sheet.placements[index];
      const panel = placement.panel;

      if (gap > 0) {
        const gapInset = gap / 2;
        const gapX = Math.max(0, placement.x - gapInset);
        const gapY = Math.max(0, placement.y - gapInset);
        const gapWidth = Math.min(sheet.sheetWidth, placement.x + placement.width + gapInset) - gapX;
        const gapHeight = Math.min(sheet.sheetHeight, placement.y + placement.height + gapInset) - gapY;
        writer.rect(gapX, gapY, gapWidth, gapHeight, 'GAP');
      }

      const outline = getPanelOutline(panel).map((point) => transformPoint(point, placement));
      writer.polyline(outline, 'CUTLINE', true);

      for (const hole of panel.holes || []) {
        const transformed = transformHole(hole, placement);
        writer.circle(transformed.x, transformed.y, Number(hole.diameter || 0) / 2, drillLayer(hole));
      }

      for (const groove of panel.grooves || []) {
        const transformedCorners = transformRect(groove, placement);
        writer.polyline(transformedCorners, grooveLayer(groove), true);
      }

      for (const path of panel.detailPaths || []) {
        writer.polyline(path.map(point => transformPoint(point, placement)), 'DOOR_DETAIL', panel.detailPathsClosed !== false);
      }

      const labelHeight = Math.max(8, Math.min(24, Math.min(placement.width, placement.height) * 0.08));
      const labelX = placement.x + Math.max(10, placement.width * 0.08);
      const labelY = placement.y + Math.max(10, placement.height * 0.08);
      writer.text(labelX, labelY, labelHeight, `${index + 1}. ${panel.name}`, 'LABEL', placement.height > placement.width ? 90 : 0);
    }

    writer.text(20, sheet.sheetHeight + 20, 8, `Sheet ${sheet.index + 1} - ${sheet.materialLabel || 'Sheet Stock'} - ${stockDimension(sheet)}`, 'LABEL', 0);
    writer.text(Math.max(20, sheet.sheetWidth - 160), sheet.sheetHeight + 20, 8, `${formatLength(sheet.sheetWidth)} x ${formatLength(sheet.sheetHeight)} ${unitLabel()}`, 'LABEL', 0);
  }, depthLayers(sheet.placements.map(p => p.panel)));
}

function drillLayer(hole) {
  if (hole.purpose === 'handle-pocket') return `HANDLE_POCKET_FRONT_D${hole.depth}MM`;
  return hole.depth > 0 && ['inside', 'outside', 'top', 'underside', 'back', 'front'].includes(hole.face)
    ? `DRILL_${hole.face.toUpperCase()}_D${Number(hole.depth.toFixed(3))}MM` : 'DRILL';
}

function depthLayers(panels) {
  return [...new Set(panels.flatMap(p => [...(p.holes || []).map(drillLayer), ...(p.grooves || []).map(grooveLayer)]))].filter(l => l !== 'DRILL' && l !== 'GROOVE');
}

function grooveLayer(g) {
  if(g.purpose==='handle-recess') return `HANDLE_POCKET_FRONT_D${g.depth}MM`;
  if(g.purpose==='drawer-bottom-groove') return `DRAWER_GROOVE_INSIDE_D${g.depth}MM`;
  return g.purpose === 'dado' ? `DADO_INSIDE_D${g.depth}MM` : 'GROOVE';
}

// Kept in panel-local coordinates; sheet rotation never changes secondary setups.
export function machiningSchedule(panels) {
  return {
    units: 'mm', coordinateSystem: 'Panel DXF outline: x/y from lower-left, before nesting rotation. Edge offset is from the lower thickness face.',
    instruction: 'Edge bores require a separate setup/jig. Depth layers in DXF are millimetres even in inch drawings. Verify mating joint IDs and drill a test joint.',
    panels: panels.map(p => ({ id: p.id, name: p.name, width: p.cutWidth, height: p.cutHeight, thickness: p.cutThickness,
      warnings: p.hardwareWarnings || [], handlePlacement: p.handlePlacement, joinery:p.joinery, machiningMargin:p.machiningMargin,
      faceBores: p.holes || [], edgeBores: p.edgeBores || [], grooves:p.grooves || [], decorativeRouting: p.detailMachining ? { ...p.detailMachining, paths:p.detailPaths, closed:p.detailPathsClosed !== false, face:'front' } : undefined })),
  };
}

function hardwareManifest(config, panels) {
  const lines = ['HARDWARE'];
  for (const preset of selectedHardware(config)) {
    lines.push(`  ${HARDWARE_CATEGORIES[preset.category] || preset.category}: ${preset.label} [${preset.status}]`);
    if (preset.note) lines.push(`    ${preset.note}`);
    if (preset.source) lines.push(`    Source: ${preset.source}`);
  }
  for (const row of hardwareBom(config, panels)) lines.push(`  ${row.quantity} ${row.unit}: ${row.item}${row.note ? ` — ${row.note}` : ''}`);
  for (const warning of new Set(panels.flatMap(p => p.hardwareWarnings || []))) lines.push(`  WARNING: ${warning}`);
  lines.push('  Face/depth DXF layers: DRILL_<FACE>_D<depth>MM. Edge bores are in machining-schedule.json, never DRILL circles.');
  for (const p of panels) for (const b of p.edgeBores || []) lines.push(`  ${p.name}: ${b.joint}, ${b.edge}, x=${dimension(b.x)}, y=${dimension(b.y)}, thickness offset=${dimension(b.offset)}, diameter=${dimension(b.diameter)}, depth=${dimension(b.depth)}, mate=${b.mate}`);
  return lines;
}

function generateCabinetManifest(config, panels) {
  const lines = [];
  const date = new Date().toISOString().split('T')[0];
  const frontMode = inferFrontMode(config);
  const doors = panels.filter(panel => panel.type === 'door');
  const drawers = panels.filter(panel => panel.type === 'drawer');
  const shelves = panels.filter(panel => panel.type === 'shelf');
  lines.push(`Cabinet Export - ${date}`);
  lines.push('='.repeat(50));
  lines.push('');
  lines.push('CONFIGURATION');
  lines.push(`  Category:         ${config.category}`);
  lines.push(`  Cabinet type:     ${cabinetTypeLabel(config)}`);
  if (config.variant === 'corner') lines.push(`  Leg depth:        ${dimension(config.cornerLegDepth ?? 350)}`);
  if (config.variant === 'blind') {
    lines.push(`  Blind section:    ${config.blindSide ?? 'right'}, ${dimension(config.blindWidth ?? 350)} nominal`);
    const blindPanel = panels.find(panel => panel.id === 'blind-front' || panel.id.endsWith('__blind-front'));
    if (blindPanel) lines.push(`  Blind panel cut width: ${dimension(blindPanel.cutWidth)}`);
  }
  if (['drawer-door', 'sink'].includes(config.variant)) lines.push(`  Upper front:      ${dimension(config.upperFrontHeight ?? 150)}`);
  if (!config.variant || config.variant === 'standard') lines.push(`  Front mode:       ${frontMode}`);
  lines.push(`  Width:            ${dimension(config.width)}`);
  lines.push(`  Height:           ${dimension(config.height)}`);
  lines.push(`  Depth:            ${dimension(config.depth)}`);
  lines.push(`  Construction:     ${config.construction}`);
  lines.push(`  Back mount:       ${config.variant === 'corner' ? 'structural butt-jointed backs' : config.backMount}`);
  lines.push(`  Has top:          ${panels.some(panel => panel.id === 'top' || panel.id.endsWith('__top'))}`);
  lines.push(`  Overlay type:     ${config.overlay?.type}`);
  lines.push(`  Overlay amount:   ${dimension(config.overlay?.amount)}`);
  lines.push(`  Reveal/gap:       ${dimension(config.reveal)}`);
  lines.push('');
  lines.push('TOE KICK');
  if (config.category !== 'wall' && config.toeKick?.height > 0) {
    lines.push(`  Height:           ${dimension(config.toeKick.height)}`);
    lines.push(`  Setback:          ${dimension(config.toeKick.setback)}`);
  } else {
    lines.push('  None');
  }
  lines.push('');
  lines.push('DOORS');
  lines.push(`  Count:            ${doors.length}`);
  lines.push(`  Hinge sides:      ${doors.map(door => door.hingeSide).join(', ') || '-'}`);
  lines.push('');
  lines.push('DRAWERS');
  lines.push(`  Count:            ${drawers.length}`);
  if (drawers.length > 0) {
    const byHeight = [...drawers].sort((a, b) => b.posY - a.posY);
    lines.push(`  Heights (top->):  ${byHeight.map(drawer => dimension(drawer.cutHeight)).join(', ')}`);
    lines.push(`  Side thickness:   ${dimension(config.drawers.sideThickness ?? '-')}`);
    lines.push(`  Bottom thickness: ${dimension(config.drawers.bottomThickness ?? '-')}`);
    lines.push(`  Side clearance:   ${dimension(config.drawers.sideClearance ?? '-')}`);
  }
  lines.push('');
  const routed=panels.filter(p=>p.detailMachining);
  if (routed.length) {
    lines.push('DECORATIVE ROUTING — FRONT FACE');
    for (const p of routed) {
      const cut=p.detailMachining;
      lines.push(`  ${p.name}: ${cut.tool === 'v-bit' ? `V-bit ${cut.angle} degrees` : `Straight bit ${dimension(cut.diameter)}`}, depth ${dimension(cut.depth)}`);
    }
    lines.push('');
  }
  lines.push('SHELVES');
  lines.push(`  Count:            ${shelves.length}`);
  if (shelves.length) {
    lines.push(`  Thickness:        ${dimension(shelves[0].cutThickness)}`);
  }
  lines.push('');
  lines.push('MATERIALS');
  lines.push(`  Case thickness:   ${dimension(config.materials.caseThickness)}`);
  lines.push(`  Back thickness:   ${dimension(config.variant === 'corner' ? config.materials.caseThickness : config.materials.backThickness)}`);
  lines.push(`  Door thickness:   ${dimension(config.materials.doorThickness)}`);
  if (config.construction === 'face-frame') {
    lines.push(`  Face frame width: ${dimension(config.materials.faceFrameWidth)}`);
    lines.push(`  Face frame stock: ${dimension(config.materials.faceFrameStock ?? '-')}`);
  }
  lines.push('');
  lines.push(`Units: ${unitLabel()} (DXF geometry uses the same units)`);
  lines.push('PANELS');
  lines.push(`  Total:            ${panels.length} parts`);
  lines.push('');
  lines.push('  Name'.padEnd(24) + `Dimensions (${unitLabel()})`.padEnd(24) + 'Edge banding');
  lines.push('  ' + '-'.repeat(70));
  for (const panel of panels) {
    const dims = `${formatLength(panel.cutWidth)} x ${formatLength(panel.cutHeight)} x ${formatLength(panel.cutThickness)} ${unitLabel()}`.padEnd(23);
    const edgeBanding = panel.edgeBanding || {};
    const edgeParts = [edgeBanding.top ? 'top' : '', edgeBanding.bottom ? 'bottom' : '', edgeBanding.left ? 'left' : '', edgeBanding.right ? 'right' : ''].filter(Boolean);
    lines.push(`    ${panel.name.padEnd(22)}${dims}${edgeParts.length > 0 ? edgeParts.join('/') : '-'}`);
    lines.push(`      Stock: ${panel.materialLabel || '-'} · ${stockDimension(panel)}`);
    for (const groove of panel.grooves || []) {
      if (groove.depth > 0) lines.push(`      ${groove.purpose === 'handle-recess' ? 'Handle pocket' : groove.purpose === 'dado' ? 'Dado' : 'Back rebate'}: ${dimension(groove.depth)} deep, ${groove.face ?? 'inside'} face; footprint on ${grooveLayer(groove)} layer`);
    }
    if (panel.joinery?.type === 'dado') lines.push(`      Dado mating panel: original width ${dimension(panel.joinery.originalWidth)} + 2 x ${dimension(panel.joinery.extensionPerSide)} engagement = ${dimension(panel.cutWidth)}. Fixed panel.`);
  }
  lines.push('');
  lines.push('--- End of manifest ---');
  lines.push('', ...hardwareManifest(config, panels));
  return lines.join('\n');
}

function generateProjectManifest(project, panels, nestingPlan) {
  const lines = [];
  const date = new Date().toISOString().split('T')[0];
  lines.push(`Project Export - ${date}`);
  lines.push('='.repeat(50));
  lines.push('');
  lines.push(`Project name: ${project?.name || 'Kitchen Project'}`);
  lines.push(`Cabinets:     ${project?.cabinets?.length || 0}`);
  lines.push(`Parts:        ${panels.length}`);
  lines.push(`Sheets:       ${nestingPlan?.totalSheets || 0}`);
  lines.push(`Utilization:  ${nestingPlan ? `${(nestingPlan.utilization * 100).toFixed(1)}%` : '0.0%'}`);
  lines.push('');
  lines.push(`Units: ${unitLabel()} (DXF geometry uses the same units)`);
  lines.push('CABINETS');
  for (const cabinet of project?.cabinets || []) {
    lines.push(`  ${cabinet.name}  x${cabinet.qty}`);
    lines.push(`    ${cabinetTypeLabel(cabinet.config)}`);
    lines.push(`    ${formatLength(cabinet.config.width)} x ${formatLength(cabinet.config.height)} x ${dimension(cabinet.config.depth)}`);
    const parts = panels.filter(p => p.sourceCabinetId === cabinet.id && p.sourceCopyIndex === 1);
    lines.push(`    Hardware per cabinet (multiply by ${cabinet.qty}):`, ...hardwareManifest(cabinet.config, parts));
  }
  lines.push('');
  if (nestingPlan?.options?.edgeMargin > 0) {
    lines.push(`Sheet edge margin: ${dimension(nestingPlan.options.edgeMargin)}`, '');
  }
  lines.push('MATERIAL GROUPS');
  for (const group of nestingPlan?.groups || []) {
    lines.push(`  ${group.title}: ${group.sheets.length} ${group.sheets.length === 1 ? 'sheet' : 'sheets'}, ${group.partCount} parts`);
    if (nestingPlan.options?.groupByMachining) {
      lines.push(`    ${['Profile cut', ...group.operations].join(' · ')}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadPanelDxf(panel) {
  const filename = `${safeName(panel.name)}.dxf`;
  triggerDownload(new Blob([panelToDxf(panel)], { type: 'application/dxf' }), filename);
}

export function downloadSheetDxf(sheet, options = {}) {
  const filename = `${safeName(sheet.title || `${sheet.materialLabel || 'Sheet Stock'}-${stockDimension(sheet)}`)}-sheet-${sheet.index + 1}.dxf`;
  triggerDownload(new Blob([sheetToDxf(sheet, options)], { type: 'application/dxf' }), filename);
}

export function downloadProjectFile(project) {
  const name = safeName(project?.name || 'kitchen-project');
  triggerDownload(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), `${name}.json`);
}

export async function downloadManufacturingZip({ panels, config, project, nestingPlan }) {
  const cabinetIds = new Set(panels.map(panel => panel.sourceCabinetId));
  const singleCabinetPanels = panels.length > 0 && cabinetIds.size === 1 && cabinetIds.has(undefined)
    && (!project || (project.cabinets.length === 1 && project.cabinets[0].id === config.id));
  const emptyCabinets = singleCabinetPanels ? [] : (project?.cabinets || []).filter(cabinet => !cabinetIds.has(cabinet.id));
  if (emptyCabinets.length) {
    throw new Error(`No parts were generated for ${emptyCabinets.map(cabinet => cabinet.name).join(', ')}. Check cabinet dimensions and settings.`);
  }
  if (!panels.length) throw new Error('No cabinet parts were generated.');
  const zip = new JSZip();

  for (const panel of panels) {
    zip.file(`parts/${safeName(panel.name)}-${safeName(panel.id)}.dxf`, panelToDxf(panel));
  }

  if (nestingPlan?.groups?.length) {
    for (const group of nestingPlan.groups) {
      for (const sheet of group.sheets) {
        const filename = `nested-sheets/${safeName(group.title)}-sheet-${sheet.index + 1}.dxf`;
        zip.file(filename, sheetToDxf(sheet, nestingPlan.options));
      }
    }
  }

  const activeParts = panels.filter(p => p.sourceCabinetId === config.id && p.sourceCopyIndex === 1);
  zip.file('manifest.txt', generateCabinetManifest(config, singleCabinetPanels ? panels : activeParts));
  zip.file('project-manifest.txt', generateProjectManifest(project, panels, nestingPlan));
  zip.file('project.json', JSON.stringify(project, null, 2));
  zip.file('cabinet.json', JSON.stringify(config, null, 2));
  zip.file('machining-schedule.json', JSON.stringify(machiningSchedule(panels), null, 2));

  const filename = `${safeName(project?.name || 'kitchen-project')}-manufacturing.zip`;
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, filename);
}
