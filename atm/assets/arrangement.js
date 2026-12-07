import { midiFile } from '/studio-assets/midi.js';

export function channel(id,mode) {
  return {id,name:'Canal '+id,mode,notes:[],boundaries:[],solo:false,reference:null};
}

export const arrangement={
  data(){return {tracks:[channel(1,this.mode)],activeId:1,past:[],future:[],metronome:false};},
  computed:{
    track(){return this.tracks.find(t=>t.id===this.activeId);},
    notes:{get(){return this.track.notes;},set(v){this.track.notes=v;}},
    boundaries:{get(){return this.track.boundaries;},set(v){this.track.boundaries=v;}},
    harmonicTracks(){return this.tracks.filter(t=>t.id!==this.activeId && t.mode!=='melody');},
    referenceTrack(){
      if(this.track.mode!=='melody' || this.track.reference===0)return null;
      return this.harmonicTracks.find(t=>t.id===this.track.reference) ?? this.harmonicTracks.at(-1);
    }
  },
  methods:{
    snapshot(){return JSON.stringify({tracks:this.tracks,activeId:this.activeId,bars:this.bars,position:this.position,selected:this.selected});},
    remember(){
      this.past.push(this.snapshot());
      if(this.past.length>80)this.past.shift();
      this.future=[];
    },
    restore(source,destination){
      if(!source.length || this.drag)return;
      this.stop();destination.push(this.snapshot());
      Object.assign(this,JSON.parse(source.pop()));
      this.$emit('composition_mode',{mode:this.track.mode});
    },
    chooseMode(mode){
      if(this.track.mode!==mode){this.remember();this.track.mode=mode;}
      this.$emit('composition_mode',{mode});
    },
    openTrack(id){
      this.activeId=id;this.selected=null;this.cancel();
      this.$emit('composition_mode',{mode:this.track.mode});
    },
    addTrack(){
      this.remember();this.stop();
      const track=channel(Math.max(...this.tracks.map(t=>t.id))+1,'melody');
      this.tracks.push(track);this.openTrack(track.id);this.position=0;
    },
    toggleSolo(t){t.solo=!t.solo;this.instrument.mix(this.tracks);},
    chordPitches(time){
      return [...new Set((this.referenceTrack?.notes ?? []).filter(n=>
        n.start<=time+1e-8 && n.start+n.length>time+1e-8).map(n=>this.pc(n.pitch)))];
    },
    duplicateBar(){
      this.remember();this.stop();
      const from=Math.min(this.bars-1,Math.floor(this.position/4))*4, to=this.beats;
      for(const t of this.tracks){
        const copy=t.notes.filter(n=>n.start<from+4 && n.start+n.length>from).map(n=>{
          const start=Math.max(n.start,from),end=Math.min(n.start+n.length,from+4);
          return {...n,id:++this.serial,start:to+start-from,length:end-start};
        });
        t.notes.push(...copy);
        t.boundaries.push(...t.boundaries.filter(b=>b>=from && b<from+4).map(b=>to+b-from));
      }
      this.bars++;this.position=to;this.selected=null;
      this.message='Compasso '+(from/4+1)+' copiado para o compasso '+this.bars+' em todos os canais.';
    },
    velocity(e){
      const value=e.target.valueAsNumber;
      if(!Number.isInteger(value)||value<1||value>127){e.target.value=this.selection.velocity??88;return;}
      this.remember();this.stop();this.selection.velocity=value;this.preview(this.selection.pitch,value);
    },
    downloadMidi(){
      try {
        const file=midiFile(this.tracks.map(t=>({...t,name:t.name+' - '+this.modes[t.mode]})),this.bpm,this.beats);
        const link=document.createElement('a');link.href=URL.createObjectURL(file);
        link.download='ATM-composicao.mid';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      } catch(error){this.message=error.message;}
    }
  }
};
