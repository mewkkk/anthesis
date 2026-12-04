import {projectLandmark} from './plant.js';

const scanLandmark=[.205,.62,-.13];
const centerLandmark=[0,.40,0];
const seedNotes=[0,3,2,5,4,3,6,7];
const enabledSeeds=[true,false,true,false,false,true,false,false];

export function createPerformance({getSynth,onPulse,setScan,showError,scale}){
  const sequencer=document.querySelector('#sequence');
  const seedPattern=document.querySelector('#seed-pattern');
  const scanSwitch=document.querySelector('#scan-switch');
  const scanReticle=document.querySelector('#scan-reticle');
  const scanPreview=document.querySelector('#scan-preview');
  const preview=scanPreview.getContext('2d');
  const pollenCanvas=document.querySelector('#pollen-trails');
  const pollen=pollenCanvas.getContext('2d');
  const notes=[...enabledSeeds];
  const pitches=[...seedNotes];
  function updateSeed(button,index){
    button.setAttribute('aria-pressed',String(notes[index]));
    button.setAttribute('aria-label',`Семя ${index+1}, ступень ${pitches[index]+1}. Стрелки вверх и вниз меняют высоту`);
    button.style.setProperty('--pitch',pitches[index]);
  }
  async function auditionSeed(index){
    try{
      const instrument=await getSynth();
      const release=instrument.play(scale[pitches[index]]+12,'bell');
      setTimeout(release,190);
      onPulse();
    }catch(error){showError('Не удалось воспроизвести ноту.')}
  }
  const presses=Array.from({length:notes.length},(_,index)=>{
    const button=document.createElement('button');
    button.type='button';
    button.className='seed-button';
    let drag;
    let suppressClick=false;
    updateSeed(button,index);
    button.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      drag={id:event.pointerId,y:event.clientY,pitch:pitches[index],changed:false};
      suppressClick=false;
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove',event=>{
      if(event.pointerId!==drag?.id)return;
      const shift=Math.round((drag.y-event.clientY)/11);
      if(!shift&&!drag.changed)return;
      drag.changed=true;
      pitches[index]=Math.max(0,Math.min(scale.length-1,drag.pitch+shift));
      notes[index]=true;
      updateSeed(button,index);
    });
    button.addEventListener('lostpointercapture',event=>{
      if(event.pointerId!==drag?.id)return;
      suppressClick=drag.changed;
      drag=null;
      if(suppressClick)auditionSeed(index);
    });
    button.addEventListener('click',event=>{
      if(suppressClick&&event.detail!==0){suppressClick=false;return}
      suppressClick=false;
      notes[index]=!notes[index];
      updateSeed(button,index);
      if(notes[index]&&timer===undefined)auditionSeed(index);
    });
    button.addEventListener('keydown',event=>{
      if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return;
      event.preventDefault();
      pitches[index]=Math.max(0,Math.min(scale.length-1,pitches[index]+(event.key==='ArrowUp'?1:-1)));
      notes[index]=true;
      updateSeed(button,index);
      if(!event.repeat)auditionSeed(index);
    });
    seedPattern.append(button);
    return button;
  });
  let timer,nextBeat,synth,beatIndex=0,highlight=-1;
  let activeNotes=[];
  let scanEnabled=false,needleOffset=0,nextPreview=0;
  let lastBurst=0;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const particles=[];

  function schedulePattern(){
    const now=synth.context.currentTime;
    activeNotes=activeNotes.filter(note=>{
      if(note.end>now+.025)return true;
      note.release(note.end);
      return false;
    });
    if(nextBeat<now)nextBeat=now+.018;
    while(nextBeat<now+.080){
      highlight=beatIndex;
      if(notes[beatIndex]){
        const midi=scale[pitches[beatIndex]]+12;
        activeNotes.push({end:nextBeat+.17,release:synth.play(midi,'bell',nextBeat)});
        onPulse();
      }
      beatIndex=(beatIndex+1)%notes.length;
      nextBeat+=30/104;
    }
  }

  sequencer.addEventListener('click',async ()=>{
    if(timer!==undefined){
      clearInterval(timer);
      timer=undefined;
      activeNotes.forEach(note=>note.release());
      activeNotes=[];
      highlight=-1;
      sequencer.setAttribute('aria-pressed','false');
      return;
    }
    sequencer.disabled=true;
    try{
      synth=await getSynth();
      beatIndex=0;
      nextBeat=synth.context.currentTime+.06;
      schedulePattern();
      timer=setInterval(schedulePattern,25);
      sequencer.setAttribute('aria-pressed','true');
    }catch(error){
      console.error(error);
      showError('Не удалось запустить секвенсор.');
    }finally{
      sequencer.disabled=false;
    }
  });

  scanSwitch.addEventListener('click',()=>{
    scanEnabled=!scanEnabled;
    scanSwitch.setAttribute('aria-pressed',String(scanEnabled));
    setScan(Number(scanEnabled));
  });
  scanSwitch.addEventListener('pointermove',event=>{
    const bounds=scanSwitch.getBoundingClientRect();
    needleOffset=(event.clientX-bounds.left)/bounds.width-.5;
  });
  scanSwitch.addEventListener('pointerleave',()=>{needleOffset=0});

  function updateScan(time,projection,flower,width,height){
    const landmark=[scanLandmark[0]+needleOffset*.44,scanLandmark[1],scanLandmark[2]];
    const [x,y]=projectLandmark(landmark,projection,width,height);
    scanReticle.style.left=`${x}px`;
    scanReticle.style.top=`${y}px`;
    scanReticle.classList.toggle('scanning',scanEnabled);
    if(time<nextPreview||!flower.width)return;
    nextPreview=time+.085;
    const pixelRatio=flower.width/width;
    const cropWidth=Math.min(flower.width,118*pixelRatio),cropHeight=cropWidth;
    const left=Math.max(0,Math.min(flower.width-cropWidth,x*pixelRatio-cropWidth/2));
    const top=Math.max(0,Math.min(flower.height-cropHeight,y*pixelRatio-cropHeight/2));
    preview.clearRect(0,0,scanPreview.width,scanPreview.height);
    preview.filter=scanEnabled?'contrast(1.25) saturate(.82)':'contrast(1.13) saturate(1.12)';
    preview.drawImage(flower,left,top,cropWidth,cropHeight,0,0,scanPreview.width,scanPreview.height);
  }

  function scatterPollen(x,y,time){
    if(reducedMotion.matches)return;
    for(let index=0;index<10;index++){
      const angle=Math.random()*Math.PI*2;
      const speed=22+Math.random()*106;
      particles.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-34,time,radius:1+Math.random()*2.2});
    }
  }

  function drawPollen(time,energy,projection,width,height){
    if(pollenCanvas.width!==width||pollenCanvas.height!==height){
      pollenCanvas.width=width;
      pollenCanvas.height=height;
    }
    pollen.clearRect(0,0,width,height);
    if(energy>.31&&time-lastBurst>.23){
      lastBurst=time;
      const [x,y]=projectLandmark(centerLandmark,projection,width,height);
      scatterPollen(x,y,time);
    }
    pollen.fillStyle=scanEnabled?'#b8f5ff':'#fff0aa';
    for(let index=particles.length-1;index>=0;index--){
      const particle=particles[index];
      const age=time-particle.time;
      if(age>1.17){particles.splice(index,1);continue}
      pollen.globalAlpha=(1-age/1.17)*.8;
      pollen.beginPath();
      pollen.arc(particle.x+particle.vx*age,particle.y+particle.vy*age+age*age*15,particle.radius,0,Math.PI*2);
      pollen.fill();
    }
    pollen.globalAlpha=1;
  }

  return {scatterPollen, draw(time,energy,projection,flower){
    presses.forEach((button,index)=>button.classList.toggle('is-playing',index===highlight));
    if(!projection)return;
    const width=flower.clientWidth,height=flower.clientHeight;
    if(!width||!height)return;
    updateScan(time,projection,flower,width,height);
    drawPollen(time,energy,projection,width,height);
  }};
}
