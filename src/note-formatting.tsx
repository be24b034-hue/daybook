import { Fragment } from 'react';
import { Action } from './ui';

import { format, formatLabels, type EditorHandle } from './rich-body';

export function NoteFormatting({ input, preview, toggle }: { input: EditorHandle; preview: boolean; toggle: () => void }) {
  return <div className="note-formatting" aria-label="Note formatting">
    {!preview && formatLabels.map(label => <Action variant="quiet" key={label}
      onMouseDown={event => event.preventDefault()} onClick={() => { if (input.current) format(input.current,label); }}>{label}</Action>)}
    <Action variant="quiet" aria-pressed={preview} onClick={toggle}>{preview ? 'Edit note' : 'Preview'}</Action>
  </div>;
}

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={index}>{inline(part.slice(2, -2))}</strong>;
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
