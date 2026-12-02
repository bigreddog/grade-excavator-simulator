export class EngineAudio {
  start() {
    if (this.context) { this.context.resume().catch(()=>{}); return; }
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    this.context=new Audio();
    const ctx=this.context;
    this.output=ctx.createGain(); this.output.gain.value=0; this.output.connect(ctx.destination);
    const filter=ctx.createBiquadFilter(); filter.type='lowpass'; filter.frequency.value=205; filter.Q.value=.7;
    filter.connect(this.output);
    this.engine=ctx.createOscillator(); this.engine.type='sawtooth'; this.engine.frequency.value=35;
    this.engine.connect(filter); this.engine.start();
    this.pumps=ctx.createOscillator(); this.pumps.type='triangle'; this.pumps.frequency.value=95;
    this.pumpGain=ctx.createGain(); this.pumpGain.gain.value=0;
    this.pumps.connect(this.pumpGain); this.pumpGain.connect(this.output); this.pumps.start();
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate), data=buffer.getChannelData(0);
    let last=0;
    for (let i=0;i<data.length;i++) { last=.92*last+.08*(Math.random()*2-1); data[i]=last; }
    const noise=ctx.createBufferSource(); noise.buffer=buffer; noise.loop=true;
    this.noiseGain=ctx.createGain(); this.noiseGain.gain.value=0;
    noise.connect(this.noiseGain); this.noiseGain.connect(this.output); noise.start();
    ctx.resume().catch(()=>{});
  }

  update(machine, enabled, paused, step=0) {
    if (!this.context) return;
    const time=this.context.currentTime;
    this.output.gain.setTargetAtTime(enabled&&!paused ? .115 : 0,time,.12);
    this.engine.frequency.setTargetAtTime(27+machine.engine*16,time,.09);
    this.pumps.frequency.setTargetAtTime(65+machine.pressure*135,time,.055);
    this.pumpGain.gain.setTargetAtTime(machine.pressure*.13,time,.10);
    const movement=Math.abs(machine.speedL)+Math.abs(machine.speedR);
    this.noiseGain.gain.setTargetAtTime(movement*.073+(machine.contact==='BREAKING ROCK'?(Math.sin(step*101)>.15?.5:.03):0),time,.04);
  }
}
