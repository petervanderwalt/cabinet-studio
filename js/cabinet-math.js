import { setDetailMachining } from './detail-machining.js?v=20261103c';
import { runnerSettings } from './runner-layout.js?v=20261105g';
import { frontLayout, drawerBoxBounds, rearInset } from './front-layout.js?v=20261105j';
import { doorDetailPath, doorSlatPaths } from './door-detail.js?v=20261020o';
import { splitStockAppearance } from './material-presets.js?v=20261106aq';
import { hardwareWarnings, selectedHardware } from './hardware-library.js?v=20261209a';
import { HARDWARE_MODELS, handleModelPlacement } from './hardware-models.js?v=20261106aq';
import { addRunnerPreviews } from './runner-preview.js?v=20261106aq';
import { addHingeHardware } from './hinge-layout.js?v=20261106aq';
import { addUndermountRunnerPreparation } from './blum-runner-layout.js?v=20261106aq';
import { addDowelJoinery, addOutsideScrewJoinery } from './joinery.js?v=20261105j';
import { addCamJoinery } from './cam-joinery.js?v=20261022e';
import { addDados } from './dado-joinery.js?v=20261022e';
import { addCabineoJoinery } from './cabineo-joinery.js?v=20261022e';
// cabinet-math.js — Pure function: Cabinet config → Panel[]
// No UI, no three.js — unit-testable in isolation.

export const DEFAULT_VALUES = {
  reveal: 3,
  overlayAmount: 18,
  hingeBoreDiameter: 35,
  hingeBoreInset: 22,
  shelfPinSpacing: 32,
  shelfPinSetback: 80,
  topClearance: 3,
  stretcherDepth: 100,
  backGrooveDepth: 8,
  hingePlateFrontHoleOffset: 20,
  hingePlateRearHoleOffset: 32,
  hingePlateHoleSpacing: 32,
  handleHoleSpacing: 96,
  handleEdgeOffset: 40,
  doorHandleHeight: 100,
  drawerHandleTopOffset: 50,
  faceFrameOverhang: 0,
};

export function inferFrontMode(cabinet) {
  if (['drawer-door', 'sink', 'blind', 'corner'].includes(cabinet?.variant)) return 'doors';
  const explicitMode = cabinet?.front?.mode;
  if (explicitMode === 'doors' || explicitMode === 'drawers') return explicitMode;
  if ((cabinet?.drawers?.count ?? 0) > 0) return 'drawers';
  return 'doors';
}

export const CABINET_TYPES = [
  ['wall:doors', 'Wall Cabinet'],
  ['wall:drawers', 'Wall Cabinet, Drawers'],
  ['wall:blind', 'Wall Cabinet, Blind Corner'],
  ['wall:corner', 'Wall Cabinet, 90° Corner'],
  ['base:doors', 'Base Cabinet, Doors'],
  ['base:drawers', 'Base Cabinet, Drawers'],
  ['base:drawer-door', 'Base Cabinet, Drawer & Doors'],
  ['base:sink', 'Base Cabinet, Sink'],
  ['base:blind', 'Base Cabinet, Blind Corner'],
  ['base:corner', 'Base Cabinet, 90° Corner'],
];

export function cabinetTypeKey(config) {
  return `${config.category}:${config.variant && config.variant !== 'standard' ? config.variant : inferFrontMode(config)}`;
}

export function cabinetTypeLabel(config) {
  return CABINET_TYPES.find(([key]) => key === cabinetTypeKey(config))?.[1] ?? 'Cabinet';
}

function isWallCabinet(cabinet) {
  return cabinet.category === 'wall';
}

function hasToeKick(cabinet) {
  return !isWallCabinet(cabinet) && cabinet.toeKick;
}

export function defaultCabinet() {
  return {
    id: 'cabinet-1',
    category: 'base',
    variant: 'standard',
    upperFrontHeight: 150,
    blindSide: 'right',
    blindWidth: 350,
    cornerLegDepth: 350,
    front: { mode: 'doors' },
    construction: 'frameless',
    width: 800,
    height: 720,
    depth: 560,
    hasTop: false,
    backMount: 'applied-rear',
    rearStripHeight: 80,
    toeKick: { height: 100, setback: 75 },
    doors: { count: 2, hingeSide: 'both', detailStyle: 'none', detailInset: 50, detailSize: 40, detailSpacing: 50 },
    drawers: { count: 0, heights: [], sideClearance: 10, sideThickness: 12, bottomThickness: 6, detailStyle: 'none', detailInset: 50, detailSize: 40, detailSpacing: 50 },
    materials: {
      caseMaterial: 'Carcass Melamine White',
      caseThickness: 18,
      shelfMaterial: 'Carcass Melamine White',
      backThickness: 6,
      backMaterial: 'Hardboard White',
      frontMaterial: 'Door/Front Melamine White',
      doorMaterial: 'Door/Front Melamine White',
      drawerFrontMaterial: 'Door/Front Melamine White',
      drawerBoxMaterial: 'Carcass Melamine White',
      doorThickness: 18,
      faceFrameStock: 18,
      faceFrameWidth: 38,
      topRailWidth: 38,
      bottomRailWidth: 38,
    },
    shelves: { count: 2, thickness: null },
    overlay: { type: 'full-overlay', amount: 18 },
    reveal: 3,
    hardware: {
      hingeBoreDepth: 13,
      shelfPinDepth: 10,
      hingePlateDepth: 12,
      hingeBoreDiameter: 35,
      hingeBoreInset: 22,
      shelfPinSpacing: 32,
      shelfPinSetback: 80,
      hingePlateFrontHoleOffset: 20,
      hingePlateRearHoleOffset: 32,
      hingePlateHoleSpacing: 32,
      handleHoleSpacing: 96,
      handleEdgeOffset: 40,
      doorHandleHeight: 100,
      drawerHandleTopOffset: 50,
    },
    nesting: {
      sheetWidth: 1220,
      sheetHeight: 2440,
      edgeMargin: 10,
      groupByMachining: false,
      gap: 20,
      allowRotation: true,
    },
  };
}

/**
 * @param {import('./cabinet-math.js?v=20261209a').Cabinet} cabinet
 * @returns {import('./cabinet-math.js?v=20261209a').Panel[]}
 */
export function computePanels(cabinet) {
  if (cabinet.variant === 'sink') cabinet = { ...cabinet, hasTop: false };
  if (cabinet.variant === 'drawer-door') cabinet = { ...cabinet, construction: 'frameless', front: { mode: 'doors' } };
  const blind = cabinet.variant === 'blind';
  const blindHinge = cabinet.blindSide === 'left' ? 'right' : 'left';
  const blindWidth = cabinet.blindWidth ?? 350;
  if (blind) cabinet = { ...cabinet, hasTop: cabinet.category === 'wall' || cabinet.hasTop, front: { mode: 'doors' }, doors: { ...cabinet.doors, count: 1, hingeSide: blindHinge } };
  const panels = [];

  const T = cabinet.materials.caseThickness;
  const Td = cabinet.materials.doorThickness;
  const Tb = cabinet.materials.backThickness;
  const g = cabinet.reveal ?? DEFAULT_VALUES.reveal;
  const front = frontLayout(cabinet);
  const boxWarnings = [];
  const isFrameless = cabinet.construction === 'frameless';
  const isInset = cabinet.overlay.type === 'inset';

  const tkHeight = hasToeKick(cabinet) ? cabinet.toeKick.height : 0;
  const tkSetback = hasToeKick(cabinet) ? cabinet.toeKick.setback : 0;
  const bottomY = tkHeight;

  const hw = cabinet.hardware;
  const hardwarePresets = selectedHardware(cabinet);
  const incompatibleBlumCup = hardwarePresets.some(p =>
    (p.id === 'cup-blum-inset' && !isInset)
    || (p.pairedPreset === 'plate-blum-173h7100' && cabinet.overlay.type !== (p.blumInset?'inset':'full-overlay')));
  const skipGenericBlumPlate = (!isInset && hw.hingePlatePattern === 'blum-inset')
    || (hw.library?.hingeCup === 'hinge-blum-71b3750' && hw.library?.hingePlate === 'plate-blum-173h7100');
  const hingeBoreDia = hw.hingeBoreDiameter ?? DEFAULT_VALUES.hingeBoreDiameter;
  const hingeBoreInset = hw.hingeBoreInset ?? DEFAULT_VALUES.hingeBoreInset;
  const pinSpacing = hw.shelfPinSpacing ?? DEFAULT_VALUES.shelfPinSpacing;
  const pinSetback = hw.shelfPinSetback ?? DEFAULT_VALUES.shelfPinSetback;
  const hingePlateFrontHoleOffset = (hw.hingePlateFrontHoleOffset ?? DEFAULT_VALUES.hingePlateFrontHoleOffset)
    + (hw.hingePlatePattern === 'blum-inset' ? cabinet.materials.doorThickness + 1.5 : hw.hingePlatePattern === 'hettich-sensys-inset' ? cabinet.materials.doorThickness : 0);
  const hingePlateRearHoleOffset = hw.hingePlateRearHoleOffset ?? DEFAULT_VALUES.hingePlateRearHoleOffset;
  const hingePlateHoleSpacing = hw.hingePlateHoleSpacing ?? DEFAULT_VALUES.hingePlateHoleSpacing;
  const handleHoleSpacing = hw.handleHoleSpacing ?? DEFAULT_VALUES.handleHoleSpacing;
  const handleEdgeOffset = hw.handleEdgeOffset ?? DEFAULT_VALUES.handleEdgeOffset;
  const doorHandleHeight = hw.doorHandleHeight ?? DEFAULT_VALUES.doorHandleHeight;
  const drawerHandleTopOffset = hw.drawerHandleTopOffset ?? DEFAULT_VALUES.drawerHandleTopOffset;
  const topClearance = DEFAULT_VALUES.topClearance;
  const stretcherDepth = DEFAULT_VALUES.stretcherDepth;
  // Rebate engagement is measured into the carcass stock; its plan width
  // follows the back thickness, not the machining depth.
  const grooveDepth = Math.min(DEFAULT_VALUES.backGrooveDepth, T / 2);

  const W = cabinet.width;
  const H = cabinet.height;
  const D = cabinet.depth;
  const frontMode = inferFrontMode(cabinet);
  const mixed = cabinet.variant === 'drawer-door';
  const sink = cabinet.variant === 'sink';
  const splitFront = mixed || sink;
  const upperHeight = cabinet.upperFrontHeight ?? 150;
  const upperBottom = front.top - upperHeight;
  const doorHeight = splitFront ? upperBottom - g - front.bottom : front.height;
  if (typeDimensionWarning(cabinet, front)) return [];
  const drawerCount = mixed ? 1 : !splitFront && frontMode === 'drawers' ? (cabinet.drawers?.count ?? 0) : 0;
  const drawerHeights = mixed || sink ? [upperHeight] : cabinet.drawers.heights;
  const drawerBottom = splitFront ? upperBottom : front.bottom;
  const doorCount = splitFront || frontMode === 'doors' ? (cabinet.doors?.count ?? 0) : 0;
  const shelfCount = !sink && (mixed || frontMode === 'doors') ? (cabinet.shelves?.count ?? 0) : 0;

  const sideDepth = isInset ? D : Math.max(0, D - Td);
  const ffDepthOff = isFrameless ? 0 : T; // face frame occupies front T mm
  const isGroovedBack = cabinet.backMount === 'grooved-in';
  const backFrontZ = sideDepth - rearInset(cabinet);
  const interiorDepth = Math.max(0, backFrontZ - front.boxFront);
  const shelfFrontZ = front.boxFront + (blind ? Td : 0);
  const runner = runnerSettings(cabinet);
  const sideMountRunner = hw.runnerMode === 'side-mount';
  const runnerFits = !sideMountRunner || (isFrameless && hw.runnerLength > 0 && hw.runnerLength + Math.max(3.2, runner.setback - front.boxFront) <= interiorDepth &&
    (hw.runnerPattern === 'custom' ? cabinet.drawers.sideClearance >= 0 : cabinet.drawers.sideClearance >= 12.7 && cabinet.drawers.sideClearance <= 13.5));
  const drawerDepth = Math.max(0, sideMountRunner ? (runnerFits ? hw.runnerLength : 0) : interiorDepth - 20);
  const drawerBoardThickness = cabinet.drawers.sideThickness ?? 12;
  const drawerDepthFits = drawerDepth > drawerBoardThickness * (mixed ? 2 : 1);
  const backBottomY = bottomY + T - grooveDepth;
  const backTopY = H - T + grooveDepth;
  const gHalf = g / 2;

  // ---- Helper to create panel objects ----
  function makePanel(opts) {
    const {
      id, name, type, color,
      materialLabel,
      cutWidth, cutHeight, cutThickness,
      posX, posY, posZ,
      sizeX, sizeY, sizeZ,
      holes = [], notches = [], grooves = [],
      edgeBanding = { top: false, bottom: false, left: false, right: false },
    } = opts;
    const selectedStock = Object.values(cabinet.materials.stockSelections || {}).find(s =>
      (s.colour && s.colour !== 'Unspecified' ? `${s.material} ${s.colour}` : s.material) === materialLabel && Math.abs(s.thickness - cutThickness) < 1e-8);
    const stock = selectedStock ? {material:selectedStock.material, colour:selectedStock.colour || 'Unspecified'} : splitStockAppearance(materialLabel);
    return {
      id, name, type, color, materialLabel,
      material: stock.material,
      materialColour: stock.colour,
      stockUnits: selectedStock?.units || 'metric',
      stockKey: JSON.stringify([stock.material.toLowerCase(), stock.colour.toLowerCase(), cutThickness]),
      cutWidth, cutHeight, cutThickness,
      posX, posY, posZ,
      sizeX, sizeY, sizeZ,
      holes, notches, grooves, edgeBanding,
    };
  }

  if (cabinet.variant === 'corner') {
    return computeCornerPanels(cabinet, makePanel);
  }

  const handle = hardwarePresets.find(p => p.category === 'handles');
  const fittedHandle = handle?.keepWithinFront || hw.handleType === 'knob' ? HARDWARE_MODELS[handle?.model] : null;

  function addHandleHoles(panel, centerX, centerY, vertical) {
    if (hw.handleType === 'none') return;
    const knob = hw.handleType === 'knob';
    if (knob) vertical = false;
    if (!knob && !(handleHoleSpacing > 0)) return;
    const diameter = hw.handleHoleDiameter ?? 5;
    const half = knob ? 0 : handleHoleSpacing / 2;
    const margin = diameter / 2 + 2;
    const [[lowAlong, highAlong], [lowAcross, highAcross]] = fittedHandle?.bounds ?? [[0, 0], [0, 0]];
    const minX = vertical ? Math.max(margin, highAcross) : Math.max(margin + half, -lowAlong);
    const minY = vertical ? Math.max(margin + half, -lowAlong) : Math.max(margin, -lowAcross);
    const maxX = panel.cutWidth - (vertical ? Math.max(margin, -lowAcross) : Math.max(margin + half, highAlong));
    const maxY = panel.cutHeight - (vertical ? Math.max(margin + half, highAlong) : Math.max(margin, highAcross));
    if (![diameter, half, centerX, centerY].every(Number.isFinite) || diameter <= 0 ||
      maxX < minX || maxY < minY) {
      const fitWarning = fittedHandle && knob ? 'selected knob cannot fit; choose a smaller knob'
        : fittedHandle ? 'selected handle cannot fit; choose a smaller handle or a knob'
        : 'handle pattern cannot fit; choose smaller centres or a knob';
      (panel.hardwareWarnings ||= []).push(`${panel.name}: ${fitWarning}. Handle bores omitted.`);
      return;
    }
    const x = Math.max(minX, Math.min(maxX, centerX));
    const y = Math.max(minY, Math.min(maxY, centerY));
    const recessed = handle?.recessed;
    const roundRecessDepth = handle?.roundRecessDepth;
    const roundPocketDiameter = handle?.roundPocketDiameter;
    if (roundPocketDiameter && Math.abs(panel.cutThickness-19)>0.001) {
      (panel.hardwareWarnings ||= []).push(`${panel.name}: The Touch-in pull requires a 19 mm front. Pocket and bores omitted.`);
      return;
    }
    if ((recessed || roundRecessDepth) && panel.cutThickness < 16) {
      (panel.hardwareWarnings ||= []).push(`${panel.name}: The recessed pull requires a front at least 16 mm thick. Pocket and bores omitted.`);
      return;
    }
    const pocketDepth = roundRecessDepth ?? 11.2;
    if (recessed || roundRecessDepth) {
      const halfWidth = vertical ? highAcross : highAlong;
      const halfHeight = vertical ? highAlong : highAcross;
      const overlapsHandle = (left,bottom,right,top,margin) =>
        right+margin > x-halfWidth && left-margin < x+halfWidth &&
        top+margin > y-halfHeight && bottom-margin < y+halfHeight;
      const hitsHinge = recessed && panel.holes.some(h => h.purpose === 'hinge-cup'
        && (h.depth ?? 13)+pocketDepth >= panel.cutThickness
        && overlapsHandle(h.x,h.y,h.x,h.y,h.diameter/2));
      const cut = panel.detailMachining;
      const radius = cut?.tool === 'v-bit' ? cut.depth*Math.tan(cut.angle*Math.PI/360) : cut?.diameter/2;
      const hitsRouting = cut && panel.detailPaths.some(path => path.some((a,i) => {
        const b = path[i+1] ?? (panel.detailPathsClosed === false ? a : path[0]);
        return overlapsHandle(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.max(a.x,b.x),Math.max(a.y,b.y),radius);
      }));
      if (hitsHinge || hitsRouting) {
        (panel.hardwareWarnings ||= []).push(`${panel.name}: Recessed pull machining omitted because it overlaps ${hitsHinge ? 'a hinge cup' : 'decorative routing'}. Move the handle or adjust the machining.`);
        return;
      }
    }
    panel.handlePlacement = { requestedX: centerX, requestedY: centerY, x, y };
    if (x !== centerX || y !== centerY) {
      (panel.hardwareWarnings ||= []).push(`${panel.name}: handle centre adjusted to x=${x}mm, y=${y}mm from the panel lower-left to fit ${knob ? 'the knob' : `${handleHoleSpacing}mm centres`}. Requested offsets are retained.`);
    }
    if (recessed) {
      const length = handleHoleSpacing+11.2;
      const width = vertical ? 30.5 : length, height = vertical ? length : 30.5;
      panel.grooves.push({x:x-width/2,y:y-height/2,width,height,depth:pocketDepth,face:'front',purpose:'handle-recess'});
      for (const dx of [-width/2,width/2]) for (const dy of [-height/2,height/2]) {
        panel.holes.push({x:x+dx,y:y+dy,diameter:3,depth:pocketDepth,face:'front',purpose:'handle-corner-relief'});
      }
    }
    if (roundPocketDiameter) panel.holes.push({x,y,diameter:roundPocketDiameter,depth:pocketDepth,face:'front',purpose:'handle-pocket'});
    const bore = { diameter, purpose:'handle', depth:roundPocketDiameter ? panel.cutThickness-pocketDepth :
      recessed ? Number((panel.cutThickness-11).toFixed(3)) : roundRecessDepth ?? panel.cutThickness,
      face:recessed || roundPocketDiameter ? 'back' : 'front' };
    if (knob) panel.holes.push({ ...bore, x, y });
    else for (const sign of fittedHandle?.mountingCentres.length === 3 ? [-1, 0, 1] : [-1, 1]) {
      panel.holes.push({ ...bore, x: x + (vertical ? 0 : sign * half), y: y + (vertical ? sign * half : 0) });
    }
  }

  const caseColor = 0xB7C8E6;
  const doorColor = 0xF7FAFF;
  const faceFrameColor = 0xD7E2F5;
  const backColor = 0x90A8CC;
  const stretcherColor = 0xA5B9DA;
  const caseMaterialLabel = cabinet.materials.caseMaterial || 'Carcass';
  const shelfMaterialLabel = cabinet.materials.shelfMaterial || caseMaterialLabel;
  const backMaterialLabel = cabinet.materials.backMaterial || 'Back Panel';
  const doorMaterialLabel = cabinet.materials.doorMaterial || 'Door Material';
  const drawerFrontMaterialLabel = cabinet.materials.drawerFrontMaterial || doorMaterialLabel;
  const drawerBoxMaterialLabel = cabinet.materials.drawerSideMaterial || cabinet.materials.drawerBoxMaterial || 'Drawer Box Material';
  const drawerBottomMaterialLabel = cabinet.materials.drawerBottomMaterial || cabinet.materials.drawerBoxMaterial || 'Drawer Bottom Material';

  // ============================================================
  // SIDE PANELS
  // ============================================================
  // Both side panels computed with same feature layout (x=0 = front edge),
  // then the right side panel is mirrored (x → cutWidth - x) so its
  // inside-face layout matches the real part.
  const capTop = !isWallCabinet(cabinet) && cabinet.hasTop;
  const sideHeight = H - (capTop ? T : 0);
  const sideCutDepth = sideDepth - ffDepthOff;
  for (const side of ['left', 'right']) {
    const isLeft = side === 'left';
    const notchArr = [];
    if (tkHeight > 0) {
      notchArr.push({
        x: 0,
        y: 0,
        width: Math.max(0, tkSetback - ffDepthOff),
        height: tkHeight,
      });
    }
    const panel = makePanel({
      id: `side-${side}`,
      name: side === 'left' ? 'Left Side' : 'Right Side',
      type: 'case',
      color: caseColor,
      materialLabel: caseMaterialLabel,
      cutWidth: sideCutDepth,
      cutHeight: sideHeight,
      cutThickness: T,
      posX: isLeft ? T / 2 : W - T / 2,
      posY: sideHeight / 2,
      posZ: ffDepthOff + sideCutDepth / 2,
      sizeX: T,
      sizeY: sideHeight,
      sizeZ: sideCutDepth,
      notches: notchArr,
      grooves: cabinet.backMount === 'grooved-in' ? [{
        x: Math.max(0, sideCutDepth - Tb),
        y: backBottomY,
        width: Tb,
        height: Math.max(0, Math.min(backTopY, sideHeight) - backBottomY),
        depth: grooveDepth,
        purpose: 'back-panel-groove',
      }] : [],
      edgeBanding: { top: false, bottom: false, left: false, right: true },
    });

    // Drawer cabinets use runner reference holes instead of shelf pin rows.
    if (drawerCount > 0 && drawerDepthFits && drawerHeights.length === drawerCount && sideCutDepth > 80) {
      const slideHoleInset = Math.min(64, Math.max(20, drawerDepth * 0.18));
      const slideHoleXs = [slideHoleInset, drawerDepth / 2, drawerDepth - slideHoleInset];
      let drawerYOffset = drawerBottom;
      for (let i = 0; i < drawerCount; i++) {
        const dh = drawerHeights[i];
        const bounds = drawerBoxBounds(cabinet, drawerYOffset, dh);
        const slideCenterY = sideMountRunner ? bounds.bottom + runner.height : bounds.center;
        const xs = sideMountRunner ? (runnerFits && runner.valid && bounds.height >= runner.height + runner.diameter / 2 + 2 ? runner.pattern.cabinet.map(x => x + runner.setback) : []) : (bounds.height >= 30 ? slideHoleXs : []);
        for (const x of xs) {
          panel.holes.push({ x, y: slideCenterY, diameter: sideMountRunner ? runner.diameter : 3,
            purpose: sideMountRunner ? 'drawer-runner-mount' : 'drawer-runner-reference',
            ...(sideMountRunner ? { depth: runner.depth, face: 'inside' } : {}) });
        }
        drawerYOffset += dh + g;
      }
    }
    const frontPinX = blind ? Math.max(pinSetback, shelfFrontZ - ffDepthOff + 10) : pinSetback;
    if (shelfCount > 0 && pinSpacing > 0 && H / pinSpacing < 10000 && pinSetback > 0 && sideCutDepth > frontPinX + pinSetback &&
      (hw.shelfPinDepth == null || (hw.shelfPinDepth > 0 && hw.shelfPinDepth <= T - 2))) {
      const backPinX = sideCutDepth - pinSetback;
      const shelfPinBaseY = tkHeight > 0 ? tkHeight : T;
      const firstPinY = shelfPinBaseY + pinSpacing * 2;
      const lastPinY = (mixed ? upperBottom : H - T) - pinSpacing;
      for (let y = firstPinY; y <= lastPinY + 0.001; y += pinSpacing) {
        panel.holes.push({ x: frontPinX, y, diameter: hw.shelfPinDiameter ?? 5, purpose: 'shelf-pin', ...(hw.shelfPinDepth != null ? { depth: hw.shelfPinDepth, face: 'inside' } : {}) });
        panel.holes.push({ x: backPinX, y, diameter: hw.shelfPinDiameter ?? 5, purpose: 'shelf-pin', ...(hw.shelfPinDepth != null ? { depth: hw.shelfPinDepth, face: 'inside' } : {}) });
      }
    }

    // Hinge mounting plate holes (on the 32mm line near the front edge)
    if (doorCount > 0 && !incompatibleBlumCup && !skipGenericBlumPlate
      && hw.library?.hingePlate !== 'plate-hettich-9071575-d2' && !((['plate-37-32','plate-blum-173h7100','plate-hettich-9071570','plate-hettich-9071575','plate-hettich-9071576','plate-hettich-9071576-a2'].includes(hw.library?.hingePlate) || ['blum-inset','hettich-sensys-inset'].includes(hw.hingePlatePattern)) && !isFrameless)) {
      const hingeSide = cabinet.doors.hingeSide ?? 'both';
      const needsHingePlates = doorCount === 2 || (hingeSide === 'right' ? 'right' : 'left') === side;
      if (needsHingePlates) {
        const doorBottomY = front.bottom;
        const doorH = doorHeight;
        const hingeCount = doorH > 1300 ? 3 : 2;
        const hingeVertPositions = hingeCount === 2 ? [100, doorH - 100] : [100, doorH / 2, doorH - 100];
        const hingePlateDepths = hw.hingePlateSecondRow === false
          ? [hingePlateFrontHoleOffset]
          : [hingePlateFrontHoleOffset, hingePlateRearHoleOffset];
        const hingePlateVerticalOffset = hingePlateHoleSpacing / 2;
        for (const hy of hingeVertPositions) {
          for (const x of hingePlateDepths) {
            const bore = { diameter: hw.hingePlateDiameter ?? 5, purpose: 'hinge-mounting-plate', ...(hw.hingePlateDepth != null ? { depth: hw.hingePlateDepth, face: 'inside' } : {}) };
            panel.holes.push({ ...bore, x, y: doorBottomY + hy - hingePlateVerticalOffset });
            panel.holes.push({ ...bore, x, y: doorBottomY + hy + hingePlateVerticalOffset });
          }
        }
      }
    }

    // Mirror right side panel: flip all x-coordinates so the inside face
    // has front edge at x=cutWidth, back edge at x=0.
    if (!isLeft) {
      for (const h of panel.holes) { h.x = sideCutDepth - h.x; }
      for (const groove of panel.grooves) { groove.x = sideCutDepth - groove.x - groove.width; }
      for (const n of panel.notches) { n.x = sideCutDepth - n.x - n.width; }
    }

    panels.push(panel);
  }

  // ============================================================
  // BOTTOM PANEL
  // ============================================================
  const bottomW = W - 2 * T;
  const bottomD = sideDepth - ffDepthOff;
  if (bottomW > 0 && bottomD > 0) {
    panels.push(makePanel({
      id: 'bottom',
      name: 'Bottom',
      type: 'case',
      color: caseColor,
      materialLabel: caseMaterialLabel,
      cutWidth: bottomW,
      cutHeight: bottomD,
      cutThickness: T,
      posX: W / 2,
      posY: bottomY + T / 2,
      posZ: ffDepthOff + bottomD / 2,
      sizeX: bottomW,
      sizeY: T,
      sizeZ: bottomD,
      grooves: cabinet.backMount === 'grooved-in' ? [{
        x: 0,
        y: Math.max(0, bottomD - Tb),
        width: bottomW,
        height: Tb,
        depth: grooveDepth,
        purpose: 'back-panel-groove',
      }] : [],
      edgeBanding: { top: false, bottom: false, left: false, right: true },
    }));
  }

  // ============================================================
  // TOP PANEL or STRETCHERS
  // ============================================================
  const topOrStretcherW = W - 2 * T;
  const topOrStretcherD = cabinet.hasTop ? sideDepth : sink ? Math.min(50, (sideDepth - ffDepthOff) / 3) : stretcherDepth;

  if (cabinet.hasTop) {
    const topWidth = capTop ? W : topOrStretcherW;
    const topDepth = sideDepth - ffDepthOff;
    if (topWidth > 0 && topDepth > 0) {
      panels.push(makePanel({
        id: 'top',
        name: 'Top',
        type: 'case',
        color: caseColor,
        materialLabel: caseMaterialLabel,
        cutWidth: topWidth,
        cutHeight: topDepth,
        cutThickness: T,
        posX: W / 2,
        posY: H - T / 2,
        posZ: ffDepthOff + topDepth / 2,
        sizeX: topWidth,
        sizeY: T,
        sizeZ: topDepth,
        grooves: cabinet.backMount === 'grooved-in' ? [{
          x: capTop ? T - grooveDepth : 0,
          y: Math.max(0, topDepth - Tb),
          width: capTop ? W - 2 * T + 2 * grooveDepth : topOrStretcherW,
          height: Tb,
          depth: grooveDepth,
          purpose: 'back-panel-groove',
        }] : [],
        edgeBanding: { top: false, bottom: false, left: false, right: true },
      }));
    }
  } else {
    // Front and back stretchers
    if (topOrStretcherW > 0) {
      panels.push(makePanel({
        id: 'stretcher-front',
        name: 'Stretcher Front',
        type: 'case',
        color: stretcherColor,
        materialLabel: caseMaterialLabel,
        cutWidth: topOrStretcherW,
        cutHeight: topOrStretcherD,
        cutThickness: T,
        posX: W / 2,
        posY: H - T / 2,
        posZ: ffDepthOff + topOrStretcherD / 2,
        sizeX: topOrStretcherW,
        sizeY: T,
        sizeZ: topOrStretcherD,
        edgeBanding: { top: false, bottom: false, left: false, right: true },
      }));
      panels.push(makePanel({
        id: 'stretcher-back',
        name: 'Stretcher Back',
        type: 'case',
        color: stretcherColor,
        materialLabel: caseMaterialLabel,
        cutWidth: topOrStretcherW,
        cutHeight: topOrStretcherD,
        cutThickness: T,
        posX: W / 2,
        posY: H - T / 2,
        posZ: sideDepth - topOrStretcherD / 2,
        sizeX: topOrStretcherW,
        sizeY: T,
        sizeZ: topOrStretcherD,
        grooves: cabinet.backMount === 'grooved-in' ? [{
          x: 0,
          y: Math.max(0, topOrStretcherD - Tb),
          width: topOrStretcherW,
          height: Tb,
          depth: grooveDepth,
          purpose: 'back-panel-groove',
        }] : [],
        edgeBanding: { top: false, bottom: false, left: false, right: true },
      }));
    }
  }

  // ============================================================
  // BACK PANEL
  // ============================================================
  if (cabinet.backMount === 'grooved-in') {
    const backW = W - 2 * T + 2 * grooveDepth;
    const backH = backTopY - backBottomY;
    if (backW > 0 && backH > 0) {
      panels.push(makePanel({
        id: 'back',
        name: 'Back Panel',
        type: 'back',
        color: backColor,
        materialLabel: backMaterialLabel,
        cutWidth: backW,
        cutHeight: backH,
        cutThickness: Tb,
        posX: W / 2,
        posY: (backBottomY + backTopY) / 2,
        posZ: backFrontZ + Tb / 2,
        sizeX: backW,
        sizeY: backH,
        sizeZ: Tb,
        edgeBanding: { top: false, bottom: false, left: false, right: false },
      }));
    }
  } else if (['rear-strip', 'rear-strips'].includes(cabinet.backMount)) {
    const height = cabinet.rearStripHeight ?? 80;
    const count = cabinet.backMount === 'rear-strips' ? 2 : 1;
    const width = W - 2 * T;
    if (!Number.isFinite(height) || height <= 0 || height * count > H - bottomY - 2 * T || width <= 0 || sideDepth - ffDepthOff < T) {
      boxWarnings.push('Rear mounting strips omitted: strip dimensions do not fit the carcass opening.');
    } else {
      for (const position of count === 2 ? ['top', 'bottom'] : ['top']) {
        panels.push(makePanel({
          id: `rear-strip-${position}`,
          name: position === 'top' ? 'Upper Rear Mounting Strip' : 'Lower Rear Mounting Strip',
          type: 'back', color: caseColor, materialLabel: caseMaterialLabel,
          cutWidth: width, cutHeight: height, cutThickness: T,
          posX: W / 2,
          posY: position === 'top' ? H - T - height / 2 : bottomY + T + height / 2,
          posZ: sideDepth - T / 2,
          sizeX: width, sizeY: height, sizeZ: T,
        }));
      }
    }
  } else {
    // Applied-rear
    const backH = tkHeight > 0 ? H - tkHeight : H;
    if (W > 0 && backH > 0) {
      panels.push(makePanel({
        id: 'back',
        name: 'Back Panel',
        type: 'back',
        color: backColor,
        materialLabel: backMaterialLabel,
        cutWidth: W,
        cutHeight: backH,
        cutThickness: Tb,
        posX: W / 2,
        posY: tkHeight + backH / 2,
        posZ: sideDepth + Tb / 2,
        sizeX: W,
        sizeY: backH,
        sizeZ: Tb,
        edgeBanding: { top: false, bottom: false, left: false, right: false },
      }));
    }
  }

  // ============================================================
  // SHELVES (adjustable)
  // ============================================================
  if (shelfCount > 0) {
    const shelfThk = cabinet.shelves?.thickness ?? T;
    const shelfW = W - 2 * T;
    const shelfD = Math.max(0, backFrontZ - shelfFrontZ - (rearInset(cabinet) > 0 ? 2 : 0));
    if (shelfW > 0 && shelfD > 0) {
      // Available interior height between bottom panel top and top/stretcher bottom
      const shelfTopY = mixed ? upperBottom - g : H - T;
      const shelfBottomY = bottomY + T; // top of bottom panel
      const availableH = shelfTopY - shelfBottomY;
      if (availableH > 0 && shelfCount > 0) {
        const spacing = availableH / (shelfCount + 1);
        for (let i = 0; i < shelfCount; i++) {
          const sy = shelfBottomY + spacing * (i + 1);
          panels.push(makePanel({
            id: `shelf-${i + 1}`,
            name: `Shelf ${i + 1}`,
            type: 'shelf',
            color: 0xD6E1F2,
            materialLabel: shelfMaterialLabel,
            cutWidth: shelfW,
            cutHeight: shelfD,
            cutThickness: shelfThk,
            posX: W / 2,
            posY: sy,
            posZ: shelfFrontZ + shelfD / 2,
            sizeX: shelfW,
            sizeY: shelfThk,
            sizeZ: shelfD,
            edgeBanding: { top: false, bottom: false, left: false, right: true },
          }));
        }
      }
    }
  }

  // ============================================================
  // TOE KICK BOARD
  // ============================================================
  if (tkHeight > 0) {
    const kickW = W - 2 * T;
    if (kickW > 0) {
      panels.push(makePanel({
        id: 'toe-kick',
        name: 'Toe Kick',
        type: 'toe-kick',
        color: caseColor,
        materialLabel: caseMaterialLabel,
        cutWidth: kickW,
        cutHeight: tkHeight,
        cutThickness: T,
        posX: W / 2,
        posY: tkHeight / 2,
        posZ: tkSetback + T / 2,
        sizeX: kickW,
        sizeY: tkHeight,
        sizeZ: T,
        edgeBanding: { top: false, bottom: false, left: false, right: true },
      }));
    }
  }

  // ============================================================
  // FACE FRAME (stiles + rails)
  // ============================================================
  if (!isFrameless) {
    const ffw = cabinet.materials.faceFrameWidth;
    const ffo = DEFAULT_VALUES.faceFrameOverhang;
    const topRailW = cabinet.materials.topRailWidth ?? ffw;
    const bottomRailW = cabinet.materials.bottomRailWidth ?? ffw;

    // Stiles (stop above the toe kick for base cabinets)
    const stileH = H - tkHeight;
    for (const side of ['left', 'right']) {
      const isLeft = side === 'left';
      panels.push(makePanel({
        id: `stile-${side}`,
        name: side === 'left' ? 'Stile Left' : 'Stile Right',
        type: 'face-frame',
        color: faceFrameColor,
        materialLabel: caseMaterialLabel,
        cutWidth: ffw,
        cutHeight: stileH,
        cutThickness: T,
        posX: isLeft ? ffo + ffw / 2 : W - ffo - ffw / 2,
        posY: tkHeight + stileH / 2,
        posZ: T / 2,
        // Face frame sits at the front
        sizeX: ffw,
        sizeY: stileH,
        sizeZ: T,
        edgeBanding: { top: false, bottom: false, left: false, right: false },
      }));
    }

    // Top rail
    // Rails butt between stiles; no unmodelled tenon allowance.
    const railLen = W - 2 * (ffo + ffw);
    if (railLen > 0) {
      panels.push(makePanel({
        id: 'rail-top',
        name: 'Rail Top',
        type: 'face-frame',
        color: faceFrameColor,
        materialLabel: caseMaterialLabel,
        cutWidth: railLen,
        cutHeight: topRailW,
        cutThickness: T,
        posX: W / 2,
        posY: H - topRailW / 2,
        posZ: T / 2,
        sizeX: railLen,
        sizeY: topRailW,
        sizeZ: T,
        edgeBanding: { top: false, bottom: false, left: false, right: false },
      }));
    }

    // Bottom rail
    const bottomRailY = hasToeKick(cabinet) ? tkHeight + bottomRailW / 2 : bottomRailW / 2;
    if (railLen > 0) {
      panels.push(makePanel({
        id: 'rail-bottom',
        name: 'Rail Bottom',
        type: 'face-frame',
        color: faceFrameColor,
        materialLabel: caseMaterialLabel,
        cutWidth: railLen,
        cutHeight: bottomRailW,
        cutThickness: T,
        posX: W / 2,
        posY: bottomRailY,
        posZ: T / 2,
        sizeX: railLen,
        sizeY: bottomRailW,
        sizeZ: T,
        edgeBanding: { top: false, bottom: false, left: false, right: false },
      }));
    }
  }

  // ============================================================
  // DOORS  (skip if drawers fill the front)
  // ============================================================
  if (doorCount > 0) {
    const doorH = doorHeight;

    const centerGap = g;

    let doorWidths = [];
    if (doorCount === 1) {
      doorWidths.push(blind ? front.width - blindWidth - g : front.width);
    } else {
      const eachDoor = (front.width - centerGap) / 2;
      doorWidths.push(eachDoor, eachDoor);
    }

    let doorHingeSides;
    if (doorCount === 1) {
      doorHingeSides = [cabinet.doors.hingeSide === 'both' ? 'left' : cabinet.doors.hingeSide];
    } else {
      doorHingeSides = ['left', 'right'];
    }

    for (let i = 0; i < doorCount; i++) {
      const dw = doorWidths[i];
      const dh = doorH;
      if (dw <= 0 || dh <= 0) continue;

      const hingeSide = doorHingeSides[i];

      // Position doors at front of cabinet
      const isLeftDoor = i === 0;
      let doorPosX;
      if (doorCount === 1) {
        doorPosX = blind ? front.left + dw / 2 + (blindHinge === 'right' ? blindWidth + g : 0) : W / 2;
      } else {
        const leftDoorX = front.left + doorWidths[0] / 2;
        const rightDoorX = W - front.left - doorWidths[1] / 2;
        doorPosX = isLeftDoor ? leftDoorX : rightDoorX;
      }

      const doorPosZ = front.z;
      const doorY = front.bottom + dh / 2;

      const panel = makePanel({
        id: `door-${i + 1}`,
        name: `Door ${i + 1}`,
        type: 'door',
        color: doorColor,
        materialLabel: doorMaterialLabel,
        cutWidth: dw,
        cutHeight: dh,
        cutThickness: Td,
        posX: doorPosX,
        posY: doorY,
        posZ: doorPosZ,
        sizeX: dw,
        sizeY: dh,
        sizeZ: Td,
        edgeBanding: { top: true, bottom: true, left: true, right: true },
      });

      panel.detailPaths = [];
      const detail = doorDetailPath(dw, dh, cabinet.doors);
      if (detail.length) panel.detailPaths.push(detail);
      if (cabinet.doors.detailStyle === 'slats') {
        panel.detailPaths = doorSlatPaths(dw, dh, cabinet.doors);
        panel.detailPathsClosed = false;
      }

      setDetailMachining(panel, cabinet.doors);

      // Hinge cup bores
      const hingeCount = dh > 1300 ? 3 : 2;
      const hingePositions = hingeCount === 2
        ? [100, dh - 100]
        : [100, dh / 2, dh - 100];

      for (const hy of incompatibleBlumCup ? [] : hingePositions) {
        let hx;
        if (hingeSide === 'left') {
          hx = hingeBoreInset;
        } else {
          hx = dw - hingeBoreInset;
        }
        panel.holes.push({
          x: hx, y: hy,
          diameter: hingeBoreDia,
          purpose: 'hinge-cup',
          ...(hw.hingeBoreDepth != null ? { depth: hw.hingeBoreDepth, face: 'back' } : {}),
        });
      }

      const handleCenterX = hingeSide === 'left' ? dw - handleEdgeOffset : handleEdgeOffset;
      const handleCenterY = !isWallCabinet(cabinet) && dh >= 1600 ? dh / 2 : doorHandleHeight;
      addHandleHoles(panel, handleCenterX, handleCenterY, true);

      panels.push(panel);
      panel.hingeSide = hingeSide;
    }
    if (blind) {
      const panelWidth = front.left + blindWidth - T;
      const panelHeight = H - bottomY - 2 * T;
      panels.push(makePanel({
        id: 'blind-front', name: 'Fixed Blind Panel', type: 'fixed-front',
        color: doorColor, materialLabel: doorMaterialLabel,
        cutWidth: panelWidth, cutHeight: panelHeight, cutThickness: Td,
        posX: blindHinge === 'right' ? T + panelWidth / 2 : W - T - panelWidth / 2,
        posY: bottomY + T + panelHeight / 2, posZ: front.boxFront + Td / 2,
        sizeX: panelWidth, sizeY: panelHeight, sizeZ: Td,
        edgeBanding: { top: false, bottom: false, left: blindHinge === 'right', right: blindHinge === 'left' },
      }));
    }
  }

  // ============================================================
  // DRAWER FRONTS
  // ============================================================
  const upperFrontCount = sink ? 1 : drawerCount;
  if (upperFrontCount > 0 && drawerHeights.length === upperFrontCount) {
    // Drawer bank sits below the top clearance, above the bottom
    // Opening height for drawer bank = same as door opening height
    const drawerBankH = front.height;
    const sumHeights = drawerHeights.reduce((a, b) => a + b, 0);
    const interDrawerGaps = (drawerCount - 1) * g;

    if (splitFront || Math.abs(sumHeights + interDrawerGaps - drawerBankH) < 1) {
      const drawerW = front.width;

      const drawerBoxColor = 0xE4ECF8;
      const drawerSideThk = drawerBoardThickness;
      const drawerBackThk = drawerBoardThickness;
      const drawerBottomThk = cabinet.drawers.bottomThickness ?? 6;
      const drawerClr = cabinet.drawers.sideClearance ?? 10;
      const boxSideInset = isFrameless ? T : Math.max(T, cabinet.materials.faceFrameWidth);
      const interW = W - 2 * boxSideInset;

      let yOffset = drawerBottom;
      for (let i = 0; i < upperFrontCount; i++) {
        const dh = drawerHeights[i];
        const dy = yOffset + dh / 2;
        const box = drawerBoxBounds(cabinet, yOffset, dh);
        const boxH = box.height;
        const boxY = box.center;
        if (sideMountRunner && (!runner.valid || boxH < runner.height + runner.diameter / 2 + 2)) boxWarnings.push(`Drawer ${i + 1} runner pilot dimensions do not fit the panels; mounting bores omitted.`);
        if (boxH < 30) boxWarnings.push(`Drawer ${i + 1} has insufficient box clearance; box and runner holes omitted.`);
        const drawerFrontZ = front.z;
        const boxStartZ = front.boxFront;
        const boxCenterZ = boxStartZ + drawerDepth / 2;
        const slideHoleInset = Math.min(64, Math.max(20, drawerDepth * 0.18));
        const slideHoleXs = [slideHoleInset, drawerDepth / 2, drawerDepth - slideHoleInset];
        const slideCenterY = boxH / 2;
        const makeSlideReferenceHoles = () => sideMountRunner ? (runner.valid && boxH >= runner.height + runner.diameter / 2 + 2 ? runner.pattern.drawer.map(x => ({ x, y: runner.height, diameter: runner.diameter, depth: runner.depth, face: 'outside', purpose: 'drawer-slide-mount' })) : []) : slideHoleXs.map(x => ({
          x,
          y: slideCenterY,
          diameter: 3,
          purpose: 'drawer-slide-reference',
        }));

        // Drawer front
        panels.push(makePanel({
          id: sink ? 'sink-false-front' : `drawer-${i + 1}`,
          name: sink ? 'Sink False Front' : `Drawer Front ${i + 1}`,
          type: sink ? 'fixed-front' : 'drawer',
          color: doorColor,
          materialLabel: drawerFrontMaterialLabel,
          cutWidth: drawerW,
          cutHeight: dh,
          cutThickness: Td,
          posX: W / 2,
          posY: dy,
          posZ: drawerFrontZ,
          sizeX: drawerW,
          sizeY: dh,
          sizeZ: Td,
          edgeBanding: { top: true, bottom: true, left: true, right: true },
        }));
        const drawerFrontPanel = panels[panels.length - 1];
        const drawerDetail = doorDetailPath(drawerW, dh, cabinet.drawers);
        drawerFrontPanel.detailPaths = drawerDetail.length ? [drawerDetail] : [];
        if (cabinet.drawers.detailStyle === 'slats') {
          drawerFrontPanel.detailPaths = doorSlatPaths(drawerW, dh, cabinet.drawers);
          drawerFrontPanel.detailPathsClosed = false;
        }
        setDetailMachining(drawerFrontPanel, cabinet.drawers);
        if (sink) continue;
        addHandleHoles(drawerFrontPanel, drawerW / 2, hw.drawerHandlePosition === 'center' ? dh / 2 : dh - drawerHandleTopOffset, false);
        drawerFrontPanel.drawDepth = drawerDepth;

        // Drawer left side
        const sideW = interW - 2 * drawerClr - 2 * drawerSideThk;
        if (sideW > 0 && drawerDepthFits && runnerFits && boxH >= 30) {
          panels.push(makePanel({
            id: `drawer-${i + 1}-side-left`,
            name: `Drawer ${i + 1} Left Side`,
            type: 'drawer-box',
            color: drawerBoxColor,
            materialLabel: drawerBoxMaterialLabel,
            cutWidth: drawerDepth,
            cutHeight: boxH,
            cutThickness: drawerSideThk,
            posX: boxSideInset + drawerClr + drawerSideThk / 2,
            posY: boxY,
            posZ: boxCenterZ,
            sizeX: drawerSideThk,
            sizeY: boxH,
            sizeZ: drawerDepth,
            holes: makeSlideReferenceHoles(),
            edgeBanding: { top: true, bottom: false, left: false, right: false },
          }));

          // Drawer right side
          panels.push(makePanel({
            id: `drawer-${i + 1}-side-right`,
            name: `Drawer ${i + 1} Right Side`,
            type: 'drawer-box',
            color: drawerBoxColor,
            materialLabel: drawerBoxMaterialLabel,
            cutWidth: drawerDepth,
            cutHeight: boxH,
            cutThickness: drawerSideThk,
            posX: W - boxSideInset - drawerClr - drawerSideThk / 2,
            posY: boxY,
            posZ: boxCenterZ,
            sizeX: drawerSideThk,
            sizeY: boxH,
            sizeZ: drawerDepth,
            holes: makeSlideReferenceHoles(),
            edgeBanding: { top: true, bottom: false, left: false, right: false },
          }));

          // Drawer back
          const backW = interW - 2 * drawerClr - 2 * drawerSideThk;
          if (backW > 0) {
            panels.push(makePanel({
              id: `drawer-${i + 1}-back`,
              name: `Drawer ${i + 1} Back`,
              type: 'drawer-box',
              color: drawerBoxColor,
              materialLabel: drawerBoxMaterialLabel,
              cutWidth: backW,
              cutHeight: boxH,
              cutThickness: drawerBackThk,
              posX: W / 2,
              posY: boxY,
              posZ: boxStartZ + drawerDepth - drawerBackThk / 2,
              sizeX: backW,
              sizeY: boxH,
              sizeZ: drawerBackThk,
              edgeBanding: { top: false, bottom: false, left: false, right: false },
            }));
          }

          if (mixed) {
            panels.push(makePanel({
              id: 'drawer-1-inner-front', name: 'Drawer 1 Inner Front', type: 'drawer-box',
              color: drawerBoxColor, materialLabel: drawerBoxMaterialLabel,
              cutWidth: sideW, cutHeight: boxH, cutThickness: drawerSideThk,
              posX: W / 2, posY: boxY, posZ: boxStartZ + drawerSideThk / 2,
              sizeX: sideW, sizeY: boxH, sizeZ: drawerSideThk,
            }));
          }

          // Drawer bottom
          const bottomW = interW - 2 * drawerClr - 2 * drawerSideThk;
          const bottomD = drawerDepth - drawerBackThk - (mixed ? drawerSideThk : 0);
          if (bottomW > 0 && bottomD > 0) {
            panels.push(makePanel({
              id: `drawer-${i + 1}-bottom`,
              name: `Drawer ${i + 1} Bottom`,
              type: 'drawer-box',
              color: drawerBoxColor,
              materialLabel: drawerBottomMaterialLabel,
              cutWidth: bottomW,
              cutHeight: bottomD,
              cutThickness: drawerBottomThk,
              posX: W / 2,
              posY: boxY - boxH / 2 + drawerBottomThk / 2,
              posZ: boxStartZ + (mixed ? drawerSideThk : 0) + bottomD / 2,
              sizeX: bottomW,
              sizeY: drawerBottomThk,
              sizeZ: bottomD,
              edgeBanding: { top: false, bottom: false, left: false, right: false },
            }));
          }
        }

        yOffset += dh + g;
      }
    }
  }

  const undermountRunnerWarnings=addUndermountRunnerPreparation(panels,cabinet,makePanel);
  if (drawerCount > 0 && runnerFits && !drawerDepthFits && !panels.some(panel => panel.type === 'drawer-box')) {
    boxWarnings.push('Increase cabinet depth to fit the drawer box and bottom.');
  }
  const drillingWarnings = [];
  for (const panel of panels) {
    const invalidPurposes = new Set();
    panel.holes = panel.holes.filter(h => {
      if (h.purpose === 'handle' && hw.handleType != null && h.face !== 'back') { h.depth ??= panel.cutThickness; h.face = 'front'; }
      const newDimensions = (h.purpose === 'handle' && hw.handleHoleDiameter != null)
        || (h.purpose === 'shelf-pin' && hw.shelfPinDiameter != null)
        || (h.purpose === 'hinge-mounting-plate' && hw.hingePlateDiameter != null);
      if (h.depth == null && !newDimensions) return true; // Preserve unspecified legacy drilling.
      const r = h.diameter / 2;
      // Blum specifies a 10 mm rear hook bore in 15/32-inch stock.
      const backing = ['movento-rear-hook','tandem-rear-hook'].includes(h.purpose) ? 15*25.4/32 - 10 : 2;
      const valid = Number.isFinite(r) && r > 0 && (h.depth == null || (Number.isFinite(h.depth) && h.depth > 0)) &&
        h.x >= r && h.x <= panel.cutWidth - r && h.y >= r && h.y <= panel.cutHeight - r &&
        (h.depth == null || h.purpose === 'handle' || h.depth <= panel.cutThickness - backing);
      if (!valid) {
        invalidPurposes.add(h.purpose);
        drillingWarnings.push(`${panel.name}: invalid ${h.purpose} pattern omitted; check depth, diameter and edge clearance.`);
      }
      return valid;
    });
    panel.holes = panel.holes.filter(h => !invalidPurposes.has(h.purpose));
  }
  const joineryWarnings = [...addOutsideScrewJoinery(panels, cabinet), ...addDowelJoinery(panels, cabinet), ...addCamJoinery(panels, cabinet), ...addDados(panels, cabinet), ...addCabineoJoinery(panels, cabinet)];
  addRunnerPreviews(panels, cabinet);
  const hingeWarnings = addHingeHardware(panels, cabinet);
  for (const panel of panels) {
    const hingeBores = panel.holes.filter(h => h.purpose === 'hinge-cup' || h.purpose === 'hinge-cup-fixing');
    const conflicts = panel.holes.some(h => (h.purpose === 'handle' || h.purpose === 'handle-pocket') && h.face === 'front' &&
      hingeBores.some(bore => h.depth+(bore.depth ?? panel.cutThickness) > panel.cutThickness &&
        Math.hypot(h.x-bore.x,h.y-bore.y) < (h.diameter+bore.diameter)/2));
    if (conflicts) {
      panel.holes = panel.holes.filter(h => h.purpose !== 'handle' && h.purpose !== 'handle-pocket');
      delete panel.handlePlacement;
      (panel.hardwareWarnings ||= []).push(`${panel.name}: Handle bores omitted because they intersect hinge drilling. Move the handle.`);
    }
    const models = handleModelPlacement(panel, handle);
    if (models.length) (panel.hardwareModels ||= []).push(...models);
  }
  if (sink) boxWarnings.push('Fit the false front with clips or brackets and locate plumbing openings on site.');
  if (blind) boxWarnings.push('Secure the recessed blind panel from inside with cleats or brackets. Leave clearance for the adjoining cabinet and handle.');
  if (panels.length) panels[0].hardwareWarnings = [...new Set([...(panels[0].hardwareWarnings || []), ...hardwareWarnings(cabinet), ...boxWarnings, ...drillingWarnings, ...joineryWarnings, ...hingeWarnings,...undermountRunnerWarnings])];
  return panels;
}

function faceFrameOpenings(cabinet) {
  const ffw = cabinet.materials.faceFrameWidth;
  const innerW = cabinet.width - 2 * ffw;
  return { innerW };
}

function typeDimensionWarning(cabinet, front) {
  const gap = cabinet.reveal ?? DEFAULT_VALUES.reveal;
  const t = cabinet.materials.caseThickness;
  const toe = hasToeKick(cabinet) ? cabinet.toeKick.height : 0;
  const upper = cabinet.upperFrontHeight ?? 150;
  if (['drawer-door', 'sink'].includes(cabinet.variant)) {
    if (!Number.isFinite(upper) || upper < (cabinet.variant === 'sink' ? 30 : 70) || front.height - upper - gap < 220) {
      return 'Adjust the upper front height to leave at least 220 mm for the doors and enough height for the upper front.';
    }
  }
  if (cabinet.variant === 'drawer-door') {
    // Inset fronts consume the same depth inside the box as overlay fronts do outside it.
    const boxDepth = cabinet.depth - cabinet.materials.doorThickness - rearInset(cabinet);
    const mode = cabinet.hardware.runnerMode;
    const depth = mode === 'side-mount' ? Math.min(boxDepth, cabinet.hardware.runnerLength)
      : !mode || mode === 'reference' ? boxDepth - 20 : boxDepth;
    if (!(depth > 2 * (cabinet.drawers.sideThickness ?? 12))) {
      return 'Increase cabinet depth to fit the drawer front, back and bottom.';
    }
  }
  if (!['corner', 'sink'].includes(cabinet.variant) && inferFrontMode(cabinet) === 'doors' && cabinet.shelves?.count > 0) {
    const top = cabinet.variant === 'drawer-door' ? front.top - upper - gap : cabinet.height - t;
    const count = cabinet.shelves.count;
    const maxThickness = (top - toe - t) / (count === 1 ? 1 : (count + 1));
    if (!(maxThickness >= (cabinet.shelves.thickness ?? t))) {
      return 'Reduce shelf count or thickness to fit the available height.';
    }
  }
  if (cabinet.variant === 'blind') {
    const blind = cabinet.blindWidth ?? 350;
    const { caseThickness: t, doorThickness: td } = cabinet.materials;
    const toe = cabinet.category === 'base' ? cabinet.toeKick?.height ?? 0 : 0;
    const backZ = cabinet.depth - (cabinet.overlay.type === 'inset' ? 0 : td) - rearInset(cabinet);
    if (!Number.isFinite(blind) || blind < 50 || front.left + blind - t < 30
      || front.width - blind - gap < 100 || front.height < 220 || cabinet.height - toe - 2 * t <= 0
      || backZ < front.boxFront + td) {
      return 'Allow room for the recessed blind panel and a door at least 100 mm wide and 220 mm high.';
    }
  }
  if (cabinet.variant === 'corner') {
    const { width, depth, height, materials, category, toeKick } = cabinet;
    const leg = cabinet.cornerLegDepth ?? 350;
    const toe = category === 'base' ? toeKick?.height ?? 0 : 0;
    const setback = toe > 0 ? toeKick.setback : 0;
    const { caseThickness: t, doorThickness: td } = materials;
    if (![width, depth, height, leg, toe, gap, t, td, setback].every(Number.isFinite)
      || t <= 0 || td <= 0 || toe < 0 || gap < 0 || setback < 0
      || leg < Math.max(120, 4 * t, setback + 2 * t)
      || Math.min(width, depth) - leg - cornerDoorAllowance(td, gap) - gap < Math.max(100, 2 * t)
      || height - toe < Math.max(230, 3 * t)) {
      return 'Adjust the corner dimensions to leave at least 100 mm for each door, 230 mm above the toe kick, and room for the carcass stock and toe-kick setback.';
    }
  }
  return '';
}

function cornerDoorAllowance(thickness, gap) {
  // The perpendicular leaf takes one thickness. Allow for the hinge's outward
  // sweep at a 100 mm minimum leaf width and the fitted hinge's front offset.
  return thickness + Math.max(0, Math.hypot(100, thickness + 1.5) - 100 + 1.7 - gap);
}

function computeCornerPanels(cabinet, makePanel) {
  const { width, depth, height, category, materials } = cabinet;
  const t = materials.caseThickness;
  const leg = cabinet.cornerLegDepth ?? 350;
  const x = width - leg;
  const z = depth - leg;
  const gap = cabinet.reveal ?? DEFAULT_VALUES.reveal;
  const toe = category === 'base' ? cabinet.toeKick?.height ?? 0 : 0;
  const setback = toe > 0 ? cabinet.toeKick.setback : 0;
  const parts = [];
  const warnings = [];
  const caseMaterial = materials.caseMaterial || 'Carcass';

  // Each face uses the standard one-door machining and hinges at its outer end.
  for (const right of [false, true]) {
    const side = right ? 'right' : 'left';
    const faceWidth = (right ? z : x) - cornerDoorAllowance(materials.doorThickness, gap) - gap / 2;
    const donor = computePanels({
      ...cabinet, variant: 'standard', width: faceWidth, depth: leg - t + materials.doorThickness,
      construction: 'frameless', overlay: { type: 'full-overlay' },
      hasTop: false, backMount: 'applied-rear', front: { mode: 'doors' },
      doors: { ...cabinet.doors, count: 1, hingeSide: side }, shelves: { count: 0 },
      hardware: { ...cabinet.hardware, joineryType: 'none', library: { ...cabinet.hardware.library, joinery: 'none' } },
    });
    const end = donor.find(panel => panel.id === `side-${side}`);
    const door = donor.find(panel => panel.id === 'door-1');
    if (!end || !door) return [];
    warnings.push(...(donor[0]?.hardwareWarnings || []));
    door.id = right ? 'door-2' : 'door-1';
    door.name = right ? 'Return Door' : 'Main Door';
    end.name = right ? 'Return End' : 'Main End';
    for (const panel of [end, door]) {
      if (right) {
        const localX = panel.posX;
        panel.posX = x + panel.posZ;
        panel.posZ = faceWidth - localX;
        panel.rotationY = 90;
      } else {
        panel.posZ += z;
      }
      parts.push(panel);
    }
  }

  function flat(id, name, x0, x1, z0, z1, y, thickness, notches = [], type = 'case') {
    const w = x1 - x0, d = z1 - z0;
    return makePanel({
      id, name, type, color: 0xD6E1F2,
      materialLabel: type === 'shelf' ? materials.shelfMaterial || caseMaterial : caseMaterial,
      cutWidth: w, cutHeight: d, cutThickness: thickness,
      posX: (x0 + x1) / 2, posY: y, posZ: (z0 + z1) / 2,
      sizeX: w, sizeY: thickness, sizeZ: d, notches,
    });
  }

  function upright(id, name, w, h, cx, cy, cz, rotationY = 0) {
    return {
      ...makePanel({
        id, name, type: 'case', color: 0xD6E1F2, materialLabel: caseMaterial,
        cutWidth: w, cutHeight: h, cutThickness: t,
        posX: cx, posY: cy, posZ: cz, sizeX: w, sizeY: h, sizeZ: t,
      }),
      rotationY,
    };
  }

  const recess = [{ x: 0, y: 0, width: x - t, height: z - t }];
  parts.push(
    upright('corner-back-main', 'Main Back', width - t, height - toe, (width - t) / 2, (height + toe) / 2, depth - t / 2),
    upright('corner-back-return', 'Return Back', depth, height - toe, width - t / 2, (height + toe) / 2, depth / 2, 90),
    flat('bottom', 'L-shaped Bottom', t, width - t, t, depth - t, toe + t / 2, t, recess),
  );
  if (category === 'wall' || cabinet.hasTop) {
    parts.push(flat('top', 'L-shaped Top', t, width - t, t, depth - t, height - t / 2, t, recess));
  } else {
    const rail = Math.min(80, leg / 3);
    parts.push(
      flat('corner-rail-main', 'Main Front Stretcher', t, x + rail, z, z + rail, height - t / 2, t),
      flat('corner-rail-return', 'Return Front Stretcher', x, x + rail, t, z, height - t / 2, t),
      flat('corner-rail-back', 'Rear Stretcher', t, width - t, depth - t - rail, depth - t, height - t / 2, t),
    );
  }
  if (toe > 0) {
    const kickX = x + setback, kickZ = z + setback;
    parts.push(
      upright('toe-kick-main', 'Main Toe Kick', kickX, toe, kickX / 2 + t, toe / 2, kickZ + t / 2),
      upright('toe-kick-return', 'Return Toe Kick', kickZ - t, toe, kickX + t / 2, toe / 2, (kickZ + t) / 2, 90),
    );
  }
  const shelves = Math.min(20, Math.max(0, Math.floor(cabinet.shelves.count)));
  const shelfThickness = cabinet.shelves.thickness ?? t;
  const spacing = (height - toe - 2 * t) / (shelves + 1);
  if (shelves && shelfThickness >= spacing) warnings.push('Corner shelves omitted because the configured thickness and count do not fit.');
  else for (let i = 1; i <= shelves; i++) {
    parts.push(flat(`shelf-${i}`, `L-shaped Shelf ${i}`, t, width - t, t, depth - t,
      toe + t + spacing * i, shelfThickness, recess, 'shelf'));
  }
  parts[0].hardwareWarnings = [...new Set([
    ...warnings,
    '90° corner: use manual butt joints and support the fixed shelves with cleats. Open one door at a time and check handle clearance before fitting.',
  ])];
  return parts;
}

/**
 * Validate a cabinet config, returning array of warning strings.
 */
export function validateCabinet(cabinet) {
  const warnings = [];
  const T = cabinet.materials.caseThickness;
  const Td = cabinet.materials.doorThickness;
  const nesting = cabinet.nesting || {};
  const dimensionWarning = typeDimensionWarning(cabinet, frontLayout(cabinet));
  if (dimensionWarning) warnings.push(dimensionWarning);
  const frontMode = inferFrontMode(cabinet);
  const doorCount = cabinet.variant === 'blind' ? 1 : frontMode === 'doors' ? (cabinet.doors?.count ?? 0) : 0;
  const drawerCount = frontMode === 'drawers' ? (cabinet.drawers?.count ?? 0) : 0;

  if (cabinet.width < 100) warnings.push('Width too small (min ~100mm)');
  if (cabinet.height < 100) warnings.push('Height too small (min ~100mm)');
  if (cabinet.depth < 50) warnings.push('Depth too small (min ~50mm)');
  if (T <= 0) warnings.push('Case thickness must be positive');
  if (Td <= 0) warnings.push('Door thickness must be positive');
  if ((nesting.sheetWidth ?? 0) <= 0) warnings.push('Sheet width must be positive');
  if ((nesting.sheetHeight ?? 0) <= 0) warnings.push('Sheet height must be positive');
  if (((nesting.gap ?? nesting.kerf) ?? 0) < 0) warnings.push('Nesting gap cannot be negative');

  if (cabinet.construction === 'frameless') {
    if (cabinet.depth - Td < 0) warnings.push('Depth minus door thickness is negative — adjust depth or door thickness');
  }

  if (doorCount === 2 && cabinet.width < 500) {
    warnings.push('Cabinet width may be too narrow for double doors (min ~500mm recommended)');
  }

  if (drawerCount > 0) {
    const dh = cabinet.drawers.heights;
    if (dh.length !== drawerCount) {
      warnings.push('Number of drawer heights must match drawer count');
    } else {
      const g = cabinet.reveal ?? DEFAULT_VALUES.reveal;
      const sumH = dh.reduce((a, b) => a + b, 0);
      const interGaps = (drawerCount - 1) * g;
      const expectedH = frontLayout(cabinet).height;
      if (Math.abs(sumH + interGaps - expectedH) > 2) {
        warnings.push(`Drawer heights sum to ${sumH + interGaps}mm but opening height is ${expectedH}mm (diff ${Math.abs(sumH + interGaps - expectedH).toFixed(1)}mm)`);
      }
    }
  }

  warnings.push(...computePanels(cabinet).flatMap(p => p.hardwareWarnings || []));
  return warnings;
}
