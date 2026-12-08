import { jsPDF } from 'jspdf';

const width = 595, height = 842, margin = 55, lineHeight = 19;
const bodySize = 12;

export function journalPdf(day: string, note: string): Uint8Array<ArrayBuffer> {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  pdf.setProperties({ title: 'Daybook · ' + day, subject: 'Daily notes' });
  const canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d')!;
  const measure = (text: string) => {
    ctx.font = bodySize + 'px Arial, sans-serif';
    return ctx.measureText(text).width;
  };
  const safeLineWidth = width - margin * 2 - 15;
  const rows = note.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n').flatMap(paragraph => {
    const wrapped: string[] = [];
    let line = '';
    for (const word of paragraph.match(/\S+\s*|\s+/gu) ?? []) {
      if (line && measure(line + word.trimEnd()) > safeLineWidth) { wrapped.push(line.trimEnd()); line = ''; }
      if (measure(word.trimEnd()) > safeLineWidth) {
        const units = typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter().segment(word), part => part.segment) : Array.from(word);
        for (const unit of units) {
          if (line && measure(line + unit) > safeLineWidth) { wrapped.push(line); line = ''; }
          line += unit;
        }
      } else line += word;
    }
    return [...wrapped, line.trimEnd()];
  });

  function header(page: number) {
    pdf.setFillColor('#e96a48').roundedRect(margin, 49, 31, 6, 3, 3, 'F');
    pdf.setTextColor('#351c1c').setFont('helvetica', 'bold').setFontSize(30);
    pdf.text(page === 1 ? 'Daily notes' : 'Daily notes, continued', margin, 95);
    pdf.setTextColor('#785957').setFont('helvetica', 'normal').setFontSize(11);
    pdf.text('DAYBOOK   /   ' + day, margin, 117);
    pdf.text(String(page), width - margin, height - 41, { align: 'right' });
    pdf.setTextColor('#351c1c').setFontSize(bodySize);
  }
  let page = 1, y = 149;
  header(page);
  for (const line of rows) {
    if (y > height - 68) { pdf.addPage(); header(++page); y = 149; }
    if (/^[\x20-\x7e\xa0-\xff]*$/.test(line)) pdf.text(line, margin, y);
    else {
      const lineWidth = Math.ceil(measure(line)) + 4;
      canvas.width = Math.max(4, lineWidth * 3);
      canvas.height = 25 * 3;
      ctx = canvas.getContext('2d')!;
      ctx.scale(3, 3);
      ctx.font = bodySize + 'px Arial, sans-serif';
      ctx.fillStyle = '#351c1c';
      ctx.fillText(line, 1, 15);
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', margin - 1, y - 15, lineWidth, 25);
      canvas.width = 1;
      canvas.height = 1;
      ctx = canvas.getContext('2d')!;
    }
    y += lineHeight;
  }
  return new Uint8Array(pdf.output('arraybuffer'));
}
