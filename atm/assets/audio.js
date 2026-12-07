export class Instrument {
  constructor() { this.voices=new Set(); this.buses=new Map(); }

  async unlock() {
    const Context=window.AudioContext || window.webkitAudioContext;
    if (!this.context) {
      this.context=new Context();
      this.output=this.context.createDynamicsCompressor();
      this.output.connect(this.context.destination);
    }
    if (this.context.state!=='running') await this.context.resume();
    return this.context;
  }

  mix(tracks) {
    if(!this.context)return;
    const solo=tracks.some(t=>t.solo);
    for(const track of tracks){
      if(!this.buses.has(track.id)){
        const bus=this.context.createGain();
        bus.connect(this.output);this.buses.set(track.id,bus);
      }
      this.buses.get(track.id).gain.setTargetAtTime(Number(!solo || track.solo),this.context.currentTime,0.005);
    }
  }

  tone(pitch,start,duration=null,velocity=88,trackId=null) {
    const ctx=this.context;
    const frequency=440 * 2 ** ((pitch-69)/12);
    const decay=Math.min(9,Math.max(1.2,4.6 * 2 ** ((60-pitch)/48)));
    const body=ctx.createGain(), damper=ctx.createGain(), brightness=ctx.createBiquadFilter();
    brightness.type='lowpass';
    const ceiling=ctx.sampleRate*0.44;
    brightness.frequency.setValueAtTime(Math.min(ceiling,frequency*10+1800),start);
    brightness.frequency.exponentialRampToValueAtTime(Math.min(ceiling,frequency*2.4+500),start+0.65);
    brightness.Q.value=0.55;
    body.gain.setValueAtTime(0,start);
    body.gain.linearRampToValueAtTime(0.16,start+0.005);
    body.gain.exponentialRampToValueAtTime(0.074,start+0.18);
    body.gain.exponentialRampToValueAtTime(0.0001,start+decay);
    const dynamic=ctx.createGain();
    dynamic.gain.value=(velocity/88)**1.6;
    brightness.connect(body).connect(damper).connect(dynamic).connect(this.buses.get(trackId) ?? this.output);

    // Two unison strings beat slowly. A short, slightly inharmonic strike
    // adds the hammer attack, then leaves the darker sustained strings.
    this.stringWave ??= ctx.createPeriodicWave(new Float32Array(9),
      Float32Array.from([0,1,0.48,0.30,0.16,0.11,0.08,0.04,0.025]));
    const strings=[-1.6,1.6].map(cents=>{
      const string=ctx.createOscillator();
      string.setPeriodicWave(this.stringWave);
      string.frequency.value=frequency;
      string.detune.value=cents;
      string.connect(brightness);
      return string;
    });
    const hammer=ctx.createOscillator(), impact=ctx.createGain();
    hammer.frequency.value=Math.min(ceiling,frequency*3.015);
    impact.gain.setValueAtTime(0,start);
    impact.gain.linearRampToValueAtTime(0.045,start+0.002);
    impact.gain.exponentialRampToValueAtTime(0.0001,start+0.065);
    hammer.connect(impact).connect(damper);
    hammer.start(start);hammer.stop(start+0.07);
    const naturalEnd=start+decay+0.02;
    for(const string of strings){string.start(start);string.stop(naturalEnd);}

    const release=(at=ctx.currentTime)=>{
      if(!this.voices.has(release))return;
      damper.gain.cancelScheduledValues(at);
      damper.gain.setTargetAtTime(0,at,0.028);
      for(const string of strings)string.stop(Math.min(naturalEnd,at+0.16));
    };
    this.voices.add(release);
    strings[1].onended=()=>{
      this.voices.delete(release);
      for(const node of [...strings,hammer,impact,brightness,body,damper,dynamic])node.disconnect();
    };
    if(duration!==null)release(start+duration);
    return release;
  }

  kick(start,accent) {
    this.pulse(start,accent,false);
  }

  pulse(start,accent,click) {
    const ctx=this.context, osc=ctx.createOscillator(), gain=ctx.createGain();
    const length=click ? 0.04 : 0.17;
    osc.frequency.setValueAtTime(click ? (accent ? 1650 : 1100) : 145,start);
    if(!click)osc.frequency.exponentialRampToValueAtTime(49,start+0.065);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(accent ? 0.32 : 0.25,start+0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001,start+length);
    osc.connect(gain).connect(this.output);
    const release=()=>osc.stop();
    this.voices.add(release);
    osc.onended=()=>{this.voices.delete(release);osc.disconnect();gain.disconnect();};
    osc.start(start);osc.stop(start+length+0.01);
  }

  silence() { for (const release of this.voices) release(); }
  close() { this.silence(); this.context?.close(); }
}

// Schedule against the audio clock. The visual playhead never drives timing.
export function transport(ctx, instrument, notes, beats, bpm, repeating, draw, done, kickGuide=false,metronome=false) {
  const unit=60/bpm, origin=ctx.currentTime+0.04, cycle=beats*unit;
  let index=0, lap=0, frame;
  const events=kickGuide || metronome ? [...notes,...Array.from({length:beats},(_,start)=>({start,pulse:true}))]
    .sort((a,b)=>a.start-b.start) : notes;
  function schedule() {
    while ((lap===0 || repeating()) && origin+lap*cycle+events[index].start*unit <= ctx.currentTime+0.12) {
      const note=events[index], time=origin+lap*cycle+note.start*unit;
      if (note.pulse) {
        if(time>=ctx.currentTime-0.02){
          const at=Math.max(time,ctx.currentTime),accent=note.start%4===0;
          if(kickGuide)instrument.kick(at,accent);
          if(metronome)instrument.pulse(at,accent,true);
        }
      } else if (time+note.length*unit>ctx.currentTime)
        instrument.tone(note.pitch,Math.max(time,ctx.currentTime),time+note.length*unit-Math.max(time,ctx.currentTime),note.velocity,note.trackId);
      if (++index===events.length) { index=0; lap++; }
    }
  }
  let lastLap=0;
  function paint() {
    const elapsed=Math.max(0,ctx.currentTime-origin), nowLap=Math.floor(elapsed/cycle);
    if (nowLap>lastLap && !repeating()) { done(); return; }
    lastLap=nowLap;
    draw((elapsed%cycle)/cycle);
    frame=requestAnimationFrame(paint);
  }
  schedule();
  const timer=setInterval(schedule,30);
  frame=requestAnimationFrame(paint);
  return ()=>{ clearInterval(timer); cancelAnimationFrame(frame); instrument.silence(); };
}

