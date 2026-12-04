export class Instrument {
  constructor() { this.voices=new Set(); }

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

  tone(pitch,start,duration=null) {
    const ctx=this.context, osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.type='triangle';
    osc.frequency.value=440 * 2 ** ((pitch-69)/12);
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(0.23,start+Math.min((duration ?? 1)/2,0.008));
    if (duration!==null) {
      gain.gain.setValueAtTime(0.23,start+Math.max(duration/2,duration-0.035));
      gain.gain.exponentialRampToValueAtTime(0.001,start+duration);
    }
    osc.connect(gain).connect(this.output);
    this.voices.add(osc);
    osc.onended=()=>{ this.voices.delete(osc); osc.disconnect(); gain.disconnect(); };
    osc.start(start);
    if (duration!==null) osc.stop(start+duration);
    return () => {
      const now=ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.001,now,0.008);
      osc.stop(now+0.04);
    };
  }

  silence() { for (const voice of this.voices) voice.stop(); }
  close() { this.silence(); this.context?.close(); }
}

// Schedule against the audio clock. The visual playhead never drives timing.
export function transport(ctx, instrument, notes, beats, bpm, repeating, draw, done) {
  const unit=60/bpm, origin=ctx.currentTime+0.04, cycle=beats*unit;
  let index=0, lap=0, frame;
  function schedule() {
    while ((lap===0 || repeating()) && origin+lap*cycle+notes[index].start*unit <= ctx.currentTime+0.12) {
      const note=notes[index], time=origin+lap*cycle+note.start*unit;
      if (time+note.length*unit>ctx.currentTime)
        instrument.tone(note.pitch,Math.max(time,ctx.currentTime),time+note.length*unit-Math.max(time,ctx.currentTime));
      if (++index===notes.length) { index=0; lap++; }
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
