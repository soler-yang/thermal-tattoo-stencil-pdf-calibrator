#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { computePrintPlan } from '../src/calibrator.mjs';
import { generateCalibrationRulerPdf } from '../src/ruler-pdf.mjs';

const HELP = `thermal-tattoo-stencil-pdf-calibrator v1.0.0
Exact 72.0 pt/in (28.35 pt/cm) thermal tattoo stencil print geometry, 203/300 DPI checker,
multi-sheet tiling planner, and 1:1 printable calibration ruler PDF generator.

Usage:
  stencil-calibrator [options]

Options:
  --width-in <n>      Target stencil width in inches
  --height-in <n>     Target stencil height in inches (defaults to width)
  --width-cm <n>      Target stencil width in centimeters
  --height-cm <n>     Target stencil height in centimeters
  --paper <id>        Paper size: letter (default), legal (8.5x14 Spirit), a4
  --margin-in <n>     Printable page margin in inches (default: 0.35)
  --overlap-in <n>    Multi-sheet seam overlap in inches (default: 0.25)
  --px-w <n>          Source artwork width in pixels (enables 203/300 DPI check)
  --px-h <n>          Source artwork height in pixels
  --no-rotate         Keep portrait sheet orientation instead of minimizing sheets
  --pdf <file.pdf>    Write a 1:1 printable calibration ruler PDF to <file.pdf>
  --json              Print machine-readable JSON output
  -h, --help          Show this help text
  -v, --version       Show version

Interactive browser studio: https://tattoostencilonline.com/
`;

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') return { help: true };
    if (a === '-v' || a === '--version') return { version: true };
    if (a === '--json') {
      opts.json = true;
      continue;
    }
    if (a === '--no-rotate') {
      opts.autoRotate = false;
      continue;
    }
    const next = argv[++i];
    if (next === undefined) throw new Error(`Missing value for ${a}`);
    switch (a) {
      case '--width-in':
        opts.widthIn = Number(next);
        break;
      case '--height-in':
        opts.heightIn = Number(next);
        break;
      case '--width-cm':
        opts.widthCm = Number(next);
        break;
      case '--height-cm':
        opts.heightCm = Number(next);
        break;
      case '--paper':
        opts.paper = next;
        break;
      case '--margin-in':
        opts.marginIn = Number(next);
        break;
      case '--overlap-in':
        opts.overlapIn = Number(next);
        break;
      case '--px-w':
        opts.pxWidth = Number(next);
        break;
      case '--px-h':
        opts.pxHeight = Number(next);
        break;
      case '--pdf':
        opts.pdf = next;
        break;
      default:
        throw new Error(`Unknown flag: ${a}`);
    }
  }
  return opts;
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(HELP);
    process.exit(0);
  }
  if (args.version) {
    process.stdout.write('1.0.0\n');
    process.exit(0);
  }
  if (args.widthIn == null && args.heightIn == null && args.widthCm == null && args.heightCm == null) {
    args.widthIn = 4.5;
    args.heightIn = 6.0;
  }

  const plan = computePrintPlan(args);
  let pdfBytes = null;
  if (args.pdf) {
    const outPath = path.resolve(args.pdf);
    const bytes = generateCalibrationRulerPdf(plan);
    writeFileSync(outPath, bytes);
    pdfBytes = bytes.byteLength;
  }

  if (args.json) {
    process.stdout.write(
      JSON.stringify({ ...plan, ...(pdfBytes !== null ? { pdfOutput: { path: args.pdf, bytes: pdfBytes } } : {}) }, null, 2) + '\n'
    );
  } else {
    const lines = [
      `Design: ${plan.design.widthIn}" x ${plan.design.heightIn}" (${plan.design.widthCm} x ${plan.design.heightCm} cm | ${plan.design.widthPt} x ${plan.design.heightPt} pt)`,
      `Paper:  ${plan.paper.label} [${plan.paper.orientation}] (printable ${plan.paper.printableWidthIn}" x ${plan.paper.printableHeightIn}")`,
      `Tiling: ${plan.tiling.totalSheets} sheet(s) (${plan.tiling.cols} col x ${plan.tiling.rows} row${plan.tiling.isMultiSheet ? `, ${plan.tiling.overlapIn}" overlap` : ''})`,
    ];
    if (plan.resolution) {
      lines.push(`DPI:    ${plan.resolution.effectivePpi} PPI (${plan.resolution.grade})`);
      for (const p of plan.resolution.printers) {
        lines.push(`  - ${p.name}: ${p.status} (min ${p.minRecommendedPixels.width}x${p.minRecommendedPixels.height} px)`);
      }
    }
    if (pdfBytes !== null) {
      lines.push(`PDF:    Wrote 1:1 calibration ruler PDF to ${args.pdf} (${pdfBytes} bytes)`);
    }
    process.stdout.write(lines.join('\n') + '\n');
  }
} catch (err) {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
}
