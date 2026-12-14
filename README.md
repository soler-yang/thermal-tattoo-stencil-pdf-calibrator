# thermal-tattoo-stencil-pdf-calibrator

Zero-dependency JavaScript CLI and ES module for **1:1 thermal tattoo stencil print calibration** in native PostScript coordinates (**`72.0 pt/in`** / **`28.3465 pt/cm`**).

Calculates exact physical print dimensions, checks source pixel PPI against **Phomemo M08F (`203 DPI`)** and **Brother PocketJet (`300 DPI`)** thermal printers, plans multi-sheet sleeve tiling across **US Letter**, **Spirit Thermal Carrier Legal (`8.5" x 14"`)**, and **ISO A4** with **`0.25"` seam overlap + corner registration crosshairs**, and emits a standalone **1:1 printable calibration ruler PDF (`PDF 1.4`)** to catch OS/browser *"Fit to Page"* scaling drift before burning hectograph carbon paper.

> **Live interactive demo (zero install)**: **[soler-yang.github.io/thermal-tattoo-stencil-pdf-calibrator](https://soler-yang.github.io/thermal-tattoo-stencil-pdf-calibrator/)**
>
> Looking for a full zero-upload browser studio? Try **[Tattoo Stencil Online](https://tattoostencilonline.com/)** (watermark-free PNG & 1:1 calibrated thermal PDF export with no signup), the **[1:1 Tattoo Stencil Size Calculator](https://tattoostencilonline.com/tattoo-stencil-size-calculator)**, **[124 Printable Tattoo Flash Stencils](https://tattoostencilonline.com/printable-tattoo-stencils)**, **[36-Font Tattoo Lettering Stencil Generator](https://tattoostencilonline.com/tattoo-lettering-stencil-generator)**, or **[100% Local Virtual Skin Try-On](https://tattoostencilonline.com/tattoo-try-on)**. For thermal hardware & paper workflows, see the **[Best Tattoo Stencil Printer & Paper Guide](https://tattoostencilonline.com/guides/best-tattoo-stencil-printer-and-paper)** and **[How to Use Tattoo Stencil Paper](https://tattoostencilonline.com/guides/how-to-use-tattoo-stencil-paper)**.

---

## Why 72.0 pt/in Matters for Thermal Stencils

Browser print dialogs and mobile print sheets frequently apply `94%–97%` *"Fit to Printable Area"* scaling by default, shrinking a 6.0" forearm stencil by nearly a quarter-inch. Embedding native PostScript user-space dimensions (`72.0 pt = 1.00 in`, `141.73 pt = 5.0 cm`) along with physical verification bars lets you place a ruler directly on the printed test sheet and verify `1:1` scale immediately.

### Supported Paper Formats

| Paper ID | Physical Dimensions | PostScript MediaBox (`pt`) | Default Printable Area (`0.35"` margin) |
| --- | --- | --- | --- |
| `letter` | `8.5" x 11.0"` | `612.00 x 792.00 pt` | `7.80" x 10.30"` |
| `legal` | `8.5" x 14.0"` (Spirit Thermal Carrier) | `612.00 x 1008.00 pt` | `7.80" x 13.30"` |
| `a4` | `210 x 297 mm` (`8.27" x 11.69"`) | `595.28 x 841.89 pt` | `7.57" x 10.99"` |

### Thermal Printer Hardware Profiles

| Profile ID | Hardware Class | Native DPI | Crisp Source Target |
| --- | --- | ---: | ---: |
| `phomemo-m08f` | Phomemo M08F / MT800 / Portable Thermal | `203 DPI` | `>= 203–250 PPI` |
| `brother-pj` | Brother PocketJet PJ-773 / PJ-883 | `300 DPI` | `>= 300 PPI` |
| `ecotank-inkjet` | Epson EcoTank / Stencil Inkjet | `300+ DPI` | `>= 300 PPI` |

---

## Quick Start (Zero Dependencies, Node >= 18)

### CLI Usage

```bash
# 1. Check a 4.5" x 6.5" forearm stencil on US Letter and verify 203/300 DPI readiness
node ./bin/cli.mjs --width-in 4.5 --height-in 6.5 --paper letter --px-w 1440 --px-h 2080

# 2. Plan a 11" x 18" full-sleeve multi-sheet layout on Spirit 8.5" x 14" carrier
#    and generate a 3-page landscape (or 4-page portrait with --no-rotate) 1:1 calibration PDF with 0.25" overlap guides
node ./bin/cli.mjs --width-in 11 --height-in 18 --paper legal --overlap-in 0.25 --pdf sleeve-calibration.pdf

# 3. Metric ISO A4 JSON report
node ./bin/cli.mjs --width-cm 15 --height-cm 20 --paper a4 --json
```

### JavaScript / ESM API

```js
import { writeFileSync } from 'node:fs';
import { computePrintPlan, generateCalibrationRulerPdf } from './src/index.mjs';

const plan = computePrintPlan({
  widthIn: 4.5,
  heightIn: 6.0,
  paper: 'letter',
  marginIn: 0.35,
  overlapIn: 0.25,
  pxWidth: 1440,
  pxHeight: 1920,
});

console.log(plan.tiling);      // { cols: 1, rows: 1, totalSheets: 1, overlapIn: 0, isMultiSheet: false }
console.log(plan.resolution);  // effectivePpi: 320, grade: 'fine-line-crisp'

const pdfBytes = generateCalibrationRulerPdf(plan);
writeFileSync('calibration-sheet.pdf', pdfBytes);
```

---

## Printing Verification Checklist

1. Open the generated PDF in Preview, Adobe Acrobat, or Chrome PDF Viewer.
2. Select **Scale: 100% / Actual Size** (never *Fit to Page* or *Shrink to Fit*).
3. Measure the printed **`1.00"` / `4.00"` Imperial bar** and **`5.0 cm` / `10.0 cm` Metric bar** with a physical ruler.
4. For multi-sheet sleeves, align the dashed `0.25"` overlap line and corner registration crosshairs before taping carrier sheets together.

---

## Running Tests

```bash
npm test
```

All tests use Node's built-in `node:test` runner with zero external packages.

## License

[MIT](./LICENSE)
