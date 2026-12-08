import { jsPDF } from 'jspdf';
import { printInk, type NoteDocument, type NoteImage } from './model';

const width = 595, height = 842, margin = 55, lineHeight = 19;
const bodySize = 12;

type PdfOptions = { font?: NoteDocument['font']; ink?: NoteDocument['ink']; paper?: NoteDocument['paper']; tone?: NoteDocument['tone']; images?: (NoteImage & { bytes: Uint8Array })[] };
const paperColors = { system: '#ffffff', ivory: '#f7f1e0', sage: '#e6eddf', rose: '#f5e6e1', apricot: '#ffe8cf', lilac: '#eee4f1' };

export function journalPdf(day: string, note: string, title = 'Daily notes', options: PdfOptions = {}): Uint8Array<ArrayBuffer> {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  pdf.setProperties({ title: 'Daybook · ' + day, subject: title });
  const canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d')!;
  const family = options.font === 'Serif' ? 'times' : options.font === 'Mono' ? 'courier' : 'helvetica';
  const canvasFont = family === 'times' ? 'Times New Roman, serif' : family === 'courier' ? 'Courier New, monospace' : 'Arial, sans-serif';
  const measure = (text: string, size = bodySize, bold = false) => {
    ctx.font = (bold ? 'bold ' : '') + size + 'px ' + canvasFont;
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
    pdf.setTextColor(color).setFont(family, bold ? 'bold' : 'normal').setFontSize(size);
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
    ctx.font = (bold ? 'bold ' : '') + size + 'px ' + canvasFont;
    ctx.fillStyle = color;
    const baseline = Math.ceil(size * 1.3);
    ctx.fillText(text, 1, baseline);
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', margin - 1, y - baseline, lineWidth, lineHeight);
  }

  function header(page: number) {
    pdf.setFillColor(paperColors[options.tone ?? 'system']).rect(0, 0, width, height, 'F');
    pdf.setDrawColor('#cecfc2').setLineWidth(.28);
    if (options.paper === 'ruled' || options.paper === 'grid') {
      for (let y = 154; y < height - 64; y += lineHeight) pdf.line(margin, y, width - margin, y);
      if (options.paper === 'grid') for (let x = margin; x <= width - margin; x += lineHeight) pdf.line(x, 135, x, height - 68);
    }
    if (options.paper === 'dots') {
      pdf.setFillColor('#b5b8aa');
      for (let y = 154; y < height - 64; y += lineHeight) {
        for (let x = margin; x <= width - margin; x += lineHeight) pdf.circle(x, y, .55, 'F');
      }
    }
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
    draw(line, y, bodySize, printInk[options.ink ?? 'Auto']);
    y += lineHeight;
  }
  for (const image of options.images ?? []) {
    const props = pdf.getImageProperties(image.bytes);
    const requested = (width - margin * 2) * image.width / 100;
    const scale = Math.min(requested / props.width, (height - 235) / props.height);
    const imgWidth = props.width * scale;
    const imgHeight = props.height * scale;
    if (y + imgHeight + 25 > height - 68) { pdf.addPage(); header(++page); y = 149; }
    pdf.addImage(image.bytes, 'JPEG', margin, y, imgWidth, imgHeight);
    y += imgHeight + 13;
    draw(image.name.slice(0, 65), y, 9, '#55594a');
    y += 22;
  }
  return new Uint8Array(pdf.output('arraybuffer'));
}
