import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  PT_PER_CM,
  PT_PER_INCH,
  assessResolution,
  cmToIn,
  cmToPt,
  computePrintPlan,
  generateCalibrationRulerPdf,
  inToCm,
  inToPt,
} from '../src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliPath = path.resolve(__dirname, '../bin/cli.mjs');

test('PostScript physical unit conversions match 72.0 pt/in and 28.3465 pt/cm', () => {
  assert.equal(PT_PER_INCH, 72);
  assert.equal(inToPt(1), 72);
  assert.equal(inToPt(4.5), 324);
  assert.ok(Math.abs(PT_PER_CM - 28.3464567) < 1e-6);
  assert.ok(Math.abs(cmToPt(5) - 141.7322835) < 1e-4);
  assert.ok(Math.abs(inToCm(cmToIn(12.7)) - 12.7) < 1e-9);
});

test('single-sheet forearm stencil fits US Letter portrait at exact 72 pt/in', () => {
  const plan = computePrintPlan({
    widthIn: 4.5,
    heightIn: 6.0,
    paper: 'letter',
    pxWidth: 1440,
    pxHeight: 1920,
  });
  assert.equal(plan.tiling.totalSheets, 1);
  assert.equal(plan.tiling.isMultiSheet, false);
  assert.equal(plan.paper.orientation, 'portrait');
  assert.equal(plan.design.widthPt, 324);
  assert.equal(plan.design.heightPt, 432);
  assert.equal(plan.resolution.effectivePpi, 320);
  assert.equal(plan.resolution.grade, 'fine-line-crisp');
  assert.equal(
    plan.resolution.printers.find((p) => p.id === 'phomemo-m08f').status,
    'optimal'
  );
  assert.equal(
    plan.resolution.printers.find((p) => p.id === 'brother-pj').status,
    'optimal'
  );
});

test('auto-rotation chooses landscape to keep a wide chest piece on 1 sheet', () => {
  const rotated = computePrintPlan({ widthIn: 9.5, heightIn: 5.0, paper: 'letter', autoRotate: true });
  assert.equal(rotated.paper.orientation, 'landscape');
  assert.equal(rotated.tiling.totalSheets, 1);

  const locked = computePrintPlan({ widthIn: 9.5, heightIn: 5.0, paper: 'letter', autoRotate: false });
  assert.equal(locked.paper.orientation, 'portrait');
  assert.equal(locked.tiling.totalSheets, 2);
});

test('full-sleeve design tiles across Spirit Thermal Legal 8.5x14 with 0.25" overlap seams', () => {
  // Auto-rotation picks landscape (13.3" x 7.8" printable) -> 1 col x 3 rows = 3 sheets (saves 1 sheet vs portrait)
  const autoPlan = computePrintPlan({
    widthIn: 11.0,
    heightIn: 18.0,
    paper: 'legal',
    marginIn: 0.35,
    overlapIn: 0.25,
  });
  assert.equal(autoPlan.paper.orientation, 'landscape');
  assert.equal(autoPlan.tiling.cols, 1);
  assert.equal(autoPlan.tiling.rows, 3);
  assert.equal(autoPlan.tiling.totalSheets, 3);

  // Portrait-locked full-sleeve tiles 2 cols x 2 rows = 4 sheets with exact 18 pt (0.25") overlap seams
  const plan = computePrintPlan({
    widthIn: 11.0,
    heightIn: 18.0,
    paper: 'legal',
    marginIn: 0.35,
    overlapIn: 0.25,
    autoRotate: false,
  });
  assert.equal(plan.paper.orientation, 'portrait');
  assert.equal(plan.tiling.isMultiSheet, true);
  assert.equal(plan.tiling.cols, 2);
  assert.equal(plan.tiling.rows, 2);
  assert.equal(plan.tiling.totalSheets, 4);
  assert.equal(plan.tiles[0].label, 'R1C1');
  assert.equal(plan.tiles[0].seams.right, true);
  assert.equal(plan.tiles[0].seams.bottom, true);
  assert.equal(plan.tiles[0].seams.overlapPt, 18);
  assert.equal(plan.tiles[3].label, 'R2C2');
  assert.equal(plan.tiles[3].seams.left, true);
  assert.equal(plan.tiles[3].seams.top, true);
});

test('ISO A4 centimeter input computes exact millimeter-derived dimensions', () => {
  const plan = computePrintPlan({ widthCm: 15, heightCm: 20, paper: 'a4' });
  assert.equal(plan.paper.id, 'a4');
  assert.equal(plan.tiling.totalSheets, 1);
  assert.ok(Math.abs(plan.paper.widthPt - 595.28) < 0.05);
  assert.ok(Math.abs(plan.paper.heightPt - 841.89) < 0.05);
});

test('assessResolution flags undersampled images vs 203 DPI and 300 DPI printers', () => {
  const low = assessResolution({ widthIn: 6, heightIn: 8, pxWidth: 600, pxHeight: 800 });
  assert.equal(low.effectivePpi, 100);
  assert.equal(low.grade, 'undersampled-blur');
  assert.equal(low.printers.find((p) => p.id === 'phomemo-m08f').status, 'upscale-needed');

  const mid = assessResolution({ widthIn: 5, heightIn: 5, pxWidth: 1100, pxHeight: 1100 });
  assert.equal(mid.effectivePpi, 220);
  assert.equal(mid.grade, 'thermal-203-ready');
  assert.equal(mid.printers.find((p) => p.id === 'phomemo-m08f').status, 'ready');
  assert.equal(mid.printers.find((p) => p.id === 'brother-pj').status, 'soft-edges');
});

test('rejects invalid dimensions, unsupported paper, and excessive overlap', () => {
  assert.throws(() => computePrintPlan({ widthIn: -1, heightIn: 4 }), RangeError);
  assert.throws(() => computePrintPlan({ widthIn: 40, heightIn: 4 }), RangeError);
  assert.throws(() => computePrintPlan({ widthIn: 4, heightIn: 4, paper: 'tabloid' }), RangeError);
  assert.throws(() => computePrintPlan({ widthIn: 4, heightIn: 4, marginIn: 3 }), RangeError);
});

test('generateCalibrationRulerPdf emits valid PDF 1.4 with byte-exact xref and 72 pt/in rulers', () => {
  const plan = computePrintPlan({ widthIn: 11, heightIn: 15, paper: 'letter' });
  const bytes = generateCalibrationRulerPdf(plan);
  assert.ok(bytes instanceof Uint8Array);
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.endsWith('%%EOF\n'));
  assert.match(text, /\/MediaBox \[0 0 612\.00 792\.00\]/);
  assert.match(text, /\/Count 4/);
  assert.match(text, /72\.00 pt\/in/);
  assert.match(text, /5\.0 cm = 141\.73 pt/);

  // Verify startxref points directly to "xref\n"
  const startxrefMatch = text.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startxrefMatch);
  const xrefPos = Number(startxrefMatch[1]);
  assert.equal(text.slice(xrefPos, xrefPos + 5), 'xref\n');

  // Verify every object offset in xref points to "<id> 0 obj"
  const xrefEntries = [...text.slice(xrefPos).matchAll(/^(\d{10}) 00000 n $/gm)];
  assert.ok(xrefEntries.length >= 11);
  xrefEntries.forEach((m, idx) => {
    const offset = Number(m[1]);
    assert.ok(
      text.slice(offset, offset + 12).startsWith(`${idx + 1} 0 obj`),
      `Object ${idx + 1} offset mismatch at ${offset}`
    );
  });
});

test('CLI outputs valid JSON and writes a standalone 1:1 calibration PDF', () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'stencil-cal-'));
  try {
    const pdfFile = path.join(tmpDir, 'cal.pdf');
    const stdout = execFileSync(
      process.execPath,
      [cliPath, '--width-in', '4.5', '--height-in', '6.5', '--paper', 'a4', '--px-w', '1440', '--px-h', '2080', '--pdf', pdfFile, '--json'],
      { encoding: 'utf8' }
    );
    const parsed = JSON.parse(stdout);
    assert.equal(parsed.paper.id, 'a4');
    assert.equal(parsed.tiling.totalSheets, 1);
    assert.equal(parsed.resolution.effectivePpi, 320);
    assert.ok(parsed.pdfOutput.bytes > 1000);
    const saved = readFileSync(pdfFile);
    assert.equal(saved.byteLength, parsed.pdfOutput.bytes);
    assert.ok(saved.subarray(0, 8).toString('ascii').startsWith('%PDF-1.4'));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
