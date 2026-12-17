function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeFilename(name) {
  return String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function cellText(row, col) {
  const raw = typeof col.value === 'function' ? col.value(row) : row[col.key];
  if (raw === null || raw === undefined) return '';
  return String(raw);
}

export function exportCSV(filename, columns, rows) {
  const escape = (value) => {
    const s = String(value ?? '');
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => escape(c.header)).join(';')];
  for (const row of rows) lines.push(columns.map((c) => escape(cellText(row, c))).join(';'));
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `${safeFilename(filename)}.csv`);
}

export async function exportExcel(filename, sheetName, columns, rows) {
  const XLSX = await import('xlsx');
  const data = [columns.map((c) => c.header), ...rows.map((row) => columns.map((c) => cellText(row, c)))];
  const worksheet = XLSX.utils.aoa_to_sheet(data);
  worksheet['!cols'] = columns.map((c) => ({ wch: Math.min(48, Math.max(12, String(c.header).length + 4, c.width || 0)) }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, String(sheetName || 'Rapport').slice(0, 31));
  XLSX.writeFile(workbook, `${safeFilename(filename)}.xlsx`);
}

export async function exportPDF({ filename, title, subtitle, company, summary = [], columns, rows, orientation = 'landscape' }) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  // Header band
  doc.setFillColor(12, 25, 56);
  doc.rect(0, 0, pageWidth, 32, 'F');
  doc.setFillColor(47, 107, 255);
  doc.roundedRect(margin, 9, 11, 11, 3, 3, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.7);
  doc.line(margin + 2.5, 12.5, margin + 5.5, 15.5);
  doc.line(margin + 5.5, 15.5, margin + 8.5, 12.5);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('StockPilot', margin + 15, 16.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(180, 198, 240);
  doc.text(company?.name || 'Rapport de stock', pageWidth - margin, 13, { align: 'right' });
  if (company?.address) doc.text(String(company.address).slice(0, 70), pageWidth - margin, 18, { align: 'right' });
  doc.text(`Généré le ${new Date().toLocaleString('fr-FR')}`, pageWidth - margin, 23, { align: 'right' });

  doc.setTextColor(17, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, margin, 45);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(subtitle, margin, 51.5);
  }

  let cursorY = subtitle ? 57 : 52;
  if (summary.length) {
    const colWidth = (pageWidth - margin * 2) / Math.min(summary.length, 5);
    summary.slice(0, 5).forEach((item, i) => {
      const x = margin + i * colWidth;
      doc.setFillColor(244, 246, 251);
      doc.roundedRect(x, cursorY, colWidth - 3, 17, 2.5, 2.5, 'F');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(String(item.label).toUpperCase(), x + 3, cursorY + 5.7);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(12, 25, 56);
      doc.text(String(item.value), x + 3, cursorY + 12.7);
    });
    cursorY += 23;
  }

  autoTable(doc, {
    startY: cursorY,
    head: [columns.map((c) => c.header)],
    body: rows.map((row) => columns.map((c) => cellText(row, c))),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.6,
      cellPadding: 2.4,
      textColor: [31, 41, 55],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [12, 25, 56],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
      minCellHeight: 8,
    },
    alternateRowStyles: { fillColor: [247, 249, 253] },
    columnStyles: Object.fromEntries(
      columns.map((c, i) => [i, { halign: c.align || 'left', cellWidth: c.pdfWidth || 'auto' }]),
    ),
    margin: { left: margin, right: margin, top: 14, bottom: 16 },
    didDrawPage: () => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text("StockPilot — document généré automatiquement. Données de démonstration fictives.", margin, pageHeight - 8);
    },
  });

  const pages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Page ${i} / ${pages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }
  doc.save(`${safeFilename(filename)}.pdf`);
}
