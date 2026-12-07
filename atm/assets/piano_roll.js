import { arrangement } from '/studio-assets/arrangement.js';
import { assist, byTime } from '/studio-assets/assist.js';
import { Instrument, transport } from '/studio-assets/audio.js';

const minLength=0.01;
const clamp=(n,low,high)=>Math.min(high,Math.max(low,n));
const percent=n=>(n*100)+'%';
const pitchClass=p=>((p%12)+12)%12;
const snap=(time,step)=>Number((Math.round(time/step)*step).toFixed(9));

function quantized(note, step, beats) {
  const start=clamp(snap(note.start,step),0,beats-step);
  const end=clamp(snap(note.start+note.length,step),start+step,beats);
  return {...note,start,length:end-start};
}

export default {
  mixins:[arrangement],
  props:{names:Array,scales:Object,chords:Array,mode:String,root:Number,scale:String},
  emits:['load_notes','analyze_roll','tonality','composition_mode'],
  template:`<section class="roll panel w-full p-4">
    <header class="roll-heading">
    <h2 class="text-lg font-bold">Piano roll · Criação assistida</h2>
    <div class="roll-tools" role="group" aria-label="Intenção de composição">
      <strong>Estou criando</strong>
      <button v-for="(title,id) in modes" :aria-pressed="track.mode===id" @click="chooseMode(id)">{{title}}</button>
    </div>
    </header>
    <div class="roll-tools">
      <label>BPM <input type="number" min="40" max="300" v-model.number="bpm" :disabled="playing"></label>
      <button class="transport-button" @click="playing ? stop() : play()">{{playing ? '■ Parar' : '▶ Tocar composição'}}</button>
      <label><input type="checkbox" v-model="loop" :disabled="playing"> Repetir</label>
    </div>
    <div class="roll-command-row">
    <div class="roll-channels" aria-label="Canais da composição">
      <div v-for="t in tracks" :key="t.id" class="channel-strip">
        <button :aria-pressed="t.id===activeId" @click="openTrack(t.id)">{{t.name}} · {{modes[t.mode]}}</button>
        <button :aria-label="'Solo '+t.name" :aria-pressed="t.solo" @click="toggleSolo(t)">Solo</button>
      </div>
      <button @click="addTrack">+ Canal de melodia</button>
    </div>
    <div v-if="track.mode==='melody' && harmonicTracks.length" class="roll-tools">
      <label>Seguir acorde de <select v-model.number="track.reference"><option :value="null">Último canal harmônico</option>
        <option v-for="t in harmonicTracks" :value="t.id">{{t.name}}</option><option :value="0">Somente escala</option></select></label>
    </div>
    <div class="roll-tools roll-settings-nav" aria-label="Ferramentas do piano roll">
      <button v-for="item in panels" :aria-expanded="panel===item" @click="panel=panel===item?'':item">{{item}}</button>
      <button :disabled="!selection" :aria-expanded="panel==='note' && !!selection" @click="panel=panel==='note'?'':'note'">Editar {{selection ? label(selection.pitch) : 'nota'}}</button>
    </div>
    </div>
    <div class="roll-drawer" v-show="panel===panels[0]">
    <div class="roll-tools">
      <label>Contexto tonal <select :value="manual?'manual':'auto'" @change="switchMode($event.target.value)">
        <option value="auto">Automático</option><option value="manual">Manual</option></select></label>
      <label>Tônica <select :value="localRoot ?? ''" @change="setKey(Number($event.target.value),localScale==='auto'?'major':localScale)">
        <option value="" disabled>Detectar</option><option v-for="(name,i) in names" :value="i">{{name}}</option></select></label>
      <label>Escala <select :value="localScale" @change="setKey(localRoot ?? 0,$event.target.value)">
        <option value="auto" disabled>Detectar</option><option v-for="(s,id) in scales" :value="id">{{s.name}}</option></select></label>
    </div>
    <div class="roll-tools">
      <label>Oitava FL <select v-model.number="octave"><option v-for="o in octaves" :value="o">{{o}}</option></select></label>
      <label>Subdivisão <select v-model.number="division"><option v-for="d in [2,4,8,16,32,64]" :value="d">1/{{d}}</option></select></label>
      <label>Ritmo da grade <select v-model="rhythm"><option value="straight">Reto</option><option value="triplet">Tercinas</option></select></label>
      <label>Zoom horizontal <select v-model.number="zoom"><option v-for="z in [1,2,4,8]" :value="z">{{z}}×</option></select></label>
      <label><input type="checkbox" v-model="magnet"> Encaixar ao editar</label>
      <button :disabled="!notes.length" @click="quantize">Quantizar composição</button>
    </div>
    </div>
    <div class="roll-drawer" v-show="panel===panels[1]">
    <div class="roll-tools">
      <label title="Ouvir um bumbo por tempo em 4/4"><input type="checkbox" v-model="kickGuide" :disabled="playing"> Kick guia</label>
      <label><input type="checkbox" v-model="metronome" :disabled="playing"> Metrônomo</label>
      <button @click="remember(); stop(); bars++">+ Compasso</button>
      <button @click="duplicateBar">Duplicar compasso no fim</button>
      <button :disabled="!past.length" @click="restore(past,future)">Desfazer</button>
      <button :disabled="!future.length" @click="restore(future,past)">Refazer</button>
      <button @click="downloadMidi">Exportar MIDI</button>
    </div>
    <div class="roll-tools"><button @click="$emit('load_notes')">Carregar notas do campo</button>
      <button @click="analyze">{{track.mode==='melody' ? 'Analisar melodia' : 'Analisar acorde atual'}}</button>
    </div>
    <details class="roll-help"><summary>Como editar e usar os atalhos</summary>
      Arraste para desenhar, mover ou ajustar a borda direita da nota. Role para percorrer as oitavas. Com a grade em foco, Espaço toca ou para e Delete exclui a seleção.
    </details>
    </div>
    <div class="roll-drawer" v-if="panel==='note' && selection">
    <div class="roll-tools" v-if="selection">
      <strong>{{label(selection.pitch)}}</strong>
      <label>Início (tempos) <input type="number" step="any" min="0" :value="selection.start" @change="setTime('start',$event)"></label>
      <label>Duração (tempos) <input type="number" step="any" min="0.01" :value="selection.length" @change="setTime('length',$event)"></label>
      <label>Velocity <input type="number" min="1" max="127" :value="selection.velocity ?? 88" @change="velocity"></label>
      <button @click="remove">Excluir nota</button>
    </div>
    </div>
    <div class="roll-guide">
      <span class="guide-key">{{guide.context}}</span>
      <div>{{guide.detail}}
        <button v-for="p in guide.hints" class="roll-suggestion" :title="'Inserir '+names[p]" @click="insertHint(p)">{{names[p]}} {{guide.reasons[p] || ''}}</button>
      </div>
      <div class="roll-tools">
        <button :disabled="!guide.group" title="Concluir e avançar ao próximo tempo" @click="finishChord">{{track.mode==='melody' ? 'Concluir nota' : 'Concluir acorde'}} →</button>
        <span>Compasso {{Math.floor(position/4)+1}} · tempo {{Number((position%4+1).toFixed(2))}}</span>
        <template v-if="track.mode!=='melody' && guide.next.length"><span>Inserir próximo acorde</span>
        <button v-for="c in guide.next" :title="c.action" @click="insertChord(c)">{{c.degree}} · {{c.name}}<span class="action-purpose"> · {{c.action}}</span></button></template>
      </div>

      <details v-if="track.mode!=='melody' && guide.palette.length"><summary>Progressão e graus</summary>
        <div v-if="guide.history.length">{{guide.history.join(' → ')}}</div>
        <div class="roll-tools"><button v-for="c in guide.palette" @click="insertChord(c)">{{c.degree}} · {{c.name}} ({{c.quality}})<br><small>{{c.functionName}}</small></button></div>
      </details>
    </div>
    <div v-if="message" role="status">{{message}}</div>
    <div class="pitch-legend"><span v-if="manual" class="permitted">Permitida</span><span v-if="manual || referenceTrack" class="locked">{{referenceTrack ? 'Fora do contexto' : 'Fora da escala'}}</span><span class="hint">Recomendada</span></div>
    <div class="roll-scroll" @wheel="scrollPitch"><div class="roll-layout" :style="{minWidth:(64+bars*380*zoom)+'px',width:'calc('+zoom*100+'% - '+(zoom-1)*60+'px)'}">
      <div class="roll-keys"><div class="ruler ruler-key"><b>4/4</b><small>Tempo</small></div><button v-for="p in pitches" :key="p" :class="[{black:[1,3,6,8,10].includes(pc(p))},pitchState(p)]"
      @pointerdown="keyDown($event,p)" @pointerup="keyUp" @pointercancel="keyUp" @lostpointercapture="keyUp"
      @click="$event.detail===0 && preview(p)" :aria-label="'Ouvir '+label(p)+' · '+pitchStatus(p)">{{label(p)}}</button></div>
      <div class="roll-tracks">
        <div class="ruler" aria-label="Régua de compassos em 4/4" @pointerdown="seek">
          <div class="ruler-bar" v-for="bar in bars" :key="bar"><b>Compasso {{bar}}</b>
            <div class="ruler-pulses"><span v-for="pulse in 4" :class="{current:displayBeat===(bar-1)*4+pulse-1}">{{pulse}}</span></div>
          </div>
        </div>
        <div class="roll-surface" ref="surface" tabindex="0" aria-label="Grade de edição musical" @keydown="shortcut"
          :style="{'--bar':(100/bars)+'%', '--beat':(100/beats)+'%', '--division':(100*step/beats)+'%'}" @pointerdown="begin" @pointermove="move" @pointerup="end" @pointercancel="cancel">
          <div v-for="p in pitches" class="roll-lane" :class="pitchState(p)" :title="label(p)+' · '+pitchStatus(p)"></div>
          <div v-for="n in visible" :key="n.id" class="roll-note" :class="{selected:selected===n.id}" :style="styleNote(n)" :data-id="n.id" :title="label(n.pitch)">
            {{label(n.pitch)}}<i data-resize></i>
          </div>
          <div v-if="draft" class="roll-note ghost" :style="styleNote(draft)"></div>
          <div class="mark" :style="{left:posPercent}"></div><div class="playhead" ref="head" v-show="playing"></div>
        </div>
      </div>
    </div></div>
  </section>`,
  data() {
    return {panel:'',panels:['Tonalidade e grade','Edição e arquivos'],position:0,selected:null,draft:null,bars:1,bpm:128,loop:false,playing:false,kickGuide:false,playBeat:0,
      base:60,octaves:Array.from({length:11},(_,i)=>i-1),localRoot:this.root,localScale:this.scale,
      modes:{melody:'Melodia',chord:'Acorde',harmony:'Harmonia / progressão'},
      division:16,rhythm:'straight',zoom:1,magnet:false,message:''};
  },
  watch:{
    mode(value){this.track.mode=value;},
    root(value){this.localRoot=value;},
    scale(value){this.localScale=value;}
  },
  computed:{
    octave:{get(){return Math.floor(this.base/12);},set(o){this.base=o*12;}},
    pitches(){return Array.from({length:12},(_,i)=>this.base+11-i);},
    manual(){return this.localRoot!=null && this.localScale!=='auto';},
    beats(){return this.bars*4;},
    displayBeat(){return this.playing ? this.playBeat : Math.floor(this.position);},
    step(){return 4/this.division*(this.rhythm==='triplet'?2/3:1);},
    posPercent(){return percent(this.position/this.beats);},
    guide(){
      const result=assist(this.notes,this.position,this.boundaries,{root:this.localRoot,scale:this.localScale,
        scales:this.scales,chords:this.chords,names:this.names,mode:this.track.mode,
        onsetWindow:this.magnet ? Math.min(0.12,this.step/2) : 0.12});
      const target=this.track.mode==='melody' && result.group ? Math.max(this.position,result.group.end) : this.position;
      const tones=this.chordPitches(target);
      if(tones.length){
        result.hints=[...new Set([...result.hints.filter(p=>tones.includes(p)),...tones])];
        result.detail='Continuação sobre '+this.referenceTrack.name+' · '+tones.map(p=>this.names[p]).join(' / ');
      }
      result.hints=result.hints.filter(p=>this.allowed(p,target));
      return result;
    },
    visible(){return this.notes.filter(n=>n.pitch>=this.base && n.pitch<this.base+12);},
    selection(){return this.notes.find(n=>n.id===this.selected);}
  },
  created(){ this.instrument=new Instrument(); this.held=new Map(); this.serial=0; this.epoch=0; },
  beforeUnmount(){this.stop();this.instrument.close();},
  methods:{
    pc:pitchClass,
    setKey(root,scale){
      this.localRoot=root;this.localScale=scale;
      this.$emit('tonality',{root,scale});
    },
    switchMode(mode){
      if(mode==='auto')this.setKey(null,'auto');
      else this.setKey(this.localRoot ?? 0,this.localScale==='auto'?'major':this.localScale);
    },
    allowed(p,time=this.position){
      const chord=this.chordPitches(time);
      return (!this.manual || this.scales[this.localScale].intervals.includes(pitchClass(p-this.localRoot))) &&
        (!chord.length || chord.includes(this.pc(p)));
    },
    pitchState(p){
      if(!this.allowed(p))return 'locked';
      if(this.guide.hints.includes(this.pc(p)))return 'hint';
      return this.manual?'permitted':'';
    },
    pitchStatus(p){return {locked:'fora da escala',hint:'recomendada',permitted:'permitida'}[this.pitchState(p)] || 'livre';},
    scrollPitch(e){
      if(e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      e.preventDefault();
      if(this.drag)return;
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?324:1);
      this.wheelTravel=(this.wheelTravel || 0)+pixels;
      const lanes=Math.trunc(this.wheelTravel/32);
      this.wheelTravel-=lanes*32;
      this.base=clamp(this.base-lanes,-12,108);
    },
    shortcut(e){
      if(this.drag || e.altKey)return;
      if(e.ctrlKey || e.metaKey){
        const key=e.key.toLowerCase();
        if(key==='z'||key==='y'){
          e.preventDefault();
          if(key==='y'||e.shiftKey)this.restore(this.future,this.past);else this.restore(this.past,this.future);
        }
        return;
      }
      if(e.code==='Space' || e.key==='Delete'){
        e.preventDefault();
        if(e.repeat)return;
        if(e.key==='Delete'){if(this.selection)this.remove();}
        else if(this.playing)this.stop();else this.play();
      }
    },
    quantize(){
      this.stop();
      const aligned=this.notes.map(n=>quantized(n,this.step,this.beats));
      if(this.referenceTrack && aligned.some((n,i)=>n.start!==this.notes[i].start && !this.allowed(n.pitch,n.start))){
        this.message='Essa divisão deslocaria notas para fora do acorde. Escolha uma divisão menor ou selecione Somente escala.';
        return;
      }
      this.remember();this.notes=aligned;
      this.boundaries=[...new Set(this.boundaries.map(t=>snap(t,this.step)))];
      this.position=this.selection?.start ?? snap(this.position,this.step);
      this.message='Inícios e finais alinhados à divisão selecionada.';
    },
    label(p){return this.names[((p%12)+12)%12]+Math.floor(p/12);},
    styleNote(n){return {left:percent(n.start/this.beats),width:percent(n.length/this.beats),top:percent((this.base+11-n.pitch)/12)};},
    async keyDown(e,pitch){
      if(e.button!==0)return;
      const id=e.pointerId, press={};
      e.currentTarget.setPointerCapture(id);
      this.held.set(id,press);
      try {
        const ctx=await this.instrument.unlock();
        if(this.held.get(id)===press)press.release=this.instrument.tone(pitch,ctx.currentTime);
        else if(press.tapped)this.instrument.tone(pitch,ctx.currentTime,0.12);
      } catch {this.message='Confira a saída de áudio do navegador.';}
    },
    keyUp(e){
      const press=this.held.get(e.pointerId);
      if(!press)return;
      press.tapped=e.type==='pointerup';
      press.release?.();this.held.delete(e.pointerId);
    },
    async preview(pitch,velocity=88){
      const epoch=this.epoch;
      try {const ctx=await this.instrument.unlock(); if(epoch===this.epoch)this.instrument.tone(pitch,ctx.currentTime,0.32,velocity);}
      catch {this.message='Áudio indisponível. Confira a saída de som do navegador.';}
    },
    stop(){this.epoch++;this.held.clear();this.halt?.();this.halt=null;this.instrument.silence();this.playing=false;},
    async play(){
      const song=this.tracks.flatMap(t=>t.notes.map(n=>({...n,trackId:t.id}))).sort(byTime);
      if(!song.length && !this.kickGuide && !this.metronome){this.message='Insira notas ou ative o kick guia para ouvir a pulsação.';return;}
      if(!(this.bpm>=40 && this.bpm<=300)){this.message='Escolha um BPM entre 40 e 300.';return;}
      this.stop();const epoch=this.epoch;
      this.playBeat=0;this.playing=true;this.message='';
      try {
        const ctx=await this.instrument.unlock();
        if(epoch!==this.epoch)return;
        this.instrument.mix(this.tracks);
        this.halt=transport(ctx,this.instrument,song,this.beats,this.bpm,()=>this.loop,
          fraction=>{
            this.$refs.head.style.left=percent(fraction);
            this.playBeat=Math.floor(fraction*this.beats);
          },()=>this.stop(),this.kickGuide,this.metronome);
      } catch {this.stop();this.message='Falha ao iniciar o áudio do navegador.';}
    },
    point(e,rect){
      return {time:clamp((e.clientX-rect.left)/rect.width*this.beats,0,this.beats),
        pitch:this.base+11-clamp(Math.floor((e.clientY-rect.top)/rect.height*12),0,11)};
    },
    seek(e){this.position=this.point(e,this.$refs.surface.getBoundingClientRect()).time;this.selected=null;},
    begin(e){
      if(e.button!==0 || this.drag)return;
      this.stop();
      const rect=this.$refs.surface.getBoundingClientRect(), point=this.point(e,rect);
      const el=e.target.closest('[data-id]'), existing=el && this.notes.find(n=>n.id===Number(el.dataset.id));
      e.currentTarget.focus({preventScroll:true});
      if(!existing && !this.allowed(point.pitch,this.magnet?snap(point.time,this.step):point.time)){this.message='Esta nota está fora da escala ou do acorde neste tempo.';return;}
      const kind=existing ? (e.target.hasAttribute('data-resize') ? 'resize' : 'move') : 'draw';
      const start=clamp(point.time,0,this.beats-minLength);
      const note=existing || {id:++this.serial,pitch:point.pitch,start,length:Math.min(0.25,this.beats-start)};
      this.drag={id:e.pointerId,rect,point,kind,note:{...note},x:e.clientX};
      this.draft={...note}; this.message='';
      e.currentTarget.setPointerCapture(e.pointerId);
      this.preview(note.pitch,note.velocity);
    },
    move(e){
      const d=this.drag;if(!d || d.id!==e.pointerId)return;
      const p=this.point(e,d.rect), delta=p.time-d.point.time, n={...d.note};
      if(d.kind==='draw' && Math.abs(e.clientX-d.x)>2){
        n.start=clamp(Math.min(d.note.start,p.time),0,this.beats-minLength);
        n.length=clamp(Math.abs(delta),minLength,this.beats-n.start);
      } else if(d.kind==='resize') n.length=clamp(n.length+delta,minLength,this.beats-n.start);
      else if(d.kind==='move'){n.start=clamp(n.start+delta,0,this.beats-n.length);if(this.allowed(p.pitch,n.start))n.pitch=p.pitch;}
      this.draft=this.magnet && (d.kind==='draw' || Math.abs(delta)>0.000001 || n.pitch!==d.note.pitch)
        ? quantized(n,this.step,this.beats) : n;
    },
    end(e){
      if(!this.drag || this.drag.id!==e.pointerId)return;
      this.move(e);
      const n=this.draft, index=this.notes.findIndex(a=>a.id===n.id);
      if(!this.allowed(n.pitch,n.start) && (index<0 || this.notes[index].pitch!==n.pitch || this.notes[index].start!==n.start)){this.cancel();return;}
      if(index<0 || n.start!==this.notes[index].start || n.pitch!==this.notes[index].pitch || n.length!==this.notes[index].length)this.remember();
      if(index<0)this.notes.push(n);else this.notes[index]=n;
      if(n.pitch!==this.drag.note.pitch)this.preview(n.pitch);
      this.position=n.start; this.selected=n.id;this.cancel();
    },
    cancel(){this.drag=null;this.draft=null;},
    setTime(field,e){
      const n=this.selection, value=e.target.valueAsNumber;
      if(!Number.isFinite(value) || value<(field==='start' ? 0 : minLength)){
        e.target.value=n[field];return;
      }
      if(field==='start' && !this.allowed(n.pitch,value)){e.target.value=n.start;return;}
      this.remember();this.stop();n[field]=value;this.expand(n.start+n.length);this.position=n.start;
    },
    expand(end){this.bars=Math.max(this.bars,Math.ceil(end/4));},
    remove(){this.remember();this.stop();this.notes=this.notes.filter(n=>n.id!==this.selected);this.selected=null;},
    finishChord(){
      const g=this.guide.group;if(!g)return;
      this.remember();this.stop();this.position=Math.ceil(g.end-1e-9);
      if(!this.boundaries.includes(this.position))this.boundaries.push(this.position);
      this.expand(this.position+this.step);this.selected=null;
    },
    insertHint(pc){

      const group=this.guide.group;
      const stacking=this.track.mode!=='melody' && group;
      const start=stacking ? group.start : this.track.mode==='melody' && group ? Math.max(this.position,group.end) : this.position;
      if(!this.allowed(pc,start))return;
      const length=stacking ? group.end-group.start : this.step;
      const anchor=stacking ? Math.min(...group.notes.map(n=>n.pitch)) : this.base;
      let pitch=anchor+pitchClass(pc-anchor);
      if(pitch>119)pitch-=12;
      this.remember();this.stop();this.expand(start+length);
      const note={id:++this.serial,start,length,pitch};
      this.notes.push(note);this.selected=note.id;this.position=start;
      if(!this.pitches.includes(pitch))this.octave=Math.floor(pitch/12);
      this.preview(pitch);
    },
    insertChord(chord){
      if(chord.tones.some(p=>!this.allowed(p))){this.message='O acorde contém notas fora da escala manual.';return;}
      const start=this.guide.group?.end ?? this.position;
      this.remember();this.stop();this.expand(start+1);
      if(!this.boundaries.includes(start))this.boundaries.push(start);
      const base=this.octave*12+chord.root;
      for(const pc of chord.tones){
        let pitch=base+(pc-chord.root+12)%12;
        if(pitch>=120)pitch-=12;
        this.notes.push({id:++this.serial,start,length:1,pitch});
        this.preview(pitch);
      }
      this.position=start;this.selected=null;
    },
    loadNotes(notes,chord){
      if(notes.some((p,i)=>!this.allowed(p,chord?0:i*.25))){this.message='O campo contém notas fora da escala manual. Ajuste as notas ou use o modo automático.';return;}
      this.remember();this.stop();this.boundaries=[];this.position=0;this.selected=null;this.cancel();
      this.notes=(chord ? [...new Set(notes)] : notes).map((pitch,i)=>({id:++this.serial,pitch,start:chord ? 0 : i*0.25,length:chord ? 1 : 0.25}));
      this.expand(chord ? 1 : this.notes.length*0.25);
      this.octave=Math.floor(notes[0]/12);this.message='Notas carregadas.';
    },
    analyze(){
      const chord=this.track.mode!=='melody';
      const notes=chord ? this.guide.group?.notes : [...this.notes].sort(byTime);
      if(!notes?.length){this.message='Selecione um trecho com notas para analisar.';return;}
      this.$emit('analyze_roll',{chord,notes:notes.map(n=>n.pitch)});
    }
  }
};


