import { jsPDF } from 'jspdf';

const width = 595, height = 842, margin = 55, lineHeight = 19;
const bodySize = 12;

export function journalPdf(day: string, note: string, title = 'Daily notes'): Uint8Array<ArrayBuffer> {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  pdf.setProperties({ title: 'Daybook · ' + day, subject: title });
  const canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d')!;
  const measure = (text: string, size = bodySize, bold = false) => {
    ctx.font = (bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
    return ctx.measureText(text).width;
  };
  const safeLineWidth = width - margin * 2 - 15;
  // Keep exports readable when the note contains editor formatting markers.
  const text = note.replace(/^## /gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/_([^_\n]+)_/g, '$1');
  const rows = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n').flatMap(paragraph => {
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

  function draw(text: string, y: number, size: number, color: string, bold = false) {
    pdf.setTextColor(color).setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size);
    if (/^[\x20-\x7e\xa0-\xff]*$/.test(text)) {
      pdf.text(text, margin, y);
      return;
    }
    const lineWidth = Math.ceil(measure(text, size, bold)) + 4;
    const lineHeight = Math.ceil(size * 1.9);
    canvas.width = Math.max(4, lineWidth * 3);
    canvas.height = lineHeight * 3;
    ctx = canvas.getContext('2d')!;
    ctx.scale(3, 3);
    ctx.font = (bold ? 'bold ' : '') + size + 'px Arial, sans-serif';
    ctx.fillStyle = color;
    const baseline = Math.ceil(size * 1.3);
    ctx.fillText(text, 1, baseline);
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', margin - 1, y - baseline, lineWidth, lineHeight);
  }

  function header(page: number) {
    pdf.setFillColor('#b6c33b').roundedRect(margin, 49, 31, 6, 3, 3, 'F');
    const heading = page === 1 ? title : title + ', continued';
    const size = Math.min(30, Math.floor(30 * safeLineWidth / Math.max(1, measure(heading, 30, true))));
    draw(heading, 95, size, '#22241d', true);
    pdf.setTextColor('#55594a').setFont('helvetica', 'normal').setFontSize(11);
    pdf.text('DAYBOOK   /   ' + day, margin, 117);
    pdf.text(String(page), width - margin, height - 41, { align: 'right' });
    pdf.setTextColor('#22241d').setFontSize(bodySize);
  }
  let page = 1, y = 149;
  header(page);
  for (const line of rows) {
    if (y > height - 68) { pdf.addPage(); header(++page); y = 149; }
    draw(line, y, bodySize, '#22241d');
    y += lineHeight;
  }
  return new Uint8Array(pdf.output('arraybuffer'));
}
