/**
 * Exact PostScript 72.0 pt/in (28.3464567 pt/cm) thermal tattoo stencil print
 * geometry, 203/300 DPI source-resolution check, and multi-sheet tiling math.
 */

export const PT_PER_INCH = 72;
export const CM_PER_INCH = 2.54;
export const PT_PER_CM = PT_PER_INCH / CM_PER_INCH; // 28.346456692913385
export const MAX_DIMENSION_IN = 36;
export const MAX_TILES = 36;

export const PAPER_SIZES = Object.freeze({
  letter: Object.freeze({
    id: 'letter',
    label: 'US Letter (8.5" x 11")',
    widthIn: 8.5,
    heightIn: 11,
    widthPt: 8.5 * PT_PER_INCH,
    heightPt: 11 * PT_PER_INCH,
  }),
  legal: Object.freeze({
    id: 'legal',
    label: 'Spirit Thermal Carrier Legal (8.5" x 14")',
    widthIn: 8.5,
    heightIn: 14,
    widthPt: 8.5 * PT_PER_INCH,
    heightPt: 14 * PT_PER_INCH,
  }),
  a4: Object.freeze({
    id: 'a4',
    label: 'ISO A4 (210 x 297 mm)',
    widthIn: 210 / 25.4,
    heightIn: 297 / 25.4,
    widthPt: (210 / 25.4) * PT_PER_INCH,
    heightPt: (297 / 25.4) * PT_PER_INCH,
  }),
});

export const PRINTER_PROFILES = Object.freeze({
  'phomemo-m08f': Object.freeze({
    id: 'phomemo-m08f',
    name: 'Phomemo M08F / MT800 / Portable 203 DPI Thermal',
    nativeDpi: 203,
    recommendedMinPpi: 203,
    crispTargetPpi: 250,
    maxCarrierWidthIn: 8.5,
  }),
  'brother-pj': Object.freeze({
    id: 'brother-pj',
    name: 'Brother PocketJet PJ-773 / PJ-883 (300 DPI Thermal)',
    nativeDpi: 300,
    recommendedMinPpi: 250,
    crispTargetPpi: 300,
    maxCarrierWidthIn: 8.5,
  }),
  'ecotank-inkjet': Object.freeze({
    id: 'ecotank-inkjet',
    name: 'Epson EcoTank / Stencil Inkjet (300+ DPI)',
    nativeDpi: 300,
    recommendedMinPpi: 250,
    crispTargetPpi: 300,
    maxCarrierWidthIn: 8.5,
  }),
});

export function inToPt(inches) {
  return inches * PT_PER_INCH;
}

export function cmToIn(cm) {
  return cm / CM_PER_INCH;
}

export function inToCm(inches) {
  return inches * CM_PER_INCH;
}

export function cmToPt(cm) {
  return cm * PT_PER_CM;
}

function round(n, digits = 3) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function assertPositiveNumber(name, value, max = Infinity) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > max) {
    throw new RangeError(`${name} must be a finite number in (0, ${max}] (received ${value})`);
  }
}

function tileAxis(designSpanIn, printableSpanIn, overlapIn) {
  if (designSpanIn <= printableSpanIn + 1e-6) {
    return {
      count: 1,
      stepIn: designSpanIn,
      segments: [{ index: 0, startIn: 0, endIn: designSpanIn, spanIn: designSpanIn }],
    };
  }
  const stepIn = printableSpanIn - overlapIn;
  if (stepIn <= 0.25) {
    throw new RangeError('overlapIn is too large relative to the printable page span');
  }
  const count = Math.ceil((designSpanIn - overlapIn) / stepIn);
  const segments = [];
  for (let i = 0; i < count; i++) {
    const startIn = i * stepIn;
    const endIn = Math.min(designSpanIn, startIn + printableSpanIn);
    segments.push({
      index: i,
      startIn: round(startIn, 4),
      endIn: round(endIn, 4),
      spanIn: round(endIn - startIn, 4),
    });
  }
  return { count, stepIn: round(stepIn, 4), segments };
}

/**
 * Evaluate source pixel resolution against thermal stencil hardware DPI targets.
 */
export function assessResolution({ widthIn, heightIn, pxWidth, pxHeight }) {
  if (pxWidth == null && pxHeight == null) return null;
  assertPositiveNumber('widthIn', widthIn, MAX_DIMENSION_IN);
  assertPositiveNumber('heightIn', heightIn, MAX_DIMENSION_IN);
  const wPx = pxWidth ?? Math.round((pxHeight * widthIn) / heightIn);
  const hPx = pxHeight ?? Math.round((pxWidth * heightIn) / widthIn);
  assertPositiveNumber('pxWidth', wPx, 65536);
  assertPositiveNumber('pxHeight', hPx, 65536);

  const ppiX = wPx / widthIn;
  const ppiY = hPx / heightIn;
  const effectivePpi = Math.min(ppiX, ppiY);

  let grade = 'fine-line-crisp';
  if (effectivePpi < 150) grade = 'undersampled-blur';
  else if (effectivePpi < 203) grade = 'adequate-bold-lines';
  else if (effectivePpi < 300) grade = 'thermal-203-ready';

  const printers = Object.values(PRINTER_PROFILES).map((p) => {
    const status =
      effectivePpi >= p.crispTargetPpi
        ? 'optimal'
        : effectivePpi >= p.recommendedMinPpi
          ? 'ready'
          : effectivePpi >= 150
            ? 'soft-edges'
            : 'upscale-needed';
    return {
      id: p.id,
      name: p.name,
      nativeDpi: p.nativeDpi,
      minRecommendedPixels: {
        width: Math.ceil(widthIn * p.nativeDpi),
        height: Math.ceil(heightIn * p.nativeDpi),
      },
      status,
    };
  });

  return {
    sourcePixels: { width: wPx, height: hPx },
    ppiX: round(ppiX, 1),
    ppiY: round(ppiY, 1),
    effectivePpi: round(effectivePpi, 1),
    grade,
    printers,
  };
}

/**
 * Compute exact 1:1 PostScript coordinates, orientation, multi-sheet tiling grid,
 * registration crosshairs, and hardware DPI assessment for a tattoo stencil.
 */
export function computePrintPlan(options = {}) {
  const {
    paper = 'letter',
    marginIn = 0.35,
    overlapIn = 0.25,
    autoRotate = true,
    pxWidth = null,
    pxHeight = null,
  } = options;

  const basePaper = PAPER_SIZES[String(paper).toLowerCase()];
  if (!basePaper) {
    throw new RangeError(`Unsupported paper "${paper}". Expected one of: ${Object.keys(PAPER_SIZES).join(', ')}`);
  }

  let widthIn = options.widthIn;
  let heightIn = options.heightIn;
  if (widthIn == null && options.widthCm != null) widthIn = cmToIn(options.widthCm);
  if (heightIn == null && options.heightCm != null) heightIn = cmToIn(options.heightCm);
  if (heightIn == null && widthIn != null) heightIn = widthIn;
  if (widthIn == null && heightIn != null) widthIn = heightIn;

  assertPositiveNumber('widthIn', widthIn, MAX_DIMENSION_IN);
  assertPositiveNumber('heightIn', heightIn, MAX_DIMENSION_IN);
  if (typeof marginIn !== 'number' || !Number.isFinite(marginIn) || marginIn < 0 || marginIn >= 2) {
    throw new RangeError('marginIn must be in [0, 2)');
  }
  if (typeof overlapIn !== 'number' || !Number.isFinite(overlapIn) || overlapIn < 0 || overlapIn >= 2) {
    throw new RangeError('overlapIn must be in [0, 2)');
  }

  const evalOrientation = (orientation) => {
    const pageWIn = orientation === 'landscape' ? basePaper.heightIn : basePaper.widthIn;
    const pageHIn = orientation === 'landscape' ? basePaper.widthIn : basePaper.heightIn;
    const printableWIn = pageWIn - 2 * marginIn;
    const printableHIn = pageHIn - 2 * marginIn;
    const xAxis = tileAxis(widthIn, printableWIn, overlapIn);
    const yAxis = tileAxis(heightIn, printableHIn, overlapIn);
    return {
      orientation,
      pageWIn,
      pageHIn,
      printableWIn,
      printableHIn,
      xAxis,
      yAxis,
      totalSheets: xAxis.count * yAxis.count,
    };
  };

  const portrait = evalOrientation('portrait');
  const landscape = autoRotate ? evalOrientation('landscape') : null;
  const chosen =
    landscape && landscape.totalSheets < portrait.totalSheets ? landscape : portrait;

  if (chosen.totalSheets > MAX_TILES) {
    throw new RangeError(`Design requires ${chosen.totalSheets} sheets, exceeding MAX_TILES (${MAX_TILES})`);
  }

  const tiles = [];
  for (let r = 0; r < chosen.yAxis.count; r++) {
    const ySeg = chosen.yAxis.segments[r];
    for (let c = 0; c < chosen.xAxis.count; c++) {
      const xSeg = chosen.xAxis.segments[c];
      const hasRightSeam = c < chosen.xAxis.count - 1;
      const hasBottomSeam = r < chosen.yAxis.count - 1;
      const hasLeftSeam = c > 0;
      const hasTopSeam = r > 0;

      const offsetXPt =
        chosen.totalSheets === 1
          ? (inToPt(chosen.pageWIn) - inToPt(xSeg.spanIn)) / 2
          : inToPt(marginIn);
      const offsetYPt =
        chosen.totalSheets === 1
          ? (inToPt(chosen.pageHIn) - inToPt(ySeg.spanIn)) / 2
          : inToPt(chosen.pageHIn - marginIn - ySeg.spanIn);

      tiles.push({
        sheetNumber: r * chosen.xAxis.count + c + 1,
        label: `R${r + 1}C${c + 1}`,
        row: r + 1,
        col: c + 1,
        sourceRectIn: {
          x: xSeg.startIn,
          y: ySeg.startIn,
          width: xSeg.spanIn,
          height: ySeg.spanIn,
        },
        printBoxPt: {
          x: round(offsetXPt, 2),
          y: round(offsetYPt, 2),
          width: round(inToPt(xSeg.spanIn), 2),
          height: round(inToPt(ySeg.spanIn), 2),
        },
        seams: {
          left: hasLeftSeam,
          right: hasRightSeam,
          top: hasTopSeam,
          bottom: hasBottomSeam,
          overlapIn: chosen.totalSheets > 1 ? overlapIn : 0,
          overlapPt: chosen.totalSheets > 1 ? round(inToPt(overlapIn), 2) : 0,
        },
      });
    }
  }

  return {
    calibration: {
      ptPerInch: PT_PER_INCH,
      ptPerCm: round(PT_PER_CM, 6),
      oneInchPt: PT_PER_INCH,
      fiveCmPt: round(cmToPt(5), 4),
    },
    design: {
      widthIn: round(widthIn, 4),
      heightIn: round(heightIn, 4),
      widthCm: round(inToCm(widthIn), 2),
      heightCm: round(inToCm(heightIn), 2),
      widthPt: round(inToPt(widthIn), 2),
      heightPt: round(inToPt(heightIn), 2),
    },
    paper: {
      id: basePaper.id,
      label: basePaper.label,
      orientation: chosen.orientation,
      widthIn: round(chosen.pageWIn, 4),
      heightIn: round(chosen.pageHIn, 4),
      widthPt: round(inToPt(chosen.pageWIn), 2),
      heightPt: round(inToPt(chosen.pageHIn), 2),
      marginIn,
      printableWidthIn: round(chosen.printableWIn, 4),
      printableHeightIn: round(chosen.printableHIn, 4),
    },
    tiling: {
      cols: chosen.xAxis.count,
      rows: chosen.yAxis.count,
      totalSheets: chosen.totalSheets,
      overlapIn: chosen.totalSheets > 1 ? overlapIn : 0,
      isMultiSheet: chosen.totalSheets > 1,
    },
    resolution: assessResolution({ widthIn, heightIn, pxWidth, pxHeight }),
    tiles,
  };
}
