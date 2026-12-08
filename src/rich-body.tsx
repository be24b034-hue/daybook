import {readLine, type Paper} from './note-style';
import { Schema, type Node as DocNode, type NodeSpec } from 'prosemirror-model';
import { EditorState, Plugin, TextSelection, type Command } from 'prosemirror-state';
import { EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { baseKeymap, setBlockType, toggleMark } from 'prosemirror-commands';
import { keymap } from 'prosemirror-keymap';
import { history, undo, redo } from 'prosemirror-history';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import 'prosemirror-view/style/prosemirror.css';

type Block = 'paragraph' | 'heading' | 'bullet' | 'check' | 'checked';
const prefixes: Record<Block, string> = { paragraph: '', heading: '## ', bullet: '- ', check: '- [ ] ', checked: '- [x] ' };
function block(tag: string, kind: Block): NodeSpec {
  return { content: 'text*', group: 'block', toDOM: () => [tag, { 'data-block': kind }, 0],
    parseDOM: [{ tag: kind === 'paragraph' ? 'p' : tag + '[data-block="' + kind + '"]', priority: kind === 'paragraph' ? 40 : 60 }] };
}
const schema = new Schema({
  nodes: { doc: { content: 'block+' }, paragraph: block('p','paragraph'), heading: block('h3','heading'),
    bullet: block('p','bullet'), check: block('p','check'), checked: block('p','checked'), sticky: { group:'block', content:'text*', attrs:{paper:{default:'cream'}},
      toDOM: node => ['p',{'data-block':'sticky','data-paper':node.attrs.paper},0],
      parseDOM: [{tag:'p[data-block="sticky"]',priority:65,getAttrs:el=>({paper:el.getAttribute('data-paper')})}] },
    text: { group: 'inline' } },
  marks: { highlighter: { toDOM: () => ['mark',0], parseDOM:[{tag:'mark'}] }, bold: { toDOM: () => ['strong',0], parseDOM: [{tag:'strong'},{tag:'b'}] },
    italic: { toDOM: () => ['em',0], parseDOM: [{tag:'em'},{tag:'i'}] } }
});

function read(text: string) {
  return schema.nodes.doc.create(null, text.split(/\r?\n/).map(line => {
    const {kind,paper,runs} = readLine(line);
    return schema.nodes[kind].create(paper ? {paper} : null, runs.map(run => schema.text(run.text, [
      ...(run.bold ? [schema.marks.bold.create()] : []), ...(run.italic ? [schema.marks.italic.create()] : []),
      ...(run.highlight ? [schema.marks.highlighter.create()] : [])
    ])));
  }));
}
function write(doc: DocNode) {
  const lines: string[] = [];
  doc.forEach(line => {
    let text = line.type.name === 'sticky' ? '::sticky[' + line.attrs.paper + '] ' : prefixes[line.type.name as Block];
    line.forEach(span => {
      let content = span.text ?? '';
      if (schema.marks.italic.isInSet(span.marks)) content = '_' + content + '_';
      if (schema.marks.bold.isInSet(span.marks)) content = '**' + content + '**';
      if (schema.marks.highlighter.isInSet(span.marks)) content = '==' + content + '==';
      text += content;
    });
    lines.push(text);
  });
  return lines.join('\n');
}

const checkboxView: NodeViewConstructor = (node, view, position) => {
  const dom = document.createElement('div');
  dom.className = 'rich-check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.contentEditable = 'false';
  box.checked = node.type.name === 'checked';
  box.setAttribute('aria-label','Completed');
  const contentDOM = document.createElement('span');
  dom.append(box,contentDOM);
  box.onchange = () => {
    const pos = position();
    if (pos !== undefined) view.dispatch(view.state.tr.setNodeMarkup(pos, box.checked ? schema.nodes.checked : schema.nodes.check));
    view.focus();
  };
  return {dom,contentDOM,stopEvent: event => event.target === box};
};

export type EditorHandle = RefObject<EditorView | null>;
export const formatLabels = ['Bold','Italic','Highlighter','Heading','Bullets','Checklist'] as const;
export function format(view: EditorView, label: typeof formatLabels[number]) {
  let command: Command;
  if (label === 'Bold' || label === 'Italic' || label === 'Highlighter') command = toggleMark(schema.marks[label.toLowerCase()]);
  else {
    const target = schema.nodes[label === 'Heading' ? 'heading' : label === 'Bullets' ? 'bullet' : 'check'];
    command = setBlockType(view.state.selection.$from.parent.type === target ? schema.nodes.paragraph : target);
  }
  command(view.state,view.dispatch,view);
  view.focus();
}

export function sticky(view: EditorView, paper: Paper) {
  const {state} = view, {selection} = state;
  if (!selection.empty || !selection.$from.parent.content.size || selection.$from.parent.type === schema.nodes.sticky) {
    setBlockType(schema.nodes.sticky,{paper})(state,view.dispatch);
  } else {
    const pos = selection.$from.after();
    const tr = state.tr.insert(pos,schema.nodes.sticky.create({paper}));
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc,pos+1)).scrollIntoView());
  }
  view.focus();
}
export function activeFormats(view: EditorView) {
  const {selection,storedMarks,doc} = view.state;
  const type = selection.$from.parent.type.name;
  return formatLabels.filter(label => {
    const mark = schema.marks[label.toLowerCase()];
    if (mark) return selection.empty ? Boolean(mark.isInSet(storedMarks ?? selection.$from.marks())) :
      doc.rangeHasMark(selection.from,selection.to,mark);
    return label === 'Heading' ? type === 'heading' : label === 'Bullets' ? type === 'bullet' : type === 'check' || type === 'checked';
  }).join(',');
}

export function RichBody(props: { editor: EditorHandle; value: string; label: string; id?: string; placeholder: string;
  change: (text: string) => void; blur?: () => void; attach?: (files: File[]) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  useLayoutEffect(() => {
    const current = latest.current;
    const view = new EditorView(host.current!, {
      state: EditorState.create({ doc: read(current.value), plugins: [
        history(), keymap({'Mod-z':undo,'Shift-Mod-z':redo,'Mod-y':redo,'Mod-b':toggleMark(schema.marks.bold),'Mod-i':toggleMark(schema.marks.italic)}),
        keymap(baseKeymap), new Plugin({ filterTransaction: tr => !tr.docChanged || write(tr.doc).length <= 20000 })
      ]}),
      nodeViews: {check:checkboxView, checked:checkboxView},
      attributes: { role:'textbox', 'aria-label':current.label, 'aria-multiline':'true', 'data-placeholder':current.placeholder,
        ...(current.id ? {id:current.id} : {}) },
      handleDOMEvents: { blur() { latest.current.blur?.(); return false; } },
      handlePaste(_view,event) {
        const files = Array.from(event.clipboardData?.files ?? []).filter(file => file.type.startsWith('image/'));
        if (!files.length || !latest.current.attach) return false;
        latest.current.attach(files);
        return true;
      },
      dispatchTransaction(tr) {
        view.updateState(view.state.apply(tr));
        view.dom.dispatchEvent(new Event('note-selection',{bubbles:true}));
        if (tr.docChanged && view.state.doc.eq(tr.doc)) latest.current.change(write(tr.doc));
      }
    });
    current.editor.current = view;
    return () => { current.editor.current = null; view.destroy(); };
  }, []);
  useLayoutEffect(() => {
    const view = props.editor.current;
    if (view && write(view.state.doc) !== props.value) {
      const next = read(props.value);
      if (!view.state.doc.eq(next)) view.updateState(EditorState.create({doc:next,plugins:view.state.plugins}));
    }
  }, [props.value,props.editor]);
  return <div ref={host} className="rich-body" />;
}
