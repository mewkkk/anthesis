import {makeScene,projectLandmark,petalPalettes} from './plant.js';
import {makeSynth,scale,startArrangement,voiceProfiles} from './audio.js';
import {createControls} from './controls.js';
import {createPerformance} from './performance.js';

const settings={
  root:.57,breath:.66,reed:.29,strings:.38,bell:.44,
  cutoff:.64,resonance:.18,vibrato:.11,transpose:.50,tremolo:.05,air:.38,
  attack:.11,decay:.35,sustain:.52,release:.38,
  echo:.16,echoTime:.38,space:.24,pan:.50,volume:.64,
  palette:0,glow:.12,colorReach:.59,openness:1,bloomResponse:.67,height:.43,spread:.56,twist:.025,wind:.13,scan:0,
};
const target={...settings};
const flowerCanvas=document.querySelector('#flower');
const stemShadow=document.querySelector('#stem-shadow');
const playArea=document.querySelector('#play-area');
const message=document.querySelector('#message');
const composition=document.querySelector('#composition');
const samples=new Float32Array(1024);
const sounding=new Map();
let synth,render,preview,previewTimer,previewRequest=0,pulse=0,pose=0,alertTimer;
let sceneError='';
let stopArrangement, arrangementEvent, arrangementEnergy=0;

function showMessage(text){
  clearTimeout(alertTimer);
  message.textContent=text;
  alertTimer=setTimeout(()=>{message.textContent=sceneError},4000);
}
makeScene(flowerCanvas).then(result=>{render=result}).catch(error=>{
  console.error(error);
  sceneError='Не удалось открыть 3D-сцену. Проверьте поддержку WebGL 2.';
  message.textContent=sceneError;
});

async function wake(){
  synth??=makeSynth(settings);
  if(synth.context.state!=='running')await synth.context.resume();
}

async function toggleComposition(){
  if(composition.disabled)return;
  if(stopArrangement){
    stopArrangement();
    stopArrangement=null;
    arrangementEvent=null;
    composition.setAttribute('aria-pressed','false');
    composition.setAttribute('aria-label','Запустить композицию');
    return;
  }
  composition.disabled=true;
  try{
    await wake();
    releaseAudition();
    stopArrangement=startArrangement(synth,(time,part)=>{arrangementEvent={time,part}});
    composition.setAttribute('aria-pressed','true');
    composition.setAttribute('aria-label','Остановить композицию');
  }catch(error){
    console.error(error);
    showMessage('Не удалось запустить композицию.');
  }finally{
    composition.disabled=false;
  }
}
composition.addEventListener('click',toggleComposition);

function releaseAudition(){
  previewRequest++;
  synth?.setSolo(null);
  clearTimeout(previewTimer);
  preview?.();
  preview=null;
}

function audition(key,hold){
  const voice=voiceProfiles.some(profile=>profile.id===key);
  if(stopArrangement){
    if(voice&&hold)synth.setSolo(key);
    return;
  }
  if(sounding.size)return;
  releaseAudition();
  const request=previewRequest;
  wake().then(()=>{
    if(request!==previewRequest||sounding.size||stopArrangement)return;
    for(const parameter of ['attack','decay','sustain','release','transpose']){
      settings[parameter]=target[parameter];
    }
    preview=synth.play(voice?57:55,voice?key:undefined);
    pulse=Math.max(.56,pulse);
    previewTimer=setTimeout(releaseAudition,hold?2400:640);
  }).catch(()=>showMessage('Звуковой движок недоступен.'));
}
const drawControls=createControls(target,voiceProfiles,petalPalettes,{audition,releaseAudition});

function startNote(source,index){
  if(sounding.get(source)?.index===index)return;
  endNote(source);
  releaseAudition();
  const pending={index};
  sounding.set(source,pending);
  pulse=1;
  wake().then(()=>{
    const active=sounding.get(source);
    if(active===pending)pending.release=synth.play(scale[index]);
    else if(!active&&pending.tapped)setTimeout(synth.play(scale[index]),115);
  }).catch(()=>{
    if(sounding.get(source)===pending)sounding.delete(source);
    showMessage('Звуковой движок недоступен.');
  });
}
function endNote(source,allowTap=false){
  const active=sounding.get(source);
  if(!active)return;
  if(active.release)active.release();
  else active.tapped=allowTap;
  sounding.delete(source);
}
const keyCodes=['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK'];
window.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.metaKey||event.altKey||event.target.matches('input:not([type=range]),[contenteditable]'))return;
  if(event.code==='Space'&&!event.target.matches('input,button,[contenteditable]')){
    event.preventDefault();
    if(!event.repeat)toggleComposition();
    return;
  }
  const index=keyCodes.indexOf(event.code);
  if(index<0)return;
  event.preventDefault();
  if(!event.repeat)startNote(event.code,index);
});
window.addEventListener('keyup',event=>endNote(event.code,true));
window.addEventListener('blur',()=>{
  for(const source of sounding.keys())endNote(source);
  releaseAudition();
});
function playAt(event){
  const bounds=playArea.getBoundingClientRect();
  const fraction=(event.clientX-bounds.left)/bounds.width;
  const index=Math.max(0,Math.min(scale.length-1,Math.floor(fraction*scale.length)));
  if(sounding.get(event.pointerId)?.index!==index){
    const viewport=stage.getBoundingClientRect();
    performanceLayer.scatterPollen(event.clientX-viewport.left,event.clientY-viewport.top,(performance.now()-began)/1000);
  }
  startNote(event.pointerId,index);
}
playArea.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  playArea.setPointerCapture(event.pointerId);
  playAt(event);
});
playArea.addEventListener('pointermove',event=>{
  if(playArea.hasPointerCapture(event.pointerId))playAt(event);
});
playArea.addEventListener('pointerup',event=>endNote(event.pointerId,true));
for(const event of ['pointercancel','lostpointercapture']){
  playArea.addEventListener(event,event=>endNote(event.pointerId));
}
playArea.addEventListener('click',event=>{
  if(event.detail!==0)return;
  startNote('focus',3);
  setTimeout(()=>endNote('focus'),530);
});

const stage=document.querySelector('.viewport');
const performanceLayer=createPerformance({
  getSynth:async()=>{await wake();return synth},
  onPulse:()=>{pulse=1},
  setScan:value=>{target.scan=value},
  showError:showMessage,
  scale,
});

const connections=document.querySelector('#connections');
const namespace='http://www.w3.org/2000/svg';
const diagram=[
  ['voices',[-.183,.6483,-.1355]],['spectrum',[-.2956,.4738,-.0388]],
  ['envelope',[-.2384,.2400,.1765]],['space',[-.25,.218,.173]],
  ['pigment',[.2257,.6447,-.1482]],['bud',[0,.39,.045]],['growth',[.3111,.4526,.0003]],['movement',[.2522,.2309,.1704]],
].map(([id,landmark],index)=>{
  const panel=document.getElementById(id);
  const group=document.createElementNS(namespace,'g');
  const line=document.createElementNS(namespace,'path');
  const terminal=document.createElementNS(namespace,'circle');
  terminal.setAttribute('r','2.7');
  group.append(line,terminal);
  connections.append(group);
  const highlight=()=>group.classList.toggle('is-active',panel.matches(':hover, :focus-within'));
  for(const event of ['pointerenter','pointerleave','focusin','focusout']){
    panel.addEventListener(event,()=>requestAnimationFrame(highlight));
  }
  return {panel,line,terminal,landmark,direction:index<4?1:-1,startX:0,startY:0};
});
const desktop=matchMedia('(min-width: 801px)');
let width=0,height=0;
function layout(){
  const view=stage.getBoundingClientRect();
  width=view.width;
  height=view.height;
  connections.setAttribute('viewBox',`0 0 ${width} ${height}`);
  for(const entry of diagram){
    const box=entry.panel.getBoundingClientRect();
    entry.startX=(entry.direction===1?box.right:box.left)-view.left;
    entry.startY=box.top+box.height*.52-view.top;
  }
}
function drawConnections(projection){
  if(!projection||!desktop.matches||!height)return;
  for(const {line,terminal,landmark,startX,startY,direction} of diagram){
    const [x,y]=projectLandmark(landmark,projection,width,height);
    const elbow=startX+direction*Math.min(18,Math.abs(x-startX)*.27);
    line.setAttribute('d',`M ${startX} ${startY} H ${elbow} L ${elbow+(x-elbow)*.27} ${y} H ${x}`);
    terminal.setAttribute('cx',x);
    terminal.setAttribute('cy',y);
  }
}
const observer=new ResizeObserver(layout);
observer.observe(stage);
for(const {panel} of diagram)observer.observe(panel);

const began=performance.now();
let last=began;
let rootPosition;
function frame(timestamp){
  const delta=Math.min(.09,(timestamp-last)/1000);
  last=timestamp;
  const ease=1-Math.exp(-delta*9);
  for(const name in settings){
    if(name!=='palette')settings[name]+=(target[name]-settings[name])*ease;
  }
  settings.palette=target.palette;
  pulse*=Math.exp(-delta*2.9);
  arrangementEnergy*=Math.exp(-delta*2.3);
  if(arrangementEvent&&synth.context.currentTime>=arrangementEvent.time){
    arrangementEnergy=[.39,.55,.81,.31][arrangementEvent.part];
    arrangementEvent=null;
  }
  synth?.update();
  if(sounding.size){
    const note=[...sounding.values()].at(-1).index;
    pose+=((note-3.5)*.045-pose)*ease;
  }else pose*=1-ease;
  const motion=Math.min(1,pulse*.68+sounding.size*.15+arrangementEnergy*.70);
  const time=(timestamp-began)/1000;
  const projection=render?.(time,settings,motion,pose);
  if(projection){
    const [rootX,rootY]=projectLandmark([0,0,-.145],projection,flowerCanvas.clientWidth,flowerCanvas.clientHeight);
    const rootXPixel=Math.round(rootX),rootYPixel=Math.round(rootY);
    const nextPosition=`${rootXPixel},${rootYPixel}`;
    if(nextPosition!==rootPosition){
      rootPosition=nextPosition;
      stage.style.setProperty('--root-x',`${rootXPixel}px`);
      stage.style.setProperty('--root-y',`${rootYPixel}px`);
      stemShadow.classList.add('visible');
    }
  }
  performanceLayer.draw(time,motion,projection,flowerCanvas);
  drawConnections(projection);
  if(synth)synth.analyser.getFloatTimeDomainData(samples);
  drawControls(time,synth?.getVoiceActivity(),synth?samples:null);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
