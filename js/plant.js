export const petalPalettes=[
  {name:'Чайная роза', swatch:'#ad637b', rgb:[.79,.44,.53]},
  {name:'Дымчатый ирис', swatch:'#817498', rgb:[.55,.46,.74]},
  {name:'Медовый янтарь', swatch:'#aa824d', rgb:[.86,.60,.34]},
  {name:'Серебристый шалфей', swatch:'#618978', rgb:[.43,.67,.59]},
];

const cameraDistance=3.12, cameraTarget=.91;
const plantScale=1.56, groundHeight=.415, plantTilt=.40;
const shadowSize=1024;
const petalCenterY=.39;
const petalCenterZ=.045;
const fixedCamera={yaw:.008,pitch:.255};
const flowerScreenOffset=.024;
const lightProjection=`
const vec3 lightDirection=vec3(-.57,.71,.41);
vec3 lightSpace(vec3 p){
  vec3 center=p-vec3(0.,.40,0.);
  vec3 right=normalize(cross(vec3(0.,1.,0.),lightDirection));
  vec3 up=normalize(cross(lightDirection,right));
  return vec3(dot(center,right)/2.45,dot(center,up)/2.45,-dot(center,lightDirection)/4.3);
}`;
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
uniform float time, energy, twist, height, spread, wind, pose, lens, aspect, yaw, pitch, eyeHeight, openness;
uniform bool shadowPass;
out vec3 surface, point, originalPoint;
out vec2 texcoord;
${lightProjection}
vec2 rotate(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
vec3 cupPetals(vec3 p){
  vec2 fromCenter=p.xy-vec2(0.,${petalCenterY});
  float radius=length(fromCenter);
  float stalkDistance=length(vec2(p.x,p.z+.12));
  float petalMask=max(smoothstep(.036,.16,stalkDistance),smoothstep(.225,.32,p.y));
  float fold=(1.-openness)*petalMask;
  p.x*=1.-fold*.76;
  p.y=${petalCenterY}+fromCenter.y*(1.-fold*.62)+fold*radius*.48;
  p.z+=fold*(radius*.54+(${petalCenterZ}-p.z)*.54);
  return p;
}
void main(){
  vec3 p=cupPetals(position);
  vec3 n=normal;
  if(openness<.998){
    vec3 guide=abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.);
    vec3 tangent=normalize(cross(guide,n));
    vec3 bitangent=cross(n,tangent);
    n=normalize(cross(cupPetals(position+tangent*.001)-p,cupPetals(position+bitangent*.001)-p));
  }
  float h=clamp(p.y/.844,0.,1.);
  float bend=h*(pose+twist*(1.35+.52*sin(time*1.9+h*4.)));
  p.xz=rotate(p.xz,bend);
  vec2 side=rotate(n.xz,bend);
  n=vec3(side.x,n.y,side.y);
  vec2 growth=vec2(.76+spread*.65+energy*.13,.78+height*.51+energy*.08);
  p.xy*=growth;
  n.xy/=growth;
  p.x+=sin(time*(.8+wind*1.8)+h*3.)*h*h*(.012+wind*.15+energy*.08);
  p.yz=rotate(p.yz,-${plantTilt});
  n.yz=rotate(n.yz,-${plantTilt});
  p*=${plantScale};
  p.y+=${groundHeight};
  point=p;
  originalPoint=position;
  surface=n;
  texcoord=uv;
  vec2 orbit=rotate(p.xz,yaw);
  float y=p.y-eyeHeight, z=orbit.y-${cameraDistance.toFixed(2)};
  float viewDepth=-y*sin(pitch)-z*cos(pitch);
  if(shadowPass){
    gl_Position=vec4(lightSpace(p),1.);
  }else{
    gl_Position=vec4(orbit.x*lens/aspect,(y*cos(pitch)-z*sin(pitch))*lens-viewDepth*${flowerScreenOffset*2},viewDepth*1.24-1.55,viewDepth);
  }
}`;

const fragment=`#version 300 es
precision highp float;
uniform sampler2D albedo, shadowMap;
uniform vec3 eye;
uniform float glow, colorReach, energy, scan;
uniform vec3 coreColor, midColor, rimColor;
in vec3 surface,point,originalPoint;
in vec2 texcoord;
out vec4 color;
${lightProjection}
float shadowVisibility(vec3 position,float facing){
  vec3 projected=lightSpace(position)*.5+.5;
  if(any(lessThan(projected.xy,vec2(.005)))||any(greaterThan(projected.xy,vec2(.995))))return 1.;
  float reference=projected.z-(.0010+.0024*(1.-facing));
  float visibility=0.;
  float pixel=1.5/${shadowSize.toFixed(1)};
  for(int x=-1;x<=1;x++){
    for(int y=-1;y<=1;y++){
      float caster=texture(shadowMap,projected.xy+vec2(float(x),float(y))*pixel).r;
      visibility+=step(reference,caster);
    }
  }
  return visibility/9.;
}
void main(){
  vec3 sampled=texture(albedo,texcoord).rgb;
  vec3 n=normalize(surface);
  vec3 light=normalize(lightDirection);
  vec3 view=normalize(eye-point);
  if(dot(n,view)<0.)n=-n;
  float facing=max(0.,dot(n,light));
  float direct=shadowVisibility(point,facing);
  float radius=length((originalPoint-vec3(0.,${petalCenterY},${petalCenterZ}))*vec3(1.,1.,.55));
  vec3 travelingColor=mix(coreColor,midColor,smoothstep(.06,.31,radius));
  travelingColor=mix(travelingColor,rimColor,smoothstep(.25,.57,radius));
  float reach=.10+colorReach*.57+energy*.048;
  float bloom=1.-smoothstep(reach*.36,reach+.12,radius);
  float lightness=dot(sampled,vec3(.299,.587,.114));
  float petalMask=smoothstep(.025,.20,sampled.r-sampled.g)*smoothstep(.06,.23,sampled.b);
  vec3 porcelain=mix(sampled,vec3(1.,.94,.96)*lightness*1.14,petalMask*.56);
  vec3 toned=mix(travelingColor*.32,mix(travelingColor,vec3(1.,.96,.98),.47),smoothstep(.17,.95,lightness));
  vec3 pigment=mix(porcelain,toned,petalMask*(.11+.87*bloom));
  float edge=pow(1.-clamp(dot(n,view),0.,1.),2.5);
  float backlight=max(0.,dot(-n,light))*.11;
  float sheen=pow(max(0.,dot(n,normalize(light+view))),33.)*direct*.12;
  vec3 warmPaper=mix(coreColor,vec3(.97,.95,1.),.66);
  vec3 rgb=pigment*(.55+.48*facing*direct+backlight);
  rgb=mix(rgb,warmPaper,edge*(.08+glow*.24)+energy*.064+sheen);
  float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float veins=pow(clamp((sampled.r-sampled.g)*2.1,0.,1.),1.33);
  vec3 radiograph=vec3(.07,.18,.24)+vec3(.48,.78,.92)*(facing*.35+edge*.50+veins*.54);
  float rootCoverage=smoothstep(${groundHeight}-.006,${groundHeight}+.029,point.y);
  rgb*=mix(.54,1.,smoothstep(${groundHeight},${groundHeight}+.10,point.y));
  color=vec4(mix(rgb,radiograph,scan)+(grain-.5)*.056,(1.-scan*.14)*rootCoverage);
}`;

function makeProgram(gl,vertexSource,fragmentSource){
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  return program;
}

async function loadModel(url){
  const response=await fetch(url);
  if(!response.ok)throw Error('Не удалось загрузить модель');
  return response.arrayBuffer();
}
async function loadMesh(gl,modelData){
  const file=await modelData;
  const header=new DataView(file);
  const jsonLength=header.getUint32(12,true);
  const model=JSON.parse(new TextDecoder().decode(new Uint8Array(file,20,jsonLength)));
  const binaryStart=jsonLength+28;
  const mesh=model.meshes[0].primitives[0];
  const bufferBytes=index=>{
    const view=model.bufferViews[index];
    return new Uint8Array(file,binaryStart+(view.byteOffset??0),view.byteLength);
  };
  const geometry=gl.createVertexArray();
  gl.bindVertexArray(geometry);
  for(const [location,index,width] of [[0,mesh.attributes.POSITION,3],[1,mesh.attributes.NORMAL,3],[2,mesh.attributes.TEXCOORD_0,2]]){
    const accessor=model.accessors[index];
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,bufferBytes(accessor.bufferView),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,width,gl.FLOAT,false,0,accessor.byteOffset??0);
  }
  const indices=model.accessors[mesh.indices];
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,bufferBytes(indices.bufferView),gl.STATIC_DRAW);
  const textureInfo=model.materials[mesh.material].pbrMetallicRoughness.baseColorTexture;
  const image=model.images[model.textures[textureInfo.index].source];
  const bitmap=await createImageBitmap(new Blob([bufferBytes(image.bufferView)],{type:image.mimeType}));
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
  gl.generateMipmap(gl.TEXTURE_2D);
  bitmap.close();
  return ()=>{
    gl.bindVertexArray(geometry);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.drawElements(gl.TRIANGLES,indices.count,indices.componentType,indices.byteOffset??0);
  };
}

function smoothstep(min,max,value){
  const t=Math.max(0,Math.min(1,(value-min)/(max-min)));
  return t*t*(3-2*t);
}

export function projectLandmark([x,y,z],{time,energy,twist,height,spread,wind,pose,lens,yaw,pitch,eyeHeight,openness},width,screenHeight){
  const vertical=y-petalCenterY;
  const radius=Math.hypot(x,vertical);
  const stalkDistance=Math.hypot(x,z+.12);
  const petalMask=Math.max(smoothstep(.036,.16,stalkDistance),smoothstep(.225,.32,y));
  const fold=(1-openness)*petalMask;
  x*=1-fold*.76;
  y=petalCenterY+vertical*(1-fold*.62)+fold*radius*.48;
  z+=fold*(radius*.54+(petalCenterZ-z)*.54);
  const h=Math.max(0,Math.min(1,y/.844));
  const bend=h*(pose+twist*(1.35+.52*Math.sin(time*1.9+h*4)));
  const rotatedZ=x*Math.sin(bend)+z*Math.cos(bend);
  const rotatedX=x*Math.cos(bend)-z*Math.sin(bend);
  const sway=Math.sin(time*(.8+wind*1.8)+h*3)*h*h*(.012+wind*.15+energy*.08);
  const worldX=(rotatedX*(.76+spread*.65+energy*.13)+sway)*plantScale;
  const verticalGrowth=y*(.78+height*.51+energy*.08);
  const tiltedY=verticalGrowth*Math.cos(plantTilt)+rotatedZ*Math.sin(plantTilt);
  const worldZ=(rotatedZ*Math.cos(plantTilt)-verticalGrowth*Math.sin(plantTilt))*plantScale;
  const relativeX=worldX*Math.cos(yaw)-worldZ*Math.sin(yaw);
  const relativeZ=worldX*Math.sin(yaw)+worldZ*Math.cos(yaw)-cameraDistance;
  const relativeY=tiltedY*plantScale+groundHeight-eyeHeight;
  const depth=-relativeY*Math.sin(pitch)-relativeZ*Math.cos(pitch);
  const screenY=relativeY*Math.cos(pitch)-relativeZ*Math.sin(pitch);
  return [width/2+relativeX*lens/depth*screenHeight/2,screenHeight*((1-screenY*lens/depth)/2+flowerScreenOffset)];
}

async function makePlantRenderer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl)throw Error('Для сцены нужен WebGL 2');
  const world=makeProgram(gl,vertex,fragment);
  const shadow=makeProgram(gl,vertex,`#version 300 es
precision highp float;
void main(){}`);
  const plant=await loadMesh(gl,loadModel('./assets/plant.glb'));
  const parameters=['time','energy','twist','height','spread','wind','pose','lens','aspect','openness','glow','colorReach','scan','yaw','pitch','eyeHeight'];
  function locations(program){
    return Object.fromEntries([...parameters,'shadowPass','shadowMap','eye','coreColor','midColor','rimColor'].map(name=>[name,gl.getUniformLocation(program,name)]));
  }
  const mainUniforms=locations(world);
  const shadowUniforms=locations(shadow);
  const depth=gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,depth);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,shadowSize,shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const framebuffer=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Не удалось создать карту теней');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.DEPTH_TEST);
  return (width,height,projection)=>{
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;
      canvas.height=height;
    }
    gl.useProgram(shadow);
    for(const name of parameters)gl.uniform1f(shadowUniforms[name],projection[name]);
    gl.uniform1i(shadowUniforms.shadowPass,1);
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    gl.viewport(0,0,shadowSize,shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    plant();

    gl.useProgram(world);
    for(const name of parameters)gl.uniform1f(mainUniforms[name],projection[name]);
    gl.uniform1i(mainUniforms.shadowMap,1);
    gl.uniform3fv(mainUniforms.coreColor,projection.coreColor);
    gl.uniform3fv(mainUniforms.midColor,projection.midColor);
    gl.uniform3fv(mainUniforms.rimColor,projection.rimColor);
    gl.uniform3f(mainUniforms.eye,Math.sin(projection.yaw)*cameraDistance,projection.eyeHeight,Math.cos(projection.yaw)*cameraDistance);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,width,height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    plant();
  };
}

export async function makeScene(flower){
  const drawFlower=await makePlantRenderer(flower);
  let lastFilter='', previousTime=0;
  let openness=1;
  const colorZones=Array.from({length:3},()=>[...petalPalettes[0].rgb]);
  const pigmentRates=[8,2.4,1.25];
  return (time,settings,motion,pose)=>{
    const {yaw,pitch}=fixedCamera;
    const delta=Math.min(.09,time-previousTime);
    previousTime=time;
    const opening=Math.min(1,settings.openness+(1-settings.openness)*motion*settings.bloomResponse*2.35);
    openness+=(opening-openness)*(1-Math.exp(-delta*(opening>openness?5.3:2.1)));
    for(const [index,color] of colorZones.entries()){
      const upstream=index===0?petalPalettes[settings.palette].rgb:colorZones[index-1];
      const blend=1-Math.exp(-delta*pigmentRates[index]);
      for(let channel=0;channel<3;channel++)color[channel]+=(upstream[channel]-color[channel])*blend;
    }
    const [coreColor,midColor,rimColor]=colorZones;
    const ratio=Math.min(devicePixelRatio,1.45);
    const width=Math.round(flower.clientWidth*ratio),height=Math.round(flower.clientHeight*ratio);
    if(!width||!height)return;
    const aspect=width/height;
    const lens=Math.min(3.16,aspect*4.0)/(1+Math.max(0,settings.height-.44)*.35);
    const eyeHeight=cameraTarget+cameraDistance*Math.tan(pitch);
    const projection={time,aspect,lens,yaw,pitch,eyeHeight,energy:motion,pose:pose+Math.sin(time*.4)*.085,
      glow:settings.glow,twist:settings.twist,height:settings.height,openness,
      spread:settings.spread,wind:settings.wind,colorReach:settings.colorReach,scan:settings.scan,coreColor,midColor,rimColor};
    drawFlower(width,height,projection);
    const filter=`drop-shadow(0 0 ${(settings.glow*19).toFixed(1)}px rgb(${coreColor.map(value=>Math.round(value*255)).join(' ')} / ${(settings.glow*.52).toFixed(3)}))`;
    if(filter!==lastFilter){
      flower.style.filter=filter;
      lastFilter=filter;
    }
    return projection;
  };
}
