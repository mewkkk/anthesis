const clamp=value=>Math.max(0,Math.min(1,value));
const labels={
  cutoff:'Частота среза',resonance:'Резонанс',vibrato:'Вибрато',transpose:'Высота звука',
  attack:'Атака',decay:'Спад',sustain:'Уровень удержания',release:'Затухание',
  echo:'Эхо',echoTime:'Интервал эха',space:'Реверберация',pan:'Панорама',volume:'Громкость',
  tremolo:'Тремоло',air:'Яркость тембра',
  colorReach:'Радиус пигмента',glow:'Свечение',openness:'Раскрытие бутона',bloomResponse:'Раскрытие в ответ на звук',
  height:'Высота цветка',spread:'Размах лепестков',twist:'Завихрение',wind:'Ветер',
};
const ink='#253332', paper='#233532', signal='#347995';

function element(tag,className,container){
  const node=document.createElement(tag);
  node.className=className;
  container.append(node);
  return node;
}

function controlSurface(container,className,readout){
  const surface=element('div',className,container);
  surface.setAttribute('role','group');
  surface.setAttribute('aria-label',readout);
  return surface;
}

function graphic(surface,width=260,height=108){
  const canvas=element('canvas','control-graphic',surface);
  canvas.width=width*2;
  canvas.height=height*2;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  ctx.scale(2,2);
  return {ctx,width,height};
}

function inputFor(surface,key,label,target,change,finish){
  const input=element('input','control-input',surface);
  input.type='range';
  input.min=0;
  input.max=1;
  input.step=.01;
  input.value=target[key];
  input.setAttribute('aria-label',label);
  input.addEventListener('input',()=>{
    change(key,input.valueAsNumber);
    if(finish)finish(key);
  });
  return input;
}

function dragSurface(surface,begin,move,end){
  let pointer;
  surface.addEventListener('pointerdown',event=>{
    if(event.button!==0||pointer!==undefined)return;
    pointer=event.pointerId;
    surface.setPointerCapture(pointer);
    surface.classList.add('dragging');
    begin(event);
  });
  surface.addEventListener('pointermove',event=>{
    if(event.pointerId===pointer)move(event);
  });
  surface.addEventListener('lostpointercapture',event=>{
    if(event.pointerId!==pointer)return;
    pointer=undefined;
    surface.classList.remove('dragging');
    end?.();
  });
}

function point(surface,event){
  const rect=surface.getBoundingClientRect();
  return [clamp((event.clientX-rect.left)/rect.width),clamp((event.clientY-rect.top)/rect.height)];
}

function trace(ctx,coords){
  ctx.beginPath();
  coords.forEach(([x,y],index)=>index===0?ctx.moveTo(x,y):ctx.lineTo(x,y));
  ctx.stroke();
}

function marker(ctx,x,y,radius=5){
  ctx.beginPath();
  ctx.arc(x,y,radius,0,Math.PI*2);
  ctx.fillStyle=paper;
  ctx.fill();
  ctx.strokeStyle=ink;
  ctx.lineWidth=1.25;
  ctx.stroke();
}

function grid(ctx,w,h){
  ctx.strokeStyle='#475b5946';
  ctx.lineWidth=.65;
  ctx.setLineDash([2,4]);
  for(let index=1;index<4;index++){
    trace(ctx,[[w*index/4,0],[w*index/4,h]]);
    trace(ctx,[[0,h*index/4],[w,h*index/4]]);
  }
  ctx.setLineDash([]);
}

function bloom(ctx,x,y,rx,ry,angle,saturation){
  ctx.save();
  ctx.translate(x,y);
  ctx.lineWidth=1;
  ctx.strokeStyle=`hsl(${330+saturation*36} 36% 43% / 0.76)`;
  ctx.fillStyle=`hsl(${330+saturation*36} 35% 64% / 0.25)`;
  for(let index=0;index<6;index++){
    ctx.rotate(Math.PI/3);
    ctx.beginPath();
    ctx.ellipse(0,0,rx,ry,angle,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function filterPlot(ctx,w,h,x,y,target,samples){
  grid(ctx,w,h);
  const cutoff=180*2**(target.cutoff*5.7);
  const q=.15+target.resonance*10;
  const curve=Array.from({length:95},(_,index)=>{
    const t=index/94;
    const frequency=100*2**(t*7)/cutoff;
    const amplitude=1/Math.sqrt((1-frequency**2)**2+(frequency/q)**2);
    const db=20*Math.log10(amplitude);
    return [t*w,h*(.46-Math.max(-30,Math.min(14,db))*.015)];
  });
  ctx.beginPath();
  ctx.moveTo(0,h);
  for(const [px,py] of curve)ctx.lineTo(px,py);
  ctx.lineTo(w,h);
  ctx.closePath();
  ctx.fillStyle='#6593a824';
  ctx.fill();
  ctx.strokeStyle=signal;
  ctx.lineWidth=1.2;
  trace(ctx,curve);
  if(samples){
    ctx.strokeStyle='#815b80d0';
    ctx.lineWidth=.8;
    trace(ctx,Array.from({length:95},(_,i)=>[i*w/94,h*.76-samples[i*8]*h*1.1]));
  }
}

function budPlot(ctx,w,h,opening,response,_target,_samples,time){
  const originX=w*.5, originY=h*.80, rise=h*.52;
  ctx.lineWidth=.85;
  ctx.strokeStyle='#425b5760';
  ctx.setLineDash([2,4]);
  trace(ctx,[[w*.10,originY],[w*.90,originY]]);
  trace(ctx,[[originX,h*.07],[originX,h*.93]]);
  ctx.setLineDash([]);
  for(const direction of [-1,1]){
    for(let layer=0;layer<3;layer++){
      const reach=w*(.04+opening*(.36-layer*.065));
      const tipY=originY-rise*(1-opening*.54+layer*.21);
      ctx.beginPath();
      ctx.moveTo(originX,originY);
      ctx.quadraticCurveTo(originX+direction*reach*.66,originY-rise*.12,originX+direction*reach,tipY);
      ctx.quadraticCurveTo(originX+direction*reach*.10,tipY-rise*.22,originX,originY);
      ctx.strokeStyle=layer===0?ink:'#466b748f';
      ctx.stroke();
    }
  }
  ctx.beginPath();
  const radius=3+response*(5+Math.sin(time*2.7)*1.5);
  ctx.arc(originX,originY,radius,0,Math.PI*2);
  ctx.strokeStyle=signal;
  ctx.stroke();
}

function growthPlot(ctx,w,h,x,y){
  grid(ctx,w,h);
  const stemY=h*.83, headY=h*(.62-y*.37);
  ctx.strokeStyle='#4a7465';
  ctx.lineWidth=1.4;
  trace(ctx,[[w/2,stemY],[w/2,headY]]);
  bloom(ctx,w/2,headY,8+x*12,4+x*3,0,y);
}

function windPlot(ctx,w,h,x,y,_target,_samples,time){
  grid(ctx,w,h);
  for(let strand=0;strand<6;strand++){
    ctx.strokeStyle=`hsl(${260+strand*13} 31% 39% / ${.72-strand*.068})`;
    ctx.lineWidth=.9;
    const shape=Array.from({length:60},(_,index)=>{
      const p=index/59;
      const twist=Math.sin(p*(3+x*9)+strand*.75-time*(.38+y*2));
      return [p*w,h*(.23+strand*.106)+twist*(3+y*10)*Math.sin(p*Math.PI)];
    });
    trace(ctx,shape);
  }
}

export function createControls(target,voiceProfiles,petalPalettes,{audition,releaseAudition}){
  const painters=[];
  const set=(key,value,input)=>{
    const amount=clamp(value);
    target[key]=amount;
    if(input)input.value=amount;
  };
  function slider(container,key,{label=labels[key],audible=true,voiceIndex}={}){
    const isVoice=voiceIndex!==undefined;
    const surface=controlSurface(container,isVoice?'signal-slider voice-slider':'signal-slider',label);
    const input=inputFor(surface,key,label,target,set,audible?()=>audition(key,false):null);
    element('span','slider-track',surface).setAttribute('aria-hidden','true');
    element('span','slider-thumb',surface).setAttribute('aria-hidden','true');
    function move(event){set(key,(point(surface,event)[0]-.055)/.89,input)}
    dragSurface(surface,event=>{
      input.focus({preventScroll:true});
      move(event);
      if(audible)audition(key,true);
    },move,audible?()=>{
      releaseAudition();
      if(key==='transpose')audition(key,false);
    }:null);
    painters.push((activity)=>{
      surface.style.setProperty('--thumb-x',`${(5.5+89*target[key]).toFixed(2)}%`);
      if(isVoice)surface.style.setProperty('--voice-pulse',(activity?.[voiceIndex]??0).toFixed(3));
    });
  }

  function pad(container,xKey,yKey,draw,className,audible=false){
    const surface=controlSurface(container,`pad ${className}`,labels[xKey]+' · '+labels[yKey]);
    const {ctx,width:w,height:h}=graphic(surface,260,className==='spectrum-pad'?77:115);
    const keyboardEdit=audible?key=>audition(key,false):null;
    const xInput=inputFor(surface,xKey,labels[xKey],target,set,keyboardEdit);
    const yInput=inputFor(surface,yKey,labels[yKey],target,set,keyboardEdit);
    function move(event){
      const [x,y]=point(surface,event);
      set(xKey,(x-.055)/.89,xInput);
      set(yKey,(.93-y)/.86,yInput);
    }
    dragSurface(surface,event=>{
      xInput.focus({preventScroll:true});
      move(event);
      if(audible)audition(xKey,true);
    },move,audible?releaseAudition:null);
    painters.push((_energy,samples,time)=>{
      const x=target[xKey],y=target[yKey];
      const px=w*(.055+.89*x),py=h*(.93-.86*y);
      ctx.clearRect(0,0,w,h);
      draw(ctx,w,h,x,y,target,samples,time);
      ctx.strokeStyle='#4a6b7568';
      ctx.lineWidth=.7;
      ctx.setLineDash([2.5,3]);
      trace(ctx,[[px,0],[px,h]]);
      trace(ctx,[[0,py],[w,py]]);
      ctx.setLineDash([]);
      marker(ctx,px,py,4.7);
    });
  }

  const voices=document.querySelector('#voices .panel-body');
  const voiceTrace=element('canvas','voice-trace',voices);
  voiceTrace.setAttribute('aria-hidden','true');
  voiceTrace.width=480;
  voiceTrace.height=300;
  const voiceContext=voiceTrace.getContext('2d');
  voiceProfiles.forEach((voice,voiceIndex)=>slider(voices,voice.id,{label:voice.label,voiceIndex}));
  painters.push((activity)=>{
    const {width:w,height:h}=voiceTrace;
    const points=voiceProfiles.map((voice,index)=>[w*(.055+.89*target[voice.id]), h*(index+.5)/voiceProfiles.length]);
    voiceContext.clearRect(0,0,w,h);
    voiceContext.beginPath();
    voiceContext.moveTo(...points[0]);
    for(let index=1;index<points.length;index++){
      const [x,y]=points[index];
      const [previousX,previousY]=points[index-1];
      const mid=(previousY+y)/2;
      voiceContext.bezierCurveTo(previousX,mid,x,mid,x,y);
    }
    voiceContext.lineWidth=9;
    voiceContext.strokeStyle='#4287a43d';
    voiceContext.stroke();
    voiceContext.lineWidth=1.6;
    voiceContext.strokeStyle='#397a95';
    voiceContext.stroke();
    if(!activity)return;
    points.forEach(([x,y],index)=>{
      const radius=8+activity[index]*30;
      const halo=voiceContext.createRadialGradient(x,y,0,x,y,radius);
      halo.addColorStop(0,`rgba(79,170,208,${activity[index]*.68})`);
      halo.addColorStop(1,'#4faad000');
      voiceContext.fillStyle=halo;
      voiceContext.fillRect(x-radius,y-radius,radius*2,radius*2);
    });
  });
  const spectrum=document.querySelector('#spectrum .panel-body');
  pad(spectrum,'cutoff','resonance',filterPlot,'spectrum-pad',true);
  const modulation=element('div','signal-pairs',spectrum);
  for(const key of ['vibrato','transpose','tremolo','air'])slider(modulation,key);
  const space=document.querySelector('#space .panel-body');
  space.classList.add('signal-pairs');
  for(const key of ['echo','echoTime','space','pan','volume'])slider(space,key);

  const envelopeParent=document.querySelector('#envelope .panel-body');
  const envelope=controlSurface(envelopeParent,'envelope-touch','Атака · Спад · Затухание');
  const envelopeInputs=Object.fromEntries(['attack','decay','sustain','release'].map(key=>[
    key,inputFor(envelope,key,labels[key],target,set,()=>audition(key,false)),
  ]));
  const graph=graphic(envelope,260,94);
  function points({width:w,height:h}){
    const attack=(.08+target.attack*.27)*w;
    const decay=attack+(.09+target.decay*.17)*w;
    const sustain=(.78-target.sustain*.56)*h;
    const tail=(.76+target.release*.20)*w;
    return [[attack,10],[decay,sustain],[tail,h-8]];
  }
  let handle=0;
  function editEnvelope(event){
    const [x,y]=point(envelope,event);
    if(handle===0)set('attack',(x-.08)/.27,envelopeInputs.attack);
    else if(handle===1){
      set('decay',(x-points(graph)[0][0]/graph.width-.09)/.17,envelopeInputs.decay);
      set('sustain',(.78-y)/.56,envelopeInputs.sustain);
    }else set('release',(x-.76)/.20,envelopeInputs.release);
  }
  dragSurface(envelope,event=>{
    const [x,y]=point(envelope,event);
    const distances=points(graph).map(([px,py])=>Math.hypot(x*graph.width-px,y*graph.height-py));
    handle=distances.indexOf(Math.min(...distances));
    envelopeInputs[['attack','decay','release'][handle]].focus({preventScroll:true});
    editEnvelope(event);
  },editEnvelope,()=>audition(['attack','decay','release'][handle],false));
  painters.push(()=>{
    const {ctx,width:w,height:h}=graph;
    const [[ax,ay],[dx,dy],[rx,ry]]=points(graph);
    const hold=w*.70;
    ctx.clearRect(0,0,w,h);
    grid(ctx,w,h);
    ctx.beginPath();
    ctx.moveTo(3,ry);
    ctx.quadraticCurveTo(ax*.75,ry,ax,ay);
    ctx.quadraticCurveTo(ax+9,dy,dx,dy);
    ctx.lineTo(hold,dy);
    ctx.quadraticCurveTo(hold+7,ry,rx,ry);
    ctx.lineTo(w-2,ry);
    ctx.lineTo(3,ry);
    ctx.fillStyle='#67898b24';
    ctx.fill();
    ctx.strokeStyle=ink;
    ctx.lineWidth=1.1;
    ctx.stroke();
    for(const [x,y] of [[ax,ay],[dx,dy],[rx,ry]])marker(ctx,x,y,4.5);
  });

  const pigment=document.querySelector('#pigment .panel-body');
  const palette=element('div','palette-picker',pigment);
  palette.setAttribute('role','group');
  palette.setAttribute('aria-label','Палитра лепестков');
  const swatches=petalPalettes.map(({name,swatch},index)=>{
    const button=element('button','palette-swatch',palette);
    button.type='button';
    button.setAttribute('aria-label',name);
    button.setAttribute('aria-pressed',String(index===target.palette));
    button.style.setProperty('--pigment',swatch);
    button.addEventListener('click',()=>{
      target.palette=index;
      swatches.forEach((choice,choiceIndex)=>choice.setAttribute('aria-pressed',String(choiceIndex===index)));
    });
    return button;
  });
  const pigmentSliders=element('div','signal-pairs',pigment);
  for(const key of ['colorReach','glow'])slider(pigmentSliders,key,{audible:false});
  pad(document.querySelector('#bud .panel-body'),'openness','bloomResponse',budPlot,'bud-pad');
  pad(document.querySelector('#growth .panel-body'),'spread','height',growthPlot,'growth-pad');
  pad(document.querySelector('#movement .panel-body'),'twist','wind',windPlot,'wind-pad');

  return (time,activity,samples)=>{
    for(const paint of painters)paint(activity,samples,time);
  };
}
