/** Client-side document export: CSV (Excel), PDF and Word, from the rows already on screen. */
export type ExportFormat = 'excel' | 'pdf' | 'word';

export interface ExportSpec {
  filename: string; // without extension
  title: string; // heading in PDF / Word
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  numeric?: number[]; // column indexes to right-align
}

const COMPANY = 'KSAMJG TECHNOLOGIES PRIVATE LIMITED';
const DEV_TEXT = 'Software developed by';
const DEV_NAME = 'VidhaiNilam';
const DEV_URL = 'https://vidhainilam.com';

/** VidhaiNilam logo (SVG, 300×64) rendered to PNG once for PDF / Word / Excel footers. */
let devLogo: Promise<{ dataUrl: string; bytes: Uint8Array } | null> | null = null;
function vidhaiLogo() {
  return (devLogo ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 600;
      c.height = 128;
      c.getContext('2d')!.drawImage(img, 0, 0, 600, 128);
      const dataUrl = c.toDataURL('image/png');
      const bin = atob(dataUrl.split(',')[1]);
      resolve({ dataUrl, bytes: Uint8Array.from(bin, (ch) => ch.charCodeAt(0)) });
    };
    img.onerror = () => resolve(null);
    img.src = '/vidhainilam-logo.svg';
  }));
}

/** Company logo (white-background PNG) for the centred document heading. */
let coLogo: Promise<{ dataUrl: string; bytes: Uint8Array } | null> | null = null;
function companyLogo() {
  return (coLogo ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 160, 160);
      g.drawImage(img, 0, 0, 160, 160);
      const dataUrl = c.toDataURL('image/png');
      const bin = atob(dataUrl.split(',')[1]);
      resolve({ dataUrl, bytes: Uint8Array.from(bin, (ch) => ch.charCodeAt(0)) });
    };
    img.onerror = () => resolve(null);
    img.src = '/logo.png';
  }));
}

function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function exportDoc(fmt: ExportFormat, spec: ExportSpec) {
  if (fmt === 'excel') return exportXlsx(spec);
  if (fmt === 'pdf') return exportPdf(spec);
  return exportWord(spec);
}

/** Real .xlsx: [logo] company name bold + centred, bold headings, plain (no background colours). */
async function exportXlsx(s: ExportSpec) {
  const [ExcelJS, logo] = await Promise.all([
    import('exceljs').then((m) => m.default),
    companyLogo(),
  ]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1', {
    views: [{ state: 'frozen', ySplit: 5, xSplit: s.headers.length > 15 ? 2 : 0 }],
  });
  const n = s.headers.length;
  // Column widths first – needed to place the logo just before the centred company name.
  const widths = s.headers.map((h, i) =>
    Math.min(
      40,
      Math.max(6, Math.max(h.length, ...s.rows.map((r) => String(r[i] ?? '').length)) + 2),
    ),
  );
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  const banner = (row: number, text: string, font: any, h = 22) => {
    ws.mergeCells(row, 1, row, n);
    const c = ws.getCell(row, 1);
    c.value = text;
    c.font = font;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(row).height = h;
  };
  banner(1, COMPANY, { bold: true, size: 16 }, 34);
  banner(2, s.title, { bold: true, size: 12 });
  if (s.subtitle) banner(3, s.subtitle, { size: 10 }, 18);
  const thin = { style: 'thin', color: { argb: 'FF000000' } } as const;
  for (const r of s.subtitle ? [1, 2, 3] : [1, 2])
    ws.getCell(r, 1).border = { top: thin, left: thin, bottom: thin, right: thin };
  if (logo) {
    const px = widths.map((w) => Math.round(w * 7 + 5));
    const total = px.reduce((x, y) => x + y, 0);
    const textW = COMPANY.length * 11.5; // ≈ 16pt bold
    let x = Math.max(2, total / 2 - textW / 2 - 40 - 36); // logo, then ≈ 6 spaces, then the name
    let col = 0;
    while (col < px.length - 1 && x >= px[col]) {
      x -= px[col];
      col++;
    }
    const id = wb.addImage({ base64: logo.dataUrl, extension: 'png' });
    ws.addImage(id, { tl: { col: col + x / px[col], row: 0.08 }, ext: { width: 40, height: 40 } });
  }
  const num = new Set(s.numeric ?? []);
  const border = { style: 'thin', color: { argb: 'FF000000' } } as const;
  const all = { top: border, left: border, bottom: border, right: border };
  const head = ws.getRow(5);
  s.headers.forEach((h, i) => {
    const c = head.getCell(i + 1);
    c.value = h;
    c.font = { bold: true };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = all;
  });
  head.height = s.headers.length > 15 ? 32 : 22;
  s.rows.forEach((r, ri) => {
    const row = ws.getRow(6 + ri);
    r.forEach((v, i) => {
      const c = row.getCell(i + 1);
      c.value = v as any;
      c.border = all;
      const t = String(v);
      c.alignment = { horizontal: num.has(i) ? 'right' : t.length <= 2 ? 'center' : 'left' };
      if (t === 'P' || t === 'AB') c.font = { bold: true };
    });
  });
  const end = 6 + s.rows.length + 1;
  ws.mergeCells(end, 1, end, n);
  const f = ws.getCell(end, 1);
  f.value = { text: `${DEV_TEXT} ${DEV_NAME} (vidhainilam.com)`, hyperlink: DEV_URL };
  f.font = { italic: true, size: 9, underline: true };
  f.alignment = { horizontal: 'right' };
  ws.headerFooter.oddFooter = `&R${DEV_TEXT} ${DEV_NAME} (vidhainilam.com)`;
  const buf = await wb.xlsx.writeBuffer();
  save(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${s.filename}.xlsx`,
  );
}

export function exportCsv(s: ExportSpec) {
  const esc = (v: string | number) => {
    const t = String(v ?? '');
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const head = [[COMPANY], [s.title], ...(s.subtitle ? [[s.subtitle]] : []), []];
  const body = [...head, s.headers, ...s.rows].map((r) => r.map(esc).join(',')).join('\r\n');
  save(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }), `${s.filename}.csv`); // BOM → Excel reads UTF-8
}

async function exportPdf(s: ExportSpec) {
  const [{ jsPDF }, { autoTable }, logo, co] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    vidhaiLogo(),
    companyLogo(),
  ]);
  const wide = s.headers.length > 15;
  const doc = new jsPDF({
    orientation: s.headers.length > 6 ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pw = doc.internal.pageSize.getWidth(),
    cx = pw / 2,
    L = 40,
    W = pw - 80;
  doc.setDrawColor(0);
  doc.setLineWidth(0.5);
  doc.setTextColor(0);
  let y = 24;
  // Row 1: [logo] + 6 spaces + COMPANY NAME, centred as one group, in a bordered box
  doc.rect(L, y, W, 40);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  const tw = doc.getTextWidth(COMPANY),
    lg = co ? 28 : 0,
    gap = co ? doc.getTextWidth('      ') : 0;
  const x0 = cx - (lg + gap + tw) / 2;
  if (co) doc.addImage(co.dataUrl, 'PNG', x0, y + 6, lg, lg);
  doc.text(COMPANY, x0 + lg + gap, y + 25);
  y += 40;
  // Row 2: report title
  doc.rect(L, y, W, 22);
  doc.setFontSize(11);
  doc.text(s.title, cx, y + 15, { align: 'center' });
  y += 22;
  // Row 3: summary line
  doc.setFont('helvetica', 'normal');
  if (s.subtitle) {
    doc.rect(L, y, W, 18);
    doc.setFontSize(9);
    doc.text(s.subtitle.replace(/₹\s?/g, 'Rs. '), cx, y + 12, { align: 'center' });
    y += 18;
  }
  // Standard PDF fonts have no ₹ glyph → write "Rs."
  const rows = s.rows.map((r) => r.map((v) => String(v ?? '').replace(/₹\s?/g, 'Rs. ')));
  const align: Record<number, { halign: 'right' }> = {};
  (s.numeric ?? []).forEach((i) => (align[i] = { halign: 'right' }));
  autoTable(doc, {
    head: [s.headers],
    body: rows,
    startY: y,
    theme: 'grid',
    tableWidth: W,
    styles: wide
      ? { fontSize: 6, cellPadding: 2, halign: 'center' }
      : { fontSize: 9, cellPadding: 5 },
    headStyles: {
      fillColor: false as any,
      textColor: 0,
      fontStyle: 'bold',
      halign: 'center',
      lineColor: 0,
      lineWidth: 0.5,
    },
    bodyStyles: { fillColor: false as any, textColor: 0, lineColor: 0, lineWidth: 0.5 },
    columnStyles: align,
    margin: { left: L, right: L, bottom: 46 },
    didDrawPage: () => {
      const h = doc.internal.pageSize.getHeight(),
        w = doc.internal.pageSize.getWidth();
      doc.setDrawColor(226, 232, 240);
      doc.line(40, h - 36, w - 40, h - 36);
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Generated ${new Date().toLocaleString('en-IN')}`, 40, h - 20);
      // "Software developed by [logo] VidhaiNilam (vidhainilam.com)" – whole line is a link
      const tail = `(vidhainilam.com)`;
      const logoW = 56,
        logoH = 12;
      const t1 = doc.getTextWidth(DEV_TEXT + ' '),
        t2 = doc.getTextWidth(' ' + tail);
      let x = w - 40 - (t1 + logoW + t2);
      doc.text(DEV_TEXT + ' ', x, h - 20);
      if (logo) doc.addImage(logo.dataUrl, 'PNG', x + t1, h - 29, logoW, logoH);
      else doc.text(DEV_NAME, x + t1, h - 20);
      doc.setTextColor(0);
      doc.text(' ' + tail, x + t1 + logoW, h - 20);
      doc.link(x, h - 30, t1 + logoW + t2, 14, { url: DEV_URL });
      doc.setTextColor(0);
    },
  });
  doc.save(`${s.filename}.pdf`);
}

async function exportWord(s: ExportSpec) {
  const [d, logo, co] = await Promise.all([import('docx'), vidhaiLogo(), companyLogo()]);
  const footer = new d.Footer({
    children: [
      new d.Paragraph({
        alignment: d.AlignmentType.RIGHT,
        children: [
          new d.TextRun({ text: DEV_TEXT + ' ', size: 16, color: '64748B' }),
          ...(logo
            ? [
                new d.ImageRun({
                  type: 'png',
                  data: logo.bytes,
                  transformation: { width: 75, height: 16 },
                }),
              ]
            : [new d.TextRun({ text: DEV_NAME, size: 16, bold: true })]),
          new d.TextRun({ text: ' ', size: 16 }),
          new d.ExternalHyperlink({
            link: DEV_URL,
            children: [new d.TextRun({ text: '(vidhainilam.com)', size: 16, underline: {} })],
          }),
        ],
      }),
    ],
  });
  const sz = s.headers.length > 15 ? 12 : 18;
  const cell = (text: string, head = false, right = false) =>
    new d.TableCell({
      children: [
        new d.Paragraph({
          alignment: right ? d.AlignmentType.RIGHT : d.AlignmentType.LEFT,
          children: [new d.TextRun({ text, bold: head, size: sz })],
        }),
      ],
      margins:
        sz < 18
          ? { top: 30, bottom: 30, left: 30, right: 30 }
          : { top: 60, bottom: 60, left: 80, right: 80 },
    });
  const num = new Set(s.numeric ?? []);
  const table = new d.Table({
    width: { size: 100, type: d.WidthType.PERCENTAGE },
    rows: [
      new d.TableRow({
        tableHeader: true,
        children: s.headers.map((h, i) => cell(h, true, false)),
      }),
      ...s.rows.map(
        (r) =>
          new d.TableRow({ children: r.map((v, i) => cell(String(v ?? ''), false, num.has(i))) }),
      ),
    ],
  });
  const doc = new d.Document({
    sections: [
      {
        footers: { default: footer },
        properties: {
          page: {
            size: {
              orientation:
                s.headers.length > 6 ? d.PageOrientation.LANDSCAPE : d.PageOrientation.PORTRAIT,
            },
          },
        },
        children: [
          new d.Paragraph({
            alignment: d.AlignmentType.CENTER,
            children: [
              ...(co
                ? [
                    new d.ImageRun({
                      type: 'png',
                      data: co.bytes,
                      transformation: { width: 34, height: 34 },
                    }),
                    new d.TextRun({ text: '      ', size: 30 }),
                  ]
                : []),
              new d.TextRun({ text: COMPANY, bold: true, size: 30 }),
            ],
          }),
          new d.Paragraph({
            alignment: d.AlignmentType.CENTER,
            children: [new d.TextRun({ text: s.title, bold: true, size: 24 })],
          }),
          ...(s.subtitle
            ? [
                new d.Paragraph({
                  alignment: d.AlignmentType.CENTER,
                  children: [new d.TextRun({ text: s.subtitle, size: 18 })],
                }),
              ]
            : []),
          new d.Paragraph(''),
          table,
        ],
      },
    ],
  });
  save(await d.Packer.toBlob(doc), `${s.filename}.docx`);
}
