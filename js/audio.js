export const scale=[48,50,51,55,57,58,62,63];
export const voiceProfiles=[
  {id:'root',label:'Низкий синус',type:'sine',offset:-12,level:.34,color:'#737854'},
  {id:'breath',label:'Мягкая флейта',type:'triangle',offset:0,level:.24,color:'#947a57'},
  {id:'reed',label:'Язычковый голос',type:'square',offset:0,level:.085,color:'#a14c63'},
  {id:'strings',label:'Двойная струна',type:'sawtooth',offset:7,level:.075,color:'#946992'},
  {id:'bell',label:'FM-колокол',type:'sine',offset:12,level:.14,color:'#6e7299'},
];

export function makeSynth(settings){
  const context=new AudioContext();
  const filter=context.createBiquadFilter();
  const master=context.createGain();
  const air=context.createBiquadFilter();
  const tremolo=context.createGain();
  const tremoloOscillator=context.createOscillator();
  const tremoloDepth=context.createGain();
  const compressor=context.createDynamicsCompressor();
  const analyser=context.createAnalyser();
  const pan=context.createStereoPanner();
  const echo=context.createDelay(1);
  const feedback=context.createGain();
  const echoLevel=context.createGain();
  const room=context.createConvolver();
  const roomLevel=context.createGain();
  const roomImpulse=context.createBuffer(2,Math.floor(context.sampleRate*1.65),context.sampleRate);
  for(let channel=0;channel<2;channel++){
    const data=roomImpulse.getChannelData(channel);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length)**3*.5;
  }
  room.buffer=roomImpulse;
  filter.type='lowpass';
  air.type='highshelf';
  air.frequency.value=1800;
  tremoloOscillator.frequency.value=3.15;
  tremoloOscillator.connect(tremoloDepth).connect(tremolo.gain);
  tremoloOscillator.start();
  analyser.fftSize=1024;
  filter.connect(air).connect(tremolo).connect(master);
  tremolo.connect(echo).connect(echoLevel).connect(master);
  echo.connect(feedback).connect(echo);
  tremolo.connect(room).connect(roomLevel).connect(master);
  master.connect(pan).connect(compressor).connect(analyser).connect(context.destination);
  const voiceAnalysers=[];
  const voiceSamples=new Float32Array(128);
  const voiceActivity=new Float32Array(voiceProfiles.length);
  const mix=voiceProfiles.map(()=>{
    const gain=context.createGain();
    const meter=context.createAnalyser();
    meter.fftSize=voiceSamples.length;
    gain.connect(meter).connect(filter);
    voiceAnalysers.push(meter);
    return gain;
  });
  const vibrato=context.createOscillator(), vibratoDepth=context.createGain();
  vibrato.frequency.value=5.1;
  vibrato.connect(vibratoDepth);
  vibrato.start();

  let soloVoice=null;
  function update(immediate=false){
    const time=context.currentTime;
    const set=(param,value)=>{
      if(immediate)param.setValueAtTime(value,time);
      else param.setTargetAtTime(value,time,.045);
    };
    set(filter.frequency,180*2**(settings.cutoff*5.7));
    set(filter.Q,.15+settings.resonance*10);
    set(master.gain,settings.volume*.8);
    set(air.gain,(settings.air-.38)*23);
    set(tremolo.gain,1-settings.tremolo*.43);
    set(tremoloDepth.gain,settings.tremolo*.43);
    set(pan.pan,settings.pan*2-1);
    set(echo.delayTime,.08+settings.echoTime*.66);
    set(feedback.gain,settings.echo*.57);
    set(echoLevel.gain,settings.echo*.64);
    set(roomLevel.gain,settings.space*.68);
    set(vibratoDepth.gain,settings.vibrato*52);
    voiceProfiles.forEach((voice,index)=>set(mix[index].gain,settings[voice.id]*voice.level*(soloVoice && voice.id!==soloVoice ? .035 : 1)));
  }
  update(true);
  function play(midi,soloVoice,time=context.currentTime){
    const sources=[];
    const envelopes=[];
    voiceProfiles.forEach((voice,index)=>{
      if(soloVoice&&voice.id!==soloVoice)return;
      const frequency=440*2**((midi+voice.offset+(settings.transpose-.5)*24-69)/12);
      const envelope=context.createGain();
      const pluck=voice.id==='bell';
      const attack=.012+settings.attack**2*.72;
      envelope.gain.setValueAtTime(.0001,time);
      envelope.gain.exponentialRampToValueAtTime(1,time+attack*(pluck ? .45 : 1));
      envelope.gain.setTargetAtTime(pluck ? .04 : .24+settings.sustain*.73,time+attack,pluck ? .13 : .10+settings.decay*.73);
      envelope.connect(mix[index]);
      function oscillator(type,detune=0){
        const source=context.createOscillator();
        source.type=type;
        source.frequency.value=frequency;
        source.detune.value=detune;
        vibratoDepth.connect(source.detune);
        sources.push(source);
        return source;
      }
      const carrier=oscillator(voice.type,index===3?-9:0);
      carrier.connect(envelope);
      if(index===3){
        const second=oscillator('sawtooth',11);
        second.connect(envelope);
      }
      if(pluck){
        const modulator=oscillator('sine');
        modulator.frequency.value=frequency*2.71;
        const modulation=context.createGain();
        modulation.gain.setValueAtTime(frequency*1.3,time);
        modulation.gain.setTargetAtTime(frequency*.13,time,.18);
        modulator.connect(modulation).connect(carrier.frequency);
        modulator.addEventListener('ended',()=>modulation.disconnect(),{once:true});
      }
      carrier.addEventListener('ended',()=>envelope.disconnect(),{once:true});
      envelopes.push(envelope);
    });
    for(const source of sources)source.start(time);
    let stopped=false;
    return (at=context.currentTime)=>{
      if(stopped)return;
      stopped=true;
      const now=Math.max(context.currentTime,at);
      const release=now<time?0:.09+settings.release**2*1.8;
      for(const {gain} of envelopes){
        if(typeof gain.cancelAndHoldAtTime==='function')gain.cancelAndHoldAtTime(now);
        else {const level=gain.value;gain.cancelScheduledValues(now);gain.setValueAtTime(level,now)}
        if(release)gain.setTargetAtTime(.0001,now,release/4.5);
      }
      for(const source of sources){
        source.stop(release?now+release+.04:now);
        source.addEventListener('ended',()=>{
          vibratoDepth.disconnect(source.detune);
          source.disconnect();
        },{once:true});
      }
    };
  }
  function getVoiceActivity(){
    voiceAnalysers.forEach((meter,index)=>{
      meter.getFloatTimeDomainData(voiceSamples);
      let energy=0;
      for(const sample of voiceSamples)energy+=sample*sample;
      const level=Math.min(1,Math.sqrt(energy/voiceSamples.length)*13);
      voiceActivity[index]=Math.max(level,voiceActivity[index]*.87);
    });
    return voiceActivity;
  }
  return {context,analyser,play,update,getVoiceActivity,setSolo(voice){soloVoice=voice}};

}


const phraseSteps=8;
const barsPerPart=4;
const partSteps=phraseSteps*barsPerPart;
const arrangement=[
  {roots:[36,36,39,34], melody:[0,-1,3,-1,4,-1,2,-1], articulation:.63},
  {roots:[36,43,39,34], melody:[0,2,-1,4,3,-1,5,2], articulation:.56},
  {roots:[36,39,41,43], melody:[0,3,5,7,6,5,4,3], articulation:.48},
  {roots:[39,34,36,36], melody:[5,-1,3,-1,2,-1,0,-1], articulation:.77},
];

export function startArrangement(synth,onNotes){
  const stepTime=30/104;
  const active=new Set();
  let step=0;
  let next=synth.context.currentTime+.06;
  function note(midi,voice,duration){
    const release=synth.play(midi,voice,next);
    active.add({end:next+stepTime*duration,release});
  }
  function schedule(){
    const now=synth.context.currentTime;
    for(const entry of active){
      if(entry.end>now+.025)continue;
      entry.release(entry.end);
      active.delete(entry);
    }
    if(next<now+.01)next=now+.018;
    while(next<now+.083){
      const part=Math.floor(step/partSteps);
      const section=arrangement[part];
      const position=step%phraseSteps;
      const phrase=Math.floor(step/phraseSteps)%barsPerPart;
      const root=section.roots[phrase];
      const degree=section.melody[position];
      if(position===0||part===2&&position===4)note(root,'root',position===0?2.9:2.1);
      if(degree>=0)note(scale[degree]+12+[0,0,3,-2][phrase],part===2?'reed':'breath',section.articulation);
      if((part>0&&position===2)||(part===2&&position===6))note(root+31,'bell',.9);
      if(part>0&&(position===0||part===2&&position===4))note(root+12,'strings',part===3?4.8:3.4);
      if(degree>=0)onNotes(next,part);
      step=(step+1)%(arrangement.length*partSteps);
      next+=stepTime;
    }
  }
  schedule();
  const timer=setInterval(schedule,25);
  return ()=>{
    clearInterval(timer);
    for(const entry of active)entry.release();
    active.clear();
  };
}
