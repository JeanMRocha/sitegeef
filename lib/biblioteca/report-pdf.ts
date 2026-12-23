import PDFDocument from 'pdfkit';

export const MAX_REPORT_PDF_ROWS = 10_000;
const MAX_REPORT_PDF_BYTES = 25 * 1024 * 1024;

export class BibliotecaReportPdfLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BibliotecaReportPdfLimitError';
  }
}

export type BibliotecaReportPdfSection = {
  title: string;
  columns: string[];
  rows: Array<Array<string | number | null | undefined>>;
};

function cleanPdfText(value: string | number | null | undefined) {
  return String(value ?? '—').normalize('NFC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[^\u0020-\u007E\u00A0-\u00FF\u20AC\u2013\u2014\u2018\u2019\u201C\u201D\u2022]/g, '?')
    .replace(/\s+/g, ' ').trim().slice(0, 500) || '—';
}

export async function createBibliotecaReportPdf(input: {
  generatedAt: string;
  filters: string[];
  sections: BibliotecaReportPdfSection[];
}) {
  const rowCount = input.sections.reduce((total, section) => total + section.rows.length, 0);
  if (rowCount > MAX_REPORT_PDF_ROWS) {
    throw new BibliotecaReportPdfLimitError(`O PDF aceita até ${MAX_REPORT_PDF_ROWS.toLocaleString('pt-BR')} linhas.`);
  }

  const document = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 34,
    bufferPages: true,
    compress: true,
    info: {
      Title: 'Relatório da Biblioteca GEEF',
      Author: 'GEEF',
      Subject: 'Relatório de acervo, circulação e indicadores da Biblioteca',
      CreationDate: new Date(),
    },
  });

  const margins = document.page.margins;
  const usableWidth = document.page.width - margins.left - margins.right;
  const bottom = document.page.height - margins.bottom - 26;

  const drawTableHeader = (columns: string[]) => {
    const width = usableWidth / Math.max(1, columns.length);
    const y = document.y;
    document.save().fillColor('#eaf4df').rect(margins.left, y - 3, usableWidth, 22).fill().restore();
    document.font('Helvetica-Bold').fontSize(8).fillColor('#17311f');
    columns.forEach((column, index) => document.text(cleanPdfText(column), margins.left + index * width + 5, y, { width: width - 10, height: 16, lineBreak: false, ellipsis: true }));
    document.y = y + 24;
  };

  const addSection = (section: BibliotecaReportPdfSection) => {
    if (document.y > bottom - 38) document.addPage();
    document.moveDown(0.55).font('Helvetica-Bold').fontSize(12).fillColor('#17311f').text(cleanPdfText(section.title), margins.left, document.y, { width: usableWidth });
    document.moveDown(0.45);
    if (!section.columns.length) return;
    const columns = section.columns.slice(0, 8);
    const width = usableWidth / columns.length;
    drawTableHeader(columns);
    document.font('Helvetica').fontSize(8).fillColor('#18231b');
    for (const row of section.rows) {
      const values = columns.map((_, index) => cleanPdfText(row[index]));
      const heights = values.map((value) => document.heightOfString(value, { width: width - 10, lineGap: 1 }));
      const rowHeight = Math.max(17, ...heights) + 5;
      if (document.y + rowHeight > bottom) {
        document.addPage();
        drawTableHeader(columns);
        document.font('Helvetica').fontSize(8).fillColor('#18231b');
      }
      const y = document.y;
      values.forEach((value, index) => document.text(value, margins.left + index * width + 5, y + 2, { width: width - 10, height: rowHeight - 2, lineGap: 1 }));
      document.moveTo(margins.left, y + rowHeight).lineTo(margins.left + usableWidth, y + rowHeight).lineWidth(0.35).strokeColor('#cbd9c4').stroke();
      document.y = y + rowHeight;
    }
    document.moveDown(0.4);
  };

  const chunks: Buffer[] = [];
  let byteCount = 0;
  return await new Promise<Buffer>((resolve, reject) => {
    let settled = false;
    document.on('data', (chunk: Buffer) => {
      byteCount += chunk.length;
      if (byteCount > MAX_REPORT_PDF_BYTES) {
        settled = true;
        reject(new BibliotecaReportPdfLimitError('O PDF excedeu o limite de 25 MB. Reduza o período ou os conjuntos selecionados.'));
        document.destroy();
        return;
      }
      chunks.push(chunk);
    });
    document.on('error', (error) => {
      if (!settled) reject(error);
    });
    document.on('end', () => {
      if (settled) return;
      resolve(Buffer.concat(chunks));
    });

    document.font('Helvetica-Bold').fontSize(20).fillColor('#17311f').text('Relatório da Biblioteca GEEF', margins.left, margins.top, { width: usableWidth });
    document.moveDown(0.35).font('Helvetica').fontSize(8).fillColor('#536259').text(`Gerado em ${cleanPdfText(input.generatedAt)}`, { width: usableWidth });
    for (const filter of input.filters) document.text(cleanPdfText(filter), { width: usableWidth });
    document.moveDown(0.35).strokeColor('#8a005a').lineWidth(1.2).moveTo(margins.left, document.y).lineTo(margins.left + usableWidth, document.y).stroke();
    document.moveDown(0.55);
    for (const section of input.sections) addSection(section);
    const pages = document.bufferedPageRange();
    for (let index = pages.start; index < pages.start + pages.count; index += 1) {
      document.switchToPage(index);
      document.font('Helvetica').fontSize(7).fillColor('#536259').text(
        `GEEF · Biblioteca · ${index + 1}/${pages.count}`,
        margins.left,
        document.page.height - margins.bottom + 7,
        { width: usableWidth, align: 'right', lineBreak: false },
      );
    }
    document.end();
  });
}
