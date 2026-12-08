export const papers = {
  cream: { name:'Ember parchment', color:'#edcf98' },
  mint: { name:'Botanical', color:'#dce6cc' },
  rose: { name:'Rose letter', color:'#f0d1cf' },
  stone: { name:'Graph paper', color:'#deddd5' }
} as const;
export type Paper = keyof typeof papers;
export type InlineRun = { text:string; bold?:boolean; italic?:boolean; highlight?:boolean };

export function readLine(line: string) {
  const sticky = /^::sticky\[(cream|mint|rose|stone)\] /.exec(line);
  const prefix = sticky?.[0] ?? /^(## |- \[[ xX]\] |- )/.exec(line)?.[0] ?? '';
  const content = line.slice(prefix.length);
  const runs: InlineRun[] = [];
  function split(text: string, depth: number, style: Omit<InlineRun,'text'>) {
    const formats = [
      { regex:/(==[^=]+==)/g, mark:'highlight', token:'==' },
      { regex:/(\*\*[^*]+\*\*)/g, mark:'bold', token:'**' },
      { regex:/(_[^_]+_)/g, mark:'italic', token:'_' }
    ] as const;
    const rule = formats[depth];
    if (!rule) { if (text) runs.push({...style,text}); return; }
    text.split(rule.regex).forEach((part,index) => {
      if (index % 2) split(part.slice(rule.token.length,-rule.token.length),depth+1,{...style,[rule.mark]:true});
      else if (part) split(part,depth+1,style);
    });
  }
  split(content,0,{});
  const kind = sticky ? 'sticky' : prefix === '## ' ? 'heading' : prefix === '- ' ? 'bullet' :
    prefix.toLowerCase() === '- [x] ' ? 'checked' : prefix ? 'check' : 'paragraph';
  return {kind,paper:sticky?.[1] as Paper | undefined,runs};
}
