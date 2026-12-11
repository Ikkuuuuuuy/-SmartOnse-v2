import ExcelJS from 'exceljs';

export interface FormalReportMeta {
  title: string;
  periodLabel: string;
  generatedAt: string;
  generatedBy: string;
  userRole: string;
  fileName: string;
}

const MAROON = 'FF9C2007';
const SOFT_ROSE = 'FFFEF2F2';
const SLATE_BG = 'FFF8FAFC';
const BORDER_GRAY = 'FFCBD5E1';
const DARK_TEXT = 'FF0F172A';
const MUTED_TEXT = 'FF475569';

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: BORDER_GRAY } },
  left: { style: 'thin', color: { argb: BORDER_GRAY } },
  bottom: { style: 'thin', color: { argb: BORDER_GRAY } },
  right: { style: 'thin', color: { argb: BORDER_GRAY } },
};

/**
 * Adds the official Barangay Onse header banner to a worksheet.
 */
function addOfficialBanner(
  ws: ExcelJS.Worksheet,
  colCount: number,
  meta: FormalReportMeta,
  subtitle?: string
): number {
  const safeCols = Math.max(colCount, 3);
  const generatedStr = new Date(meta.generatedAt).toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
  });

  const rows: Array<{ text: string; font: Partial<ExcelJS.Font>; fill?: string; height: number }> = [
    {
      text: 'REPUBLIC OF THE PHILIPPINES',
      font: { name: 'Calibri', size: 10, bold: true, color: { argb: MUTED_TEXT } },
      height: 18,
    },
    {
      text: 'CITY OF SAN JUAN, METRO MANILA  •  BARANGAY ONSE COUNCIL',
      font: { name: 'Calibri', size: 13, bold: true, color: { argb: MAROON } },
      height: 22,
    },
    {
      text: 'J.P. Rizal St., Barangay Onse, San Juan City  |  Tel: (02) 7744-0740  |  Email: onse.sanjuan@gmail.com',
      font: { name: 'Calibri', size: 9, color: { argb: MUTED_TEXT } },
      height: 16,
    },
    {
      text: subtitle ? `${meta.title.toUpperCase()} — ${subtitle.toUpperCase()}` : meta.title.toUpperCase(),
      font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
      fill: MAROON,
      height: 24,
    },
    {
      text: `Reporting Scope: ${meta.periodLabel}    |    Generated: ${generatedStr}    |    Prepared By: ${meta.generatedBy} (${meta.userRole})`,
      font: { name: 'Calibri', size: 9, bold: true, color: { argb: DARK_TEXT } },
      fill: SLATE_BG,
      height: 20,
    },
  ];

  rows.forEach((cfg, idx) => {
    const rNum = idx + 1;
    const row = ws.getRow(rNum);
    row.getCell(1).value = cfg.text;
    ws.mergeCells(rNum, 1, rNum, safeCols);
    const cell = row.getCell(1);
    cell.font = cfg.font;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    if (cfg.fill) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cfg.fill } };
    }
    if (idx === 4) {
      cell.border = THIN_BORDER;
    }
    row.height = cfg.height;
  });

  ws.getRow(6).height = 10;
  return 7;
}

/**
 * Adds a section title banner row.
 */
function addSectionHeader(ws: ExcelJS.Worksheet, rowIdx: number, colCount: number, title: string): number {
  const row = ws.getRow(rowIdx);
  row.getCell(1).value = title;
  if (colCount > 1) {
    ws.mergeCells(rowIdx, 1, rowIdx, colCount);
  }
  const cell = row.getCell(1);
  cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: MAROON } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT_ROSE } };
  cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  cell.border = {
    top: { style: 'medium', color: { argb: MAROON } },
    bottom: { style: 'thin', color: { argb: MAROON } },
    left: { style: 'thin', color: { argb: BORDER_GRAY } },
    right: { style: 'thin', color: { argb: BORDER_GRAY } },
  };
  row.height = 22;
  return rowIdx + 1;
}

/**
 * Adds a styled table (header + data rows) and returns the next available row index.
 */
function addStyledTable(
  ws: ExcelJS.Worksheet,
  startRow: number,
  headers: string[],
  dataRows: Array<Array<string | number>>,
  options?: {
    numericCols?: number[];
    currencyCols?: number[];
    freezeHeader?: boolean;
    autoFilter?: boolean;
    totalsRow?: Array<string | number>;
  }
): number {
  const numericSet = new Set(options?.numericCols || []);
  const currencySet = new Set(options?.currencyCols || []);

  // Header row
  const headerRow = ws.getRow(startRow);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MAROON } };
    cell.alignment = {
      horizontal: numericSet.has(i) || currencySet.has(i) ? 'right' : 'left',
      vertical: 'middle',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: MAROON } },
      bottom: { style: 'medium', color: { argb: MAROON } },
      left: { style: 'thin', color: { argb: 'FFFFFFFF' } },
      right: { style: 'thin', color: { argb: 'FFFFFFFF' } },
    };
  });
  headerRow.height = 24;

  if (options?.freezeHeader) {
    ws.views = [{ state: 'frozen', ySplit: startRow }];
  }

  let r = startRow + 1;
  dataRows.forEach((rowVals, idx) => {
    const row = ws.getRow(r);
    const isEven = idx % 2 === 1;
    rowVals.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val ?? '';
      cell.font = { name: 'Calibri', size: 10, color: { argb: DARK_TEXT } };
      if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SLATE_BG } };
      }
      cell.border = THIN_BORDER;
      if (currencySet.has(colIdx) && typeof val === 'number') {
        cell.numFmt = '₱#,##0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (numericSet.has(colIdx) && typeof val === 'number') {
        cell.numFmt = '#,##0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
    });
    row.height = 19;
    r++;
  });

  if (options?.totalsRow) {
    const tRow = ws.getRow(r);
    options.totalsRow.forEach((val, colIdx) => {
      const cell = tRow.getCell(colIdx + 1);
      cell.value = val ?? '';
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: MAROON } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT_ROSE } };
      cell.border = {
        top: { style: 'medium', color: { argb: MAROON } },
        bottom: { style: 'double', color: { argb: MAROON } },
        left: { style: 'thin', color: { argb: BORDER_GRAY } },
        right: { style: 'thin', color: { argb: BORDER_GRAY } },
      };
      if (currencySet.has(colIdx) && typeof val === 'number') {
        cell.numFmt = '₱#,##0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (numericSet.has(colIdx) && typeof val === 'number') {
        cell.numFmt = '#,##0.##';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
    tRow.height = 22;
    r++;
  }

  if (options?.autoFilter && dataRows.length > 0) {
    ws.autoFilter = {
      from: { row: startRow, column: 1 },
      to: { row: startRow + dataRows.length, column: headers.length },
    };
  }

  return r + 1;
}

/**
 * Adds a formal 3-column signatory footer at the bottom of a summary sheet.
 */
function addSignatoryFooter(ws: ExcelJS.Worksheet, startRow: number): void {
  const row1 = ws.getRow(startRow + 1);
  row1.getCell(1).value = 'Prepared By:';
  row1.getCell(2).value = 'Attested By:';
  row1.getCell(3).value = 'Approved By:';
  [1, 2, 3].forEach((c) => {
    row1.getCell(c).font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: MUTED_TEXT } };
  });

  const row2 = ws.getRow(startRow + 3);
  row2.getCell(1).value = 'LEILA L. KANSEKO';
  row2.getCell(2).value = 'HON. DANILO FLORANO';
  row2.getCell(3).value = 'HON. ROBERTO B. ALBA';
  [1, 2, 3].forEach((c) => {
    row2.getCell(c).font = { name: 'Calibri', size: 10, bold: true, color: { argb: DARK_TEXT } };
    row2.getCell(c).border = { bottom: { style: 'thin', color: { argb: DARK_TEXT } } };
  });

  const row3 = ws.getRow(startRow + 4);
  row3.getCell(1).value = 'Barangay Secretary';
  row3.getCell(2).value = 'Committee on Rules';
  row3.getCell(3).value = 'Punong Barangay, Barangay Onse SJMM';
  [1, 2, 3].forEach((c) => {
    row3.getCell(c).font = { name: 'Calibri', size: 9, color: { argb: MUTED_TEXT } };
  });
}

/**
 * Auto-sizes every column in a worksheet based on content (excluding merged banner rows 1–5).
 */
function autoFitColumns(ws: ExcelJS.Worksheet, minWidth = 15, maxWidth = 42): void {
  const widths: number[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= 5) return;
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      if (cell.isMerged && cell.master !== cell) return;
      if (cell.isMerged) return;
      const text = String(cell.value ?? '');
      const len = text.length;
      if (!widths[colNumber - 1] || len > widths[colNumber - 1]) {
        widths[colNumber - 1] = len;
      }
    });
  });

  ws.columns.forEach((col, i) => {
    const w = widths[i] ?? minWidth;
    col.width = Math.min(maxWidth, Math.max(minWidth, w + 4));
  });
}

export interface ExcelSectionBlock {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  numericCols?: number[];
  currencyCols?: number[];
  totalsRow?: Array<string | number>;
}

export interface ExcelSheetSpec {
  name: string;
  subtitle?: string;
  sections: ExcelSectionBlock[];
  freezeHeader?: boolean;
  autoFilter?: boolean;
  includeSignatories?: boolean;
}

/**
 * Generates and downloads a formal, multi-sheet styled Excel (.xlsx) workbook.
 */
export async function downloadFormalExcelWorkbook(
  meta: FormalReportMeta,
  sheets: ExcelSheetSpec[]
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SmartOnse E-Governance System';
  wb.created = new Date();

  for (const spec of sheets) {
    const safeName = spec.name.replace(/[:\\/?*\[\]]/g, '').slice(0, 31) || 'Report';
    const ws = wb.addWorksheet(safeName, {
      pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    const maxCols = Math.max(3, ...spec.sections.map((s) => s.headers.length));
    let nextRow = addOfficialBanner(ws, maxCols, meta, spec.subtitle);

    for (const sec of spec.sections) {
      if (sec.title) {
        nextRow = addSectionHeader(ws, nextRow, Math.max(sec.headers.length, 3), sec.title);
      }
      nextRow = addStyledTable(ws, nextRow, sec.headers, sec.rows, {
        numericCols: sec.numericCols,
        currencyCols: sec.currencyCols,
        totalsRow: sec.totalsRow,
        freezeHeader: spec.freezeHeader,
        autoFilter: spec.autoFilter,
      });
    }

    if (spec.includeSignatories) {
      addSignatoryFooter(ws, nextRow);
    }

    autoFitColumns(ws);
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = meta.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
