import { Fragment, type RefObject } from 'react';
import { Action } from './ui';

const formats = [
  ['Bold', '**', '**', 'Bold text'],
  ['Italic', '_', '_', 'Italic text'],
  ['Heading', '## ', '', 'Heading'],
  ['Bullets', '- ', '', 'List item'],
  ['Checklist', '- [ ] ', '', 'To do'],
] as const;

export function NoteFormatting({ input, text, update, preview, toggle }: {
  input: RefObject<HTMLTextAreaElement | null>;
  text: string;
  update: (text: string) => void;
  preview: boolean;
  toggle: () => void;
}) {
  return <div className="note-formatting" aria-label="Note formatting">
    {!preview && formats.map(([label, prefix, suffix, placeholder]) => <Action variant="quiet" key={label} onClick={() => {
      const field = input.current;
      if (!field) return;
      const start = field.selectionStart, end = field.selectionEnd;
      const selected = text.slice(start, end) || placeholder;
      const list = !suffix;
      const insertion = list ? (start && text[start - 1] !== '\n' ? '\n' : '') + selected.split('\n').map(row => prefix + row).join('\n') : prefix + selected + suffix;
      const next = text.slice(0, start) + insertion + text.slice(end);
      if (next.length > 20000) return;
      update(next);
      requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + insertion.length, start + insertion.length); });
    }}>{label}</Action>)}
    <Action variant="quiet" aria-pressed={preview} onClick={toggle}>{preview ? 'Edit note' : 'Preview'}</Action>
  </div>;
}

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export function NotePreview({ text }: { text: string }) {
  return <div className="note-preview" aria-label="Note preview">
    {text.split('\n').map((line, i) => {
      if (line.startsWith('## ')) return <h3 key={i}>{inline(line.slice(3))}</h3>;
      if (/^- \[[ x]\] /i.test(line)) return <p key={i} className="note-preview-check">
        <span aria-label={line[3].toLowerCase() === 'x' ? 'Done' : 'To do'}>{line[3].toLowerCase() === 'x' ? '☑' : '☐'}</span> {inline(line.slice(6))}
      </p>;
      if (line.startsWith('- ')) return <p key={i} className="note-preview-bullet">• {inline(line.slice(2))}</p>;
      return <p key={i}>{line ? inline(line) : <br />}</p>;
    })}
  </div>;
}
