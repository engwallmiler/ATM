const mod = p => ((p % 12) + 12) % 12;
const romans = ['I','II','III','IV','V','VI','VII'];
const qualities = {
  major: ['maior',''], minor: ['menor','m'], dim: ['diminuto','°'], aug: ['aumentado','+']
};
const degreeNames = ['tônica','supertônica','mediante','subdominante','dominante','submediante','sétimo grau'];

function role(index, key, quality) {
  if (index === 0) return ['tonic','Tônica · repouso'];
  if (key.tones.length !== 7) return ['modal','Cor da escala'];
  if (index === 3) return ['prepare','Subdominante · preparação'];
  if (index === 1) return ['prepare','Predominante · preparação'];
  if (index === 4 && quality === 'major') return ['dominant','Dominante · tensão para a tônica'];
  if (index === 6 && mod(key.tones[index]-key.root) === 11 && quality === 'dim')
    return ['dominant','Sensível · tensão para a tônica'];
  if (index === 4) return ['modal','Quinto grau · retorno modal'];
  if (index === 5) return ['relative','Repouso relativo'];
  return ['modal','Cor modal · contraste'];
}

export function degreeChords(key, shapes, names) {
  const result=[];
  for (const [index,root] of key.tones.entries()) {
    const heptatonic=key.tones.length===7;
    const stack=[root,key.tones[(index+2)%7],key.tones[(index+4)%7]];
    const shape=shapes.find(([kind,,intervals])=>qualities[kind] && intervals.every(i=>
      (heptatonic ? stack : key.tones).includes(mod(root+i))));
    if (!shape) continue;
    const [kind,,intervals]=shape, [quality,suffix]=qualities[kind];
    const [family,functionName]=role(index,key,kind);
    const degree=heptatonic ? (['minor','dim'].includes(kind) ? romans[index].toLowerCase() : romans[index])
      + (kind==='dim' ? '°' : kind==='aug' ? '+' : '') : String(index+1)+'º';
    result.push({root,tones:intervals.map(i=>mod(root+i)),name:names[root]+suffix,quality,degree,family,functionName,
      degreeName:heptatonic ? degreeNames[index] : 'grau da escala'});
  }
  return result;
}

export function chordAt(group, palette, fallback) {
  const used=new Set(group.notes.map(n=>mod(n.pitch)));
  const bass=mod(Math.min(...group.notes.map(n=>n.pitch)));
  const candidates=palette.filter(c=>used.has(c.root));
  const score=c=>c.tones.filter(p=>used.has(p)).length*4 + Number(c.root===bass);
  const best=candidates.sort((a,b)=>score(b)-score(a))[0];
  if (best && (used.size===1 || best.tones.filter(p=>used.has(p)).length>=2)) return best;
  return fallback();
}

export function continuations(chord, palette) {
  const priorities={
    tonic:['prepare','dominant','relative'], prepare:['dominant','modal','tonic'],
    dominant:['tonic','relative','prepare'], relative:['prepare','dominant','tonic'],
    modal:['tonic','prepare','dominant']
  };
  const order=priorities[chord.family] ?? priorities.modal;
  function score(c) {
    const i=order.indexOf(c.family);
    return (i<0 ? 0 : 3-i)*10 + Number(mod(c.root-chord.root)===5)*3
      + c.tones.filter(p=>chord.tones.includes(p)).length;
  }
  return palette.filter(c=>c.root!==chord.root).sort((a,b)=>score(b)-score(a)).slice(0,3)
    .map(c=>({...c,action:chord.family==='dominant' && c.family==='tonic' ? 'Resolução na tônica' : c.functionName}));
}
