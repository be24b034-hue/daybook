import { useEffect, useState } from 'react';
import { Bold, Italic, Heading2, List, ListChecks, Highlighter, StickyNote } from 'lucide-react';
import { Action } from './ui';
import { activeFormats, format, formatLabels, sticky, type EditorHandle } from './rich-body';
import { papers, readLine, type Paper } from './note-style';

const icons = {Bold,Italic,Heading:Heading2,Bullets:List,Checklist:ListChecks,Highlighter};
export function NoteFormatting({ input, preview, toggle }: { input: EditorHandle; preview: boolean; toggle: () => void }) {
  const [paper,setPaper] = useState<Paper>('cream');
  const [active,setActive] = useState('');
  useEffect(() => {
    const refresh = () => setActive(input.current ? activeFormats(input.current) : '');
    refresh();
    document.addEventListener('note-selection',refresh);
    return () => document.removeEventListener('note-selection',refresh);
  },[input,preview]);
  return <div className="note-formatting" role="group" aria-label="Note formatting">
    {!preview && <>{formatLabels.map(label => <Action icon={icons[label]} variant="quiet" key={label} aria-pressed={active.split(',').includes(label)}
      onMouseDown={event => event.preventDefault()} onClick={() => { if (input.current) format(input.current,label); }}>{label}</Action>)}
      <label className="paper-picker"><span aria-hidden="true" style={{background:papers[paper].color}}/>
        <select aria-label="Sticky paper" value={paper} onChange={e=>setPaper(e.target.value as Paper)}>
          {Object.entries(papers).map(([key,value])=><option key={key} value={key}>{value.name}</option>)}
        </select></label>
      <Action icon={StickyNote} variant="quiet" onMouseDown={e=>e.preventDefault()} onClick={()=>{if(input.current) sticky(input.current,paper);}}>Sticky note</Action>
    </>}
    <Action variant="quiet" aria-pressed={preview} onClick={toggle}>{preview ? 'Edit note' : 'Preview'}</Action>
  </div>;
}

export function NotePreview({ text }: { text: string }) {
  return <div className="note-preview" aria-label="Note preview">
    {text.split('\n').map((line,i)=>{
      const {kind,paper,runs} = readLine(line);
      const content = runs.map((run,n)=>{
        const italics = run.italic ? <em>{run.text}</em> : run.text;
        const weight = run.bold ? <strong>{italics}</strong> : italics;
        return <span key={n}>{run.highlight ? <mark>{weight}</mark> : weight}</span>;
      });
      if(kind==='heading') return <h3 key={i}>{content}</h3>;
      return <p key={i} data-block={kind} data-paper={paper}>{kind==='checked'?'☑ ':kind==='check'?'☐ ':kind==='bullet'?'• ':''}{content.length ? content : <br/>}</p>;
    })}
  </div>;
}
