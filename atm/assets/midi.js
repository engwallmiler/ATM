// Standard MIDI File type 1. Editor time is measured in quarter notes.
const ppq=480;
function variableLength(value) {
  if(!Number.isSafeInteger(value) || value<0 || value>0x0fffffff)throw Error('A posição excede o intervalo MIDI.');
  const bytes=[value%128];
  while((value=Math.floor(value/128))>0)bytes.unshift(128+value%128);
  return bytes;
}
function trackBytes(events,endTick) {
  const data=[];
  let previous=0;
  for(const event of events.sort((a,b)=>a.tick-b.tick || a.order-b.order)){
    data.push(...variableLength(event.tick-previous),...event.bytes);
    previous=event.tick;
  }
  data.push(...variableLength(Math.max(previous,endTick)-previous),255,47,0);
  const size=data.length;
  return Uint8Array.from([77,84,114,107,size>>>24,size>>>16,size>>>8,size,...data]);
}
export function midiFile(tracks,bpm,beats) {
  if(!(bpm>=40 && bpm<=300))throw Error('Escolha um BPM entre 40 e 300 para exportar.');
  const end=Math.round(beats*ppq), tempo=Math.round(60000000/bpm);
  const chunks=[trackBytes([{tick:0,order:0,bytes:[255,81,3,tempo>>>16,(tempo>>>8)&255,tempo&255]},
    {tick:0,order:1,bytes:[255,88,4,4,2,24,8]}],end)];
  tracks.forEach((track,index)=>{
    const name=new TextEncoder().encode(track.name);
    let ch=index%15;
    if(ch>=9)ch++;
    const events=[{tick:0,order:-2,bytes:[255,3,...variableLength(name.length),...name]},
      {tick:0,order:-1,bytes:[255,33,1,Math.floor(index/15)]}];
    for(const note of track.notes){
      if(note.pitch<0 || note.pitch>127)throw Error('O MIDI aceita alturas de C0 a G10 na convenção FL. Transponha as notas abaixo de C0.');
      const start=Math.round(note.start*ppq), stop=Math.max(start+1,Math.round((note.start+note.length)*ppq));
      events.push({tick:start,order:1,bytes:[144+ch,note.pitch,note.velocity??88]},
        {tick:stop,order:0,bytes:[128+ch,note.pitch,0]});
    }
    chunks.push(trackBytes(events,end));
  });
  const count=chunks.length;
  return new Blob([Uint8Array.from([77,84,104,100,0,0,0,6,0,1,count>>>8,count,ppq>>>8,ppq]),...chunks],{type:'audio/midi'});
}
