import { degreeChords, chordAt, continuations } from './harmony.js';
const pc = midi => ((midi % 12) + 12) % 12;
export const byTime = (a,b) => a.start-b.start || a.pitch-b.pitch;

// Small onset differences often come from placing voices separately by hand.
export function chordGroups(notes, boundaries, onsetWindow=0.12) {
  const groups = [];
  for (const note of [...notes].sort(byTime)) {
    let group = groups.at(-1);
    if (!group || note.start-group.start > onsetWindow ||
        boundaries.some(t => t > group.start && t <= note.start)) {
      group = {start:note.start, end:note.start, notes:[]};
      groups.push(group);
    }
    group.notes.push(note);
    group.end = Math.max(group.end,note.start+note.length);
  }
  return groups;
}

function inferScale(notes, scales, root, scale) {
  const heard = new Set(notes.map(n => pc(n.pitch)));
  const first = notes.length ? pc(notes[0].pitch) : null;
  let best;
  for (const [key, candidate] of Object.entries(scales)) {
    if (scale !== 'auto' && key !== scale) continue;
    for (let r=0; r<12; r++) {
      if (root != null && root !== r) continue;
      const tones = candidate.intervals.map(i => (r+i)%12);
      const matches = [...heard].filter(p => tones.includes(p)).length;
      const score = matches*10 + Number(r===first)*2 + Number(heard.has(r));
      if (!best || score>best.score) best={root:r, tones, name:candidate.name, score};
    }
  }
  return best;
}

function matchChord(group, shapes, scale) {
  const used = new Set(group.notes.map(n=>pc(n.pitch)));
  const bass = pc(Math.min(...group.notes.map(n=>n.pitch)));
  let best;
  for (const root of used) {
    for (const [kind,suffix,intervals] of shapes) {
      const tones = intervals.map(i=>(root+i)%12);
      const missing = tones.filter(p=>!used.has(p));
      const outside = [...used].filter(p=>!tones.includes(p));
      const score = -outside.length*20 - missing.length*2 - tones.filter(p=>!scale.includes(p)).length*3
        + Number(root===bass) + (kind==='minor'||kind==='major' ? 3 : 0);
      if (!best || score>best.score) best={root,suffix,missing,tones,score};
    }
  }
  return best;
}

export function assist(notes, position, boundaries, settings) {
  const {root,scale,scales,chords,names,mode}=settings;
  const groups=chordGroups(notes,boundaries,mode==='melody' ? 0 : settings.onsetWindow);
  const group=groups.filter(g=>g.start<=position+0.000001).at(-1);
  const active=group && !boundaries.some(t=>t>group.start && t<=position) ? group : null;
  const heard=notes.filter(n=>n.start<=position || (mode!=='melody' && active?.notes.includes(n))).sort(byTime);
  const key=inferScale(heard,scales,root,scale);

  const context=(root==null || scale==='auto' ? 'Hipótese tonal · ' : 'Tonalidade · ')+names[key.root]+' '+key.name;
  const result={context, group:active, hints:[], detail:'', next:[], palette:[], history:[], reasons:{}};
  if (mode==='melody') {
    const last=heard.at(-1);
    const anchor=last ? pc(last.pitch) : key.root;
    result.hints=last ? [...key.tones].filter(p=>p!==anchor).sort((a,b)=>{
      const distance=p=>Math.min(pc(p-anchor),pc(anchor-p));
      return distance(a)-distance(b);
    }).slice(0,3) : key.tones.filter(p=>[0,3,4,7].includes(pc(p-key.root)));
    result.detail=last ? 'Continuação melódica' : 'Nota inicial';
    return result;
  }
  const palette=degreeChords(key,chords,names);
  result.palette=palette;
  const describe=g=>{
    const triad=chordAt(g,palette,()=>{
      const c=matchChord(g,chords,key.tones);
      return {...c,name:names[c.root]+c.suffix,degree:'',family:'modal',functionName:'Cor harmônica'};
    });
    const used=new Set(g.notes.map(n=>pc(n.pitch)));
    if(used.size<4)return triad;
    const extension=chords.find(([, ,intervals])=>intervals.length===used.size &&
      intervals.every(i=>used.has(pc(triad.root+i))));
    return extension ? {...triad,name:names[triad.root]+extension[1]} : triad;
  };
  const timeline=groups.filter(g=>group && g.start<=group.start).map(describe);
  result.history=timeline.map(c=>[c.degree,c.name].filter(Boolean).join(' · '));
  const chord=timeline.at(-1);
  if (chord) result.next=continuations(chord,palette);
  if (active) {
    const used=new Set(active.notes.map(n=>pc(n.pitch)));
    const missing=chord.tones.filter(p=>!used.has(p) && key.tones.includes(p));
    const extensions=[10,11,2,5,9].map(i=>pc(chord.root+i)).filter(p=>key.tones.includes(p) && !used.has(p));
    result.hints=missing.length ? missing : extensions.slice(0,3);
    const labels={2:'nona',3:'terça menor',4:'terça maior',5:'quarta',6:'quinta diminuta',7:'quinta justa',8:'quinta aumentada',9:'sexta',10:'sétima menor',11:'sétima maior'};
    for (const p of result.hints) result.reasons[p]=labels[pc(p-chord.root)];
    result.detail=[chord.degree,chord.name,chord.quality,chord.functionName].filter(Boolean).join(' · ');
  } else {
    const starts=[key.root,...palette.filter(c=>['prepare','dominant'].includes(c.family)).map(c=>c.root)];
    result.hints=result.next.length ? result.next.map(c=>c.root) : [...new Set(starts)].slice(0,3);
    result.detail=group ? 'Fundamentais para o próximo acorde' : 'Escolha um grau para começar';
  }
  return result;
}
