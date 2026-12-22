// File and Pages builds use the same player. The sandbox receives only the selected record.
// Bounds and pose evaluation adapted from dansa/SKeyDB (MIT, see notices/LICENSES/MIT.txt).
// The unmodified Spine WebGL 4.1.23 runtime has its own license in notices/.
'use strict';
const canvas=document.querySelector('canvas');
const viewports=new WeakMap();
let pageName='',pageInfo,payload,context,renderer,model,presented;
let stageMode=false,userPaused=false,visible=true,seq=0,frame=0,lastTick=0,seconds=0,selectedIndex=0,lookIndex=0;
function report(data){parent.postMessage({topic:'morimens-state',name:pageName,...data},'*')}
function bytes(str){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(str);
 const text=atob(str),out=new Uint8Array(text.length);
 for(let i=0;i<text.length;i++)out[i]=text.charCodeAt(i);
 return out
}
async function unpack(data){
 const stream=new Blob([bytes(data)]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).json()
}
function onError(){
 stop();report({error:true})
}
function initialise(){
 if(context)return;
 const options={alpha:true,antialias:true,preserveDrawingBuffer:false};
 const gl=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options);
 if(!gl||!globalThis.spine)throw new Error('WebGL unavailable');
 context=new spine.ManagedWebGLRenderingContext(gl);
 renderer=new spine.SceneRenderer(canvas,context);
 canvas.addEventListener('webglcontextlost',onError)
}
function frameForAppearance(cache,clipList,initial){
 viewports.set(cache,{initial,clipList,canvas})
}
function stableViewport(cache,scene,measure,native){
 const view=viewports.get(cache);
 if(!view)return native;
 presented=view;
 if(!view.idle){
  const initial=view.initial;
  view.idle=scene.clip.name===initial.name?native:measure({...scene,clip:initial,framing:'character',options:{effects:false,travel:false,sequence:false}});
 }
 const ref=view.idle;
 const w=ref.maxX-ref.minX,h=ref.maxY-ref.minY;
 const cx=(ref.maxX+ref.minX)/2,cy=(ref.maxY+ref.minY)/2;
 const frame={minX:cx-w*.55,maxX:cx+w*.55,minY:cy-h*.55,maxY:cy+h*.55};
 view.native=native;
 view.locked=frame;
 view.target={...(stageMode?native:frame)};

 return view.target
}
// Track the subject in the existing viewer without changing its scale. Motion of
// a weapon, a single limb or a spell must not re-centre the entire viewport.
function followSubject(cache,camera,body,width,height){
 const view=viewports.get(cache);
 if(stageMode||!view?.idle||!body.bones?.length)return;
 const bounds=view.idle;
 const centerX=(bounds.minX+bounds.maxX)/2,centerY=(bounds.minY+bounds.maxY)/2;
 const idleW=bounds.maxX-bounds.minX,idleH=bounds.maxY-bounds.minY;
 const readX=b=>b.worldX-body.x,readY=b=>b.worldY-body.y;
 if(!view.anchors){
  const inside=b=>Math.abs(readX(b)-centerX)<idleW*.46&&Math.abs(readY(b)-centerY)<idleH*.46;
  const all=body.bones.filter(inside);
  view.anchors=(all.length>=6?all:body.bones).map(b=>({b,x:readX(b),y:readY(b)}));
 }
 const dx=[],dy=[];
 for(const {b,x,y} of view.anchors){
  dx.push(readX(b)-x);dy.push(readY(b)-y)
 }
 const follow=(values,margin)=>{
  values.sort((a,b)=>a-b);
  const lo=Math.floor(values.length*.40),hi=values.length-lo;
  let delta=0;
  for(let i=lo;i<hi;i++)delta+=values[i];
  delta/=(hi-lo);
  if(!Number.isFinite(delta))return 0;
  const distance=Math.abs(delta);
  return Math.sign(delta)*Math.max(0,distance-margin)
 };
 camera.position.x+=follow(dx,Math.max(width*camera.zoom*.09,(width*camera.zoom-idleW)*.19));
 camera.position.y+=follow(dy,Math.max(height*camera.zoom*.044,(height*camera.zoom-idleH)*.20))
}

function pose(body,clip,at){
 body.setToSetupPose();body.x=body.y=0;
 clip.apply(body,-1,at,false,null,1,spine.MixBlend.replace,spine.MixDirection.mixIn);
 body.updateWorldTransform()
}
function boundsFor(clip){
 const prior=model.frames.get(clip.name);
 if(prior)return prior;
 const body=model.probe,b={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
 const vertices=[];
 // One detached mouth is stored outside Doll: Inferno's play area.
 const ignored=payload.game==='C02EX'?'Bu_zui_a2':undefined;
 function include(){
  for(const slot of body.drawOrder){
   const a=slot.attachment;
   if(!slot.bone.active||!a||slot.color.a<=0||slot.data.name===ignored||a.color?.a<=0)continue;
   let n;
   if(a instanceof spine.RegionAttachment){n=8;a.computeWorldVertices(slot,vertices,0,2)}
   else if(a instanceof spine.MeshAttachment){n=a.worldVerticesLength;a.computeWorldVertices(slot,0,n,vertices,0,2)}
   else continue;
   for(let i=0;i<n;i+=2){
    const x=vertices[i],y=vertices[i+1];
    if(x<b.minX)b.minX=x;if(x>b.maxX)b.maxX=x;
    if(y<b.minY)b.minY=y;if(y>b.maxY)b.maxY=y
   }
  }
 }
 const step=Math.max(1/60,clip.duration/1200);
 const samples=Math.max(1,Math.min(1200,Math.ceil(clip.duration*60)));
 for(let i=0;i<=samples;i++){
  pose(body,clip,Math.min(Math.max(0,clip.duration-.000001),i*step));include()
 }
 if(!Number.isFinite(b.minX)){
  body.setToSetupPose();body.updateWorldTransform();include()
 }
 if(!(b.maxX>b.minX&&b.maxY>b.minY))throw new Error('Invalid bounds');
 model.frames.set(clip.name,b);
 return b
}
function draw(){
 if(!model||!canvas.clientWidth||!canvas.clientHeight)return;
 const {body,clips,frames}=model;
 const clip=clips[selectedIndex],box=presented.target;
 pose(body,clip,seconds);
 const density=Math.min(2,window.devicePixelRatio||1,2560/Math.max(canvas.clientWidth,canvas.clientHeight));
 const w=Math.max(1,Math.round(canvas.clientWidth*density)),h=Math.max(1,Math.round(canvas.clientHeight*density));
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 const gl=context.gl,camera=renderer.camera;
 gl.viewport(0,0,w,h);
 camera.setViewport(w,h);
 camera.zoom=Math.max((box.maxX-box.minX)/w,(box.maxY-box.minY)/h)*1.12;
 camera.position.x=(box.minX+box.maxX)/2;
 camera.position.y=(box.minY+box.maxY)/2;
 globalThis.followSubject(frames,camera,body,w,h);
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
 renderer.begin();renderer.drawSkeleton(body,false);renderer.end()
}
function stop(){cancelAnimationFrame(frame);frame=lastTick=0}
function running(){return !!model&&visible&&!document.hidden&&!userPaused}
function tick(now){
 frame=0;
 if(!running())return;
 try{
  const d=model.clips[selectedIndex].duration;
  if(d>0&&lastTick)seconds=(seconds+Math.min(.1,(now-lastTick)/1000))%d;
  lastTick=now;draw();
  if(d>0)frame=requestAnimationFrame(tick)
 }catch{onError()}
}
function schedule(){
 if(!running()){stop();return}
 if(!frame)frame=requestAnimationFrame(tick)
}
function publish(){
 report({ready:true,labels:model.labels,selected:selectedIndex,alt:lookIndex,paused:userPaused,expanded:stageMode})
}
function select(index,restart=true){
 if(!model||!Number.isInteger(index)||!model.clips[index])return;
 selectedIndex=index;
 if(restart){seconds=0;lastTick=0;userPaused=false}
 const clip=model.clips[index];
 globalThis.stableViewport(model.frames,{clip},scene=>boundsFor(scene.clip),boundsFor(clip));
 draw();schedule();publish()
}
function release(){
 stop();
 if(model){model.atlas.dispose();model=null}
 presented=null
}
async function changeLook(index,serial){
 const look=payload.looks[index],rig=payload.rigs[look.rig];
 const src=URL.createObjectURL(new Blob([bytes(rig.image)],{type:'image/png'}));
 const img=new Image();
 try{img.src=src;await img.decode()}finally{URL.revokeObjectURL(src)}
 if(serial!==seq)return;
 const atlas=new spine.TextureAtlas(rig.atlas);
 if(atlas.pages.length!==1)throw new Error('Invalid atlas');
 atlas.pages[0].setTexture(new spine.GLTexture(context,img,false));
 try{
  const reader=new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas));
  const data=reader.readSkeletonData(bytes(rig.skeleton));
  const clips=data.animations.filter(c=>!c.name.toLowerCase().startsWith('beifen/')&&(!look.animations||look.animations.includes(c.name)));
  if(clips.length===0||clips.length!==look.labels.length)throw new Error('Action count mismatch');
  let idle=clips.findIndex(c=>c.name===look.idle);
  if(idle<0)idle=Math.max(0,clips.findIndex(c=>/^idle/i.test(c.name)));
  release();
  lookIndex=index;
  model={atlas,clips,labels:look.labels,frames:new Map(),body:new spine.Skeleton(data),probe:new spine.Skeleton(data)};
  canvas.setAttribute('aria-label',pageName+'-'+index);
  frameForAppearance(model.frames,clips,clips[idle]);
  select(idle)
 }catch(error){if(model?.atlas!==atlas)atlas.dispose();throw error}
}
async function openPage(msg,serial){
 release();payload=null;
 pageName=msg.name;stageMode=false;
 initialise();
 const next=await unpack(msg.local);
 if(serial!==seq)return;
 if(next.schema!==1||next.id!==msg.name)throw new Error('Invalid character data');
 payload=next;pageInfo=payload.page;
 const alternate=msg.form&&pageInfo.alternate?.kind==='form';
 await changeLook(alternate?1:0,serial)
}
new ResizeObserver(()=>{if(model)draw()}).observe(canvas);
document.addEventListener('visibilitychange',schedule);
window.addEventListener('pagehide',event=>{if(!event.persisted){release();renderer?.dispose()}});
window.addEventListener('message',event=>{
 if(event.source!==parent||!event.data)return;
 const msg=event.data;
 if(msg.topic==='open'||msg.topic==='navigate'){
  const serial=++seq;
  openPage(msg,serial).catch(()=>{if(seq===serial)onError()});
  return
 }
 if(msg.topic==='visibility'){visible=!!msg.visible;schedule();return}
 if(msg.topic!=='control'||!model)return;
 try{
  switch(msg.action){
   case 'stage':
    stageMode=!!msg.expanded;
    Object.assign(presented.target,stageMode?presented.native:presented.locked);
    draw();publish();break;
   case 'skin':
    if(pageInfo.alternate?.kind==='skin'){
     const serial=++seq;
     changeLook(lookIndex?0:1,serial).catch(()=>{if(seq===serial)onError()})
    }
    break;
   case 'pause':userPaused=!userPaused;schedule();publish();break;
   case 'clip':select(msg.index);break;
   case 'next':case 'prev':select((selectedIndex+(msg.action==='next'?1:-1)+model.clips.length)%model.clips.length);break
  }
 }catch{onError()}
});
parent.postMessage({topic:'morimens-ready'},'*');
