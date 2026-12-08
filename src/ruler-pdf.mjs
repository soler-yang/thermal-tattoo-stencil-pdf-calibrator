/**
 * Zero-dependency PDF 1.4 1:1 physical calibration ruler & thermal tiling sheet generator.
 * Uses native PostScript coordinates (72.0 pt = 1.00 inch, 28.3465 pt = 1.00 cm) with
 * byte-exact cross-reference tables so any PDF viewer or thermal printer driver reproduces
 * true physical dimensions when printed at 100% / Actual Size.
 */

import { PT_PER_INCH, PT_PER_CM, computePrintPlan, inToPt } from './calibrator.mjs';

function escPdfText(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function fmt(n) {
  return Number(n).toFixed(2);
}

function drawCrosshair(ops, cx, cy, arm = 9) {
  ops.push('0.5 w');
  ops.push(`${fmt(cx - arm)} ${fmt(cy)} m ${fmt(cx + arm)} ${fmt(cy)} l S`);
  ops.push(`${fmt(cx)} ${fmt(cy - arm)} m ${fmt(cx)} ${fmt(cy + arm)} l S`);
  // Small center registration box
  const r = 3;
  ops.push(`${fmt(cx - r)} ${fmt(cy - r)} ${fmt(r * 2)} ${fmt(r * 2)} re S`);
}

function drawImperialRuler(ops, x0, y0, inches = 4) {
  const totalPt = inches * PT_PER_INCH;
  ops.push('0.75 w');
  ops.push(`${fmt(x0)} ${fmt(y0)} m ${fmt(x0 + totalPt)} ${fmt(y0)} l S`);
  const steps = inches * 8; // 1/8-inch ticks
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (i / 8) * PT_PER_INCH;
    const h = i % 8 === 0 ? 14 : i % 4 === 0 ? 10 : i % 2 === 0 ? 7 : 4.5;
    ops.push(`${fmt(x)} ${fmt(y0)} m ${fmt(x)} ${fmt(y0 + h)} l S`);
    if (i % 8 === 0) {
      const label = `${i / 8}"`;
      ops.push(`BT /F1 8 Tf ${fmt(x - 2)} ${fmt(y0 + 16)} Td (${escPdfText(label)}) Tj ET`);
    }
  }
  ops.push(
    `BT /F1 8 Tf ${fmt(x0)} ${fmt(y0 - 11)} Td (${escPdfText(
      `Imperial Verify Bar: ${inches}.00 in = ${fmt(totalPt)} pt (72.00 pt/in)`
    )}) Tj ET`
  );
}

function drawMetricRuler(ops, x0, y0, cmCount = 10) {
  const totalPt = cmCount * PT_PER_CM;
  ops.push('0.75 w');
  ops.push(`${fmt(x0)} ${fmt(y0)} m ${fmt(x0 + totalPt)} ${fmt(y0)} l S`);
  const steps = cmCount * 2; // 0.5 cm ticks
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (i / 2) * PT_PER_CM;
    const h = i % 2 === 0 ? 13 : 7;
    ops.push(`${fmt(x)} ${fmt(y0)} m ${fmt(x)} ${fmt(y0 + h)} l S`);
    if (i % 2 === 0 && (i === 0 || i === 10 || i === steps || i % 4 === 0)) {
      const label = `${i / 2}cm`;
      ops.push(`BT /F1 8 Tf ${fmt(x - 4)} ${fmt(y0 + 15)} Td (${escPdfText(label)}) Tj ET`);
    }
  }
  ops.push(
    `BT /F1 8 Tf ${fmt(x0)} ${fmt(y0 - 11)} Td (${escPdfText(
      `Metric Verify Bar: ${cmCount}.0 cm = ${fmt(totalPt)} pt (5.0 cm = ${fmt(5 * PT_PER_CM)} pt)`
    )}) Tj ET`
  );
}

function buildTileContentStream(plan, tile) {
  const pageW = plan.paper.widthPt;
  const pageH = plan.paper.heightPt;
  const marginPt = inToPt(plan.paper.marginIn);
  const ops = [];

  // Monochrome black stroke/fill for thermal carbon clarity
  ops.push('0 0 0 RG 0 0 0 rg');

  // Top header instructions
  const headerY = pageH - Math.max(20, marginPt * 0.65);
  const titleLine = `1:1 THERMAL STENCIL CALIBRATION SHEET  |  Sheet ${tile.sheetNumber}/${plan.tiling.totalSheets} (${tile.label})  |  ${plan.paper.label} (${plan.paper.orientation})`;
  ops.push(`BT /F1 9 Tf ${fmt(marginPt)} ${fmt(headerY)} Td (${escPdfText(titleLine)}) Tj ET`);

  const subLine = `Design: ${plan.design.widthIn}" x ${plan.design.heightIn}" (${plan.design.widthCm} x ${plan.design.heightCm} cm)  |  Print at 100% / Actual Size (Disable Fit-to-Page)`;
  ops.push(`BT /F1 8 Tf ${fmt(marginPt)} ${fmt(headerY - 11)} Td (${escPdfText(subLine)}) Tj ET`);

  // Target tile bounding box
  const box = tile.printBoxPt;
  ops.push('1.0 w');
  ops.push(`${fmt(box.x)} ${fmt(box.y)} ${fmt(box.width)} ${fmt(box.height)} re S`);

  // Registration crosshairs at all 4 corners of the tile box
  drawCrosshair(ops, box.x, box.y);
  drawCrosshair(ops, box.x + box.width, box.y);
  drawCrosshair(ops, box.x, box.y + box.height);
  drawCrosshair(ops, box.x + box.width, box.y + box.height);

  // Dashed overlap guide lines on interior multi-sheet seams
  if (plan.tiling.isMultiSheet && tile.seams.overlapPt > 0) {
    const ov = tile.seams.overlapPt;
    ops.push('q [4 3] 0 d 0.6 w');
    if (tile.seams.right && box.width > ov) {
      const sx = box.x + box.width - ov;
      ops.push(`${fmt(sx)} ${fmt(box.y)} m ${fmt(sx)} ${fmt(box.y + box.height)} l S`);
    }
    if (tile.seams.bottom && box.height > ov) {
      const sy = box.y + ov;
      ops.push(`${fmt(box.x)} ${fmt(sy)} m ${fmt(box.x + box.width)} ${fmt(sy)} l S`);
    }
    ops.push('Q');
  }

  // Center label inside target box
  const centerText = `Target Tile ${tile.label}: ${tile.sourceRectIn.width}" x ${tile.sourceRectIn.height}" (${fmt(box.width)} x ${fmt(box.height)} pt)`;
  ops.push(
    `BT /F1 9 Tf ${fmt(box.x + 12)} ${fmt(box.y + box.height - 20)} Td (${escPdfText(centerText)}) Tj ET`
  );
  if (plan.resolution) {
    const resLine = `Source: ${plan.resolution.sourcePixels.width}x${plan.resolution.sourcePixels.height} px -> ${plan.resolution.effectivePpi} PPI (${plan.resolution.grade})`;
    ops.push(
      `BT /F1 8 Tf ${fmt(box.x + 12)} ${fmt(box.y + box.height - 33)} Td (${escPdfText(resLine)}) Tj ET`
    );
  }

  // Calibration rulers placed cleanly in the lower sheet region
  const rulerX = marginPt + 6;
  const maxInches = pageW - marginPt * 2 >= 4.5 * PT_PER_INCH ? 4 : 2;
  const maxCm = pageW - marginPt * 2 >= 11 * PT_PER_CM ? 10 : 5;
  drawImperialRuler(ops, rulerX, marginPt + 46, maxInches);
  drawMetricRuler(ops, rulerX, marginPt + 14, maxCm);

  // Footer reference
  const footerLine = `PostScript 72.0 pt/in calibration sheet generated by thermal-tattoo-stencil-pdf-calibrator  |  tattoostencilonline.com`;
  ops.push(`BT /F1 7 Tf ${fmt(marginPt)} ${fmt(Math.max(8, marginPt * 0.35))} Td (${escPdfText(footerLine)}) Tj ET`);

  return ops.join('\n') + '\n';
}

/**
 * Generate a standalone PDF 1.4 binary (Uint8Array) containing 1:1 physical calibration
 * rulers and exact stencil bounding boxes / multi-sheet tiling guides.
 */
export function generateCalibrationRulerPdf(planOrOptions = {}) {
  const plan =
    planOrOptions && planOrOptions.tiles && planOrOptions.paper
      ? planOrOptions
      : computePrintPlan(planOrOptions);

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  // 1: Catalog (placeholder updated once Pages ID is known)
  const catalogId = addObj('');
  // 2: Pages (placeholder)
  const pagesId = addObj('');
  // 3: Helvetica Type1 built-in font
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = [];
  for (const tile of plan.tiles) {
    const stream = buildTileContentStream(plan, tile);
    const streamBytes = Buffer.byteLength(stream, 'utf8');
    const contentId = addObj(`<< /Length ${streamBytes} >>\nstream\n${stream}endstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${fmt(plan.paper.widthPt)} ${fmt(
        plan.paper.heightPt
      )}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = [];
  const offsets = [0];
  let byteOffset = 0;

  const pushStr = (s) => {
    const buf = Buffer.from(s, 'utf8');
    chunks.push(buf);
    byteOffset += buf.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteOffset);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Uint8Array(Buffer.concat(chunks));
}
