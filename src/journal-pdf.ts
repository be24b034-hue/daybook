import {readLine,papers,type Paper,type InlineRun} from './note-style';
import { jsPDF } from 'jspdf';
import { printInk, type NoteDocument, type NoteImage } from './model';

const width = 595, height = 842, margin = 55, lineHeight = 19;
const bodySize = 12;

type PdfOptions = { stickyPaper?: Paper; font?: NoteDocument['font']; ink?: NoteDocument['ink']; paper?: NoteDocument['paper']; tone?: NoteDocument['tone']; images?: (NoteImage & { bytes: Uint8Array })[] };
const paperColors = { system: '#ffffff', ivory: '#f7f1e0', sage: '#e6eddf', rose: '#f5e6e1', apricot: '#ffe8cf', lilac: '#eee4f1' };

export function journalPdf(day: string, note: string, title = 'Daily notes', options: PdfOptions = {}): Uint8Array<ArrayBuffer> {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  pdf.setProperties({ title: 'Daybook · ' + day, subject: title });
  const canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d')!;
  const family = options.font === 'Serif' ? 'times' : options.font === 'Mono' ? 'courier' : 'helvetica';
  const canvasFont = family === 'times' ? 'Times New Roman, serif' : family === 'courier' ? 'Courier New, monospace' : 'Arial, sans-serif';
  const measure = (text: string, size = bodySize, bold = false, italic = false) => {
    ctx.font = (italic ? 'italic ' : '') + (bold ? 'bold ' : '') + size + 'px ' + canvasFont;
    return ctx.measureText(text).width;
  };
  const safeLineWidth = width - margin * 2 - 15;
  function draw(text: string, y: number, size: number, color: string, bold = false, italic = false, x = margin) {
    pdf.setTextColor(color).setFont(family, bold ? (italic ? 'bolditalic' : 'bold') : italic ? 'italic' : 'normal').setFontSize(size);
    if (/^[\x20-\x7e\xa0-\xff]*$/.test(text)) {
      pdf.text(text, x, y);
      return;
    }
    const lineWidth = Math.ceil(measure(text, size, bold, italic)) + 4;
    const lineHeight = Math.ceil(size * 1.9);
    canvas.width = Math.max(4, lineWidth * 3);
    canvas.height = lineHeight * 3;
    ctx = canvas.getContext('2d')!;
    ctx.scale(3, 3);
    ctx.font = (italic ? 'italic ' : '') + (bold ? 'bold ' : '') + size + 'px ' + canvasFont;
    ctx.fillStyle = color;
    const baseline = Math.ceil(size * 1.3);
    ctx.fillText(text, 1, baseline);
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', x - 1, y - baseline, lineWidth, lineHeight);
  }

  function header(page: number) {
    pdf.setFillColor(options.stickyPaper ? papers[options.stickyPaper].color : paperColors[options.tone ?? 'system']).rect(0, 0, width, height, 'F');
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
  for (const line of note.replace(/\r\n?/g,'\n').split('\n')) {
    const {kind,paper,runs} = readLine(line);
    const size = kind === 'heading' ? 16 : bodySize;
    const prefix = kind === 'bullet' ? '• ' : kind === 'checked' ? '☑ ' : kind === 'check' ? '☐ ' : '';
    if (prefix) runs.unshift({text:prefix});
    let row: InlineRun[] = [], used = 0;
    function flush() {
      if (y > height - 68) { pdf.addPage(); header(++page); y = 149; }
      if (paper) pdf.setFillColor(papers[paper].color).roundedRect(margin-5,y-size-2,Math.max(90,used+10),size+7,2,2,'F');
      let x = margin;
      for (const span of row) {
        const bold = Boolean(span.bold || kind === 'heading'), w = measure(span.text,size,bold,span.italic);
        if (span.highlight) pdf.setFillColor('#ffe185').rect(x,y-size,w,size+3,'F');
        draw(span.text,y,size,printInk[options.ink ?? 'Auto'],bold,span.italic,x);
        x += w;
      }
      row = []; used = 0; y += Math.max(lineHeight,size+7);
    }
    for (const run of runs) {
      const advance = (s:string) => measure(s,size,Boolean(run.bold || kind === 'heading'),run.italic);
      for (const word of run.text.replace(/\t/g,'    ').match(/\S+\s*|\s+/gu) ?? []) {
        const tokens = advance(word) > safeLineWidth ? Array.from(word) : [word];
        for (const token of tokens) {
          const w = advance(token);
          if (used && used+w > safeLineWidth) flush();
          const last = row[row.length-1];
          if (last && last.bold === run.bold && last.italic === run.italic && last.highlight === run.highlight) last.text += token;
          else row.push({...run,text:token});
          used += w;
        }
      }
    }
    flush();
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
