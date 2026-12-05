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
  props:{names:Array,scales:Object,chords:Array,mode:String,root:Number,scale:String},
  emits:['load_notes','analyze_roll','tonality','composition_mode'],
  template:`<section class="roll panel w-full p-4">
    <h2 class="text-lg font-bold">Piano roll · Criação assistida</h2>
    <div class="roll-tools" role="group" aria-label="Intenção de composição">
      <strong>Estou criando</strong>
      <button v-for="(title,id) in modes" :aria-pressed="mode===id" @click="$emit('composition_mode',{mode:id})">{{title}}</button>
    </div>
    <p class="muted">Arraste para desenhar, mover ou ajustar a borda direita da nota. Role sobre a grade para percorrer as oitavas. Com a grade em foco, Espaço toca ou para e Delete exclui a seleção.</p>
    <div class="roll-tools">
      <label>Oitava FL <select v-model.number="octave"><option v-for="o in octaves" :value="o">{{o}}</option></select></label>
      <label>BPM <input type="number" min="40" max="300" v-model.number="bpm" :disabled="playing"></label>
      <button class="transport-button" @click="playing ? stop() : play()">{{playing ? '■ Parar' : '▶ Tocar composição'}}</button>
      <label><input type="checkbox" v-model="loop" :disabled="playing"> Repetir</label>
      <button @click="stop(); bars++">+ Compasso</button>
    </div>
    <div class="roll-tools">
      <label>Contexto tonal <select :value="manual?'manual':'auto'" @change="switchMode($event.target.value)">
        <option value="auto">Automático</option><option value="manual">Manual</option></select></label>
      <label>Tônica <select :value="localRoot ?? ''" @change="setKey(Number($event.target.value),localScale==='auto'?'major':localScale)">
        <option value="" disabled>Detectar</option><option v-for="(name,i) in names" :value="i">{{name}}</option></select></label>
      <label>Escala <select :value="localScale" @change="setKey(localRoot ?? 0,$event.target.value)">
        <option value="auto" disabled>Detectar</option><option v-for="(s,id) in scales" :value="id">{{s.name}}</option></select></label>
    </div>
    <div class="roll-tools">
      <label>Divisão <select v-model.number="division"><option v-for="d in [2,4,8,16,32,64]" :value="d">1/{{d}}</option></select></label>
      <label>Ritmo da grade <select v-model="rhythm"><option value="straight">Reto</option><option value="triplet">Tercinas</option></select></label>
      <label>Zoom horizontal <select v-model.number="zoom"><option v-for="z in [1,2,4,8]" :value="z">{{z}}×</option></select></label>
      <label><input type="checkbox" v-model="magnet"> Encaixar ao editar</label>
      <button :disabled="!notes.length" @click="quantize">Quantizar composição</button>
    </div>
    <div class="pitch-legend"><span v-if="manual" class="permitted">Permitida</span><span v-if="manual" class="locked">Fora da escala</span><span class="hint">Recomendada</span></div>
    <div class="roll-scroll" @wheel="scrollPitch"><div class="roll-layout" :style="{minWidth:(64+bars*380*zoom)+'px',width:'calc('+zoom*100+'% - '+(zoom-1)*60+'px)'}">
      <div class="roll-keys"><div class="ruler"></div><button v-for="p in pitches" :key="p" :class="[{black:[1,3,6,8,10].includes(pc(p))},pitchState(p)]"
      @pointerdown="keyDown($event,p)" @pointerup="keyUp" @pointercancel="keyUp" @lostpointercapture="keyUp"
      @click="$event.detail===0 && preview(p)" :aria-label="'Ouvir '+label(p)+' · '+pitchStatus(p)">{{label(p)}}</button></div>
      <div class="roll-tracks">
        <div class="ruler" @pointerdown="seek"><span v-for="b in beats">{{(b-1)%4===0 ? 'C'+(1+(b-1)/4) : (b-1)%4+1}}</span></div>
        <div class="roll-surface" ref="surface" tabindex="0" aria-label="Grade de edição musical" @keydown="shortcut"
          :style="{'--beat':(100/beats)+'%', '--division':(100*step/beats)+'%'}" @pointerdown="begin" @pointermove="move" @pointerup="end" @pointercancel="cancel">
          <div v-for="p in pitches" class="roll-lane" :class="pitchState(p)" :title="label(p)+' · '+pitchStatus(p)"></div>
          <div v-for="n in visible" :key="n.id" class="roll-note" :class="{selected:selected===n.id}" :style="styleNote(n)" :data-id="n.id" :title="label(n.pitch)">
            {{label(n.pitch)}}<i data-resize></i>
          </div>
          <div v-if="draft" class="roll-note ghost" :style="styleNote(draft)"></div>
          <div class="mark" :style="{left:posPercent}"></div><div class="playhead" ref="head" v-show="playing"></div>
        </div>
      </div>
    </div></div>
    <div class="roll-tools" v-if="selection">
      <strong>{{label(selection.pitch)}}</strong>
      <label>Início (tempos) <input type="number" step="any" min="0" :value="selection.start" @change="setTime('start',$event)"></label>
      <label>Duração (tempos) <input type="number" step="any" min="0.01" :value="selection.length" @change="setTime('length',$event)"></label>
      <button @click="remove">Excluir nota</button>
    </div>
    <div class="roll-guide">
      <span>{{guide.context}}</span>
      <div>{{guide.detail}}
        <button v-for="p in guide.hints" class="roll-suggestion" :title="'Inserir '+names[p]" @click="insertHint(p)">{{names[p]}} {{guide.reasons[p] || ''}}</button>
      </div>
      <small>As pistas destacadas sugerem alturas. Clique na régua para escolher o ponto de criação.</small>
      <div class="roll-tools">
        <button :disabled="!guide.group" @click="finishChord">{{mode==='melody' ? 'Concluir nota' : 'Concluir acorde'}} · avançar ao próximo tempo</button>
        <span>Compasso {{Math.floor(position/4)+1}} · tempo {{Number((position%4+1).toFixed(2))}}</span>
        <template v-if="mode!=='melody' && guide.next.length"><span>Inserir próximo acorde</span>
        <button v-for="c in guide.next" @click="insertChord(c)">{{c.degree}} · {{c.name}} · {{c.action}}</button></template>
      </div>
      <div v-if="mode!=='melody' && guide.history.length">Progressão: {{guide.history.join(' → ')}}</div>
      <details v-if="mode!=='melody' && guide.palette.length"><summary>Compor por graus</summary>
        <div class="roll-tools"><button v-for="c in guide.palette" @click="insertChord(c)">{{c.degree}} · {{c.name}} ({{c.quality}})<br><small>{{c.functionName}}</small></button></div>
      </details>
    </div>
    <div class="roll-tools"><button @click="$emit('load_notes')">Carregar notas do campo</button>
      <button @click="analyze">{{mode==='melody' ? 'Analisar melodia' : 'Analisar acorde atual'}}</button>
      <span role="status">{{message}}</span></div>
  </section>`,
  data() {
    return {notes:[],boundaries:[],position:0,selected:null,draft:null,bars:1,bpm:128,loop:false,playing:false,
      base:60,octaves:Array.from({length:11},(_,i)=>i-1),localRoot:this.root,localScale:this.scale,
      modes:{melody:'Melodia',chord:'Acorde',harmony:'Harmonia / progressão'},
      division:16,rhythm:'straight',zoom:1,magnet:false,message:''};
  },
  watch:{
    root(value){this.localRoot=value;},
    scale(value){this.localScale=value;}
  },
  computed:{
    octave:{get(){return Math.floor(this.base/12);},set(o){this.base=o*12;}},
    pitches(){return Array.from({length:12},(_,i)=>this.base+11-i);},
    manual(){return this.localRoot!=null && this.localScale!=='auto';},
    beats(){return this.bars*4;},
    step(){return 4/this.division*(this.rhythm==='triplet'?2/3:1);},
    posPercent(){return percent(this.position/this.beats);},
    guide(){
      const result=assist(this.notes,this.position,this.boundaries,{root:this.localRoot,scale:this.localScale,
        scales:this.scales,chords:this.chords,names:this.names,mode:this.mode,
        onsetWindow:this.magnet ? Math.min(0.12,this.step/2) : 0.12});
      result.hints=result.hints.filter(p=>this.allowed(p));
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
    allowed(p){return !this.manual || this.scales[this.localScale].intervals.includes(pitchClass(p-this.localRoot));},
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
      if(this.drag || e.ctrlKey || e.altKey || e.metaKey)return;
      if(e.code==='Space' || e.key==='Delete'){
        e.preventDefault();
        if(e.repeat)return;
        if(e.key==='Delete'){if(this.selection)this.remove();}
        else if(this.playing)this.stop();else this.play();
      }
    },
    quantize(){
      this.stop();
      this.notes=this.notes.map(n=>quantized(n,this.step,this.beats));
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
    async preview(pitch){
      const epoch=this.epoch;
      try {const ctx=await this.instrument.unlock(); if(epoch===this.epoch)this.instrument.tone(pitch,ctx.currentTime,0.32);}
      catch {this.message='Áudio indisponível. Confira a saída de som do navegador.';}
    },
    stop(){this.epoch++;this.held.clear();this.halt?.();this.halt=null;this.instrument.silence();this.playing=false;},
    async play(){
      if(!this.notes.length || !(this.bpm>=40 && this.bpm<=300)){this.message='Insira notas e escolha um BPM entre 40 e 300.';return;}
      this.stop();const epoch=this.epoch;
      this.playing=true;this.message='';
      try {
        const ctx=await this.instrument.unlock();
        if(epoch!==this.epoch)return;
        this.halt=transport(ctx,this.instrument,[...this.notes].sort(byTime),this.beats,this.bpm,()=>this.loop,
          fraction=>{this.$refs.head.style.left=percent(fraction);},()=>this.stop());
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
      if(!existing && !this.allowed(point.pitch)){this.message='Esta nota está fora da escala selecionada.';return;}
      const kind=existing ? (e.target.hasAttribute('data-resize') ? 'resize' : 'move') : 'draw';
      const start=clamp(point.time,0,this.beats-minLength);
      const note=existing || {id:++this.serial,pitch:point.pitch,start,length:Math.min(0.25,this.beats-start)};
      this.drag={id:e.pointerId,rect,point,kind,note:{...note},x:e.clientX};
      this.draft={...note}; this.message='';
      this.selected=note.id;this.position=note.start;
      e.currentTarget.setPointerCapture(e.pointerId);
      this.preview(note.pitch);
    },
    move(e){
      const d=this.drag;if(!d || d.id!==e.pointerId)return;
      const p=this.point(e,d.rect), delta=p.time-d.point.time, n={...d.note};
      if(d.kind==='draw' && Math.abs(e.clientX-d.x)>2){
        n.start=clamp(Math.min(d.note.start,p.time),0,this.beats-minLength);
        n.length=clamp(Math.abs(delta),minLength,this.beats-n.start);
      } else if(d.kind==='resize') n.length=clamp(n.length+delta,minLength,this.beats-n.start);
      else if(d.kind==='move'){n.start=clamp(n.start+delta,0,this.beats-n.length);if(this.allowed(p.pitch))n.pitch=p.pitch;}
      this.draft=this.magnet && (d.kind==='draw' || Math.abs(delta)>0.000001 || n.pitch!==d.note.pitch)
        ? quantized(n,this.step,this.beats) : n;
    },
    end(e){
      if(!this.drag || this.drag.id!==e.pointerId)return;
      this.move(e);
      const n=this.draft, index=this.notes.findIndex(a=>a.id===n.id);
      if(!this.allowed(n.pitch) && (index<0 || this.notes[index].pitch!==n.pitch)){this.cancel();return;}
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
      this.stop();n[field]=value;this.expand(n.start+n.length);this.position=n.start;
    },
    expand(end){this.bars=Math.max(this.bars,Math.ceil(end/4));},
    remove(){this.stop();this.notes=this.notes.filter(n=>n.id!==this.selected);this.selected=null;},
    finishChord(){
      const g=this.guide.group;if(!g)return;
      this.stop();this.position=Math.ceil(g.end-1e-9);
      if(!this.boundaries.includes(this.position))this.boundaries.push(this.position);
      this.expand(this.position+this.step);this.selected=null;
    },
    insertHint(pc){
      if(!this.allowed(pc))return;
      const group=this.guide.group;
      const stacking=this.mode!=='melody' && group;
      const start=stacking ? group.start : this.mode==='melody' && group ? group.end : this.position;
      const length=stacking ? group.end-group.start : this.step;
      const anchor=stacking ? Math.min(...group.notes.map(n=>n.pitch)) : this.base;
      let pitch=anchor+pitchClass(pc-anchor);
      if(pitch>119)pitch-=12;
      this.stop();this.expand(start+length);
      const note={id:++this.serial,start,length,pitch};
      this.notes.push(note);this.selected=note.id;this.position=start;
      if(!this.pitches.includes(pitch))this.octave=Math.floor(pitch/12);
      this.preview(pitch);
    },
    insertChord(chord){
      if(chord.tones.some(p=>!this.allowed(p))){this.message='O acorde contém notas fora da escala manual.';return;}
      const start=this.guide.group?.end ?? this.position;
      this.stop();this.expand(start+1);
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
      if(notes.some(p=>!this.allowed(p))){this.message='O campo contém notas fora da escala manual. Ajuste as notas ou use o modo automático.';return;}
      this.stop();this.boundaries=[];this.position=0;this.selected=null;this.cancel();
      this.notes=(chord ? [...new Set(notes)] : notes).map((pitch,i)=>({id:++this.serial,pitch,start:chord ? 0 : i*0.25,length:chord ? 1 : 0.25}));
      this.bars=Math.max(1,Math.ceil(this.notes.length*(chord ? 0 : 0.25)/4));
      this.octave=Math.floor(notes[0]/12);this.message='Notas carregadas.';
    },
    analyze(){
      const chord=this.mode!=='melody';
      const notes=chord ? this.guide.group?.notes : [...this.notes].sort(byTime);
      if(!notes?.length){this.message='Selecione um trecho com notas para analisar.';return;}
      this.$emit('analyze_roll',{chord,notes:notes.map(n=>n.pitch)});
    }
  }
};

