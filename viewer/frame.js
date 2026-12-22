// Offline page reader. Browser resources are resolved inside an opaque sandbox only.
// Third-party page scripts stay in this browsing context. No new animation is rendered here.
'use strict';
let pageName='',pageKeys=[],watch;
const report=data=>parent.postMessage({topic:'morimens-state',name:pageName,...data},'*');
const bytes=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function unpack(data){
 const stream=new Blob([bytes(data)]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).json()
}
const base='https://skeydb.com';
const absolute=name=>new URL(name,base+'/').href;
const urlTable=new Map();
const urls=Object.create(null);
const create=(mime,content)=>URL.createObjectURL(new Blob([content],{type:mime}));
const assetUrl=name=>urls[absolute(name)]||'data:,';
let pageInfo,opened=false;
// The archived page frames each clip separately. Keep a single viewing scale for
// each appearance, even when reopening a page that remembers a non-idle clip.
const viewports=new WeakMap();
let presented,framingSupported=false;
let stageMode=false;
function syncSceneFit(){
 // Ask the source viewer for the complete animation and enabled effects.
 const fit=find('.sprite-clip-options [title="Fit the character, enabled effects, and travel"]');
 if(fit&&(fit.getAttribute('aria-pressed')==='true')!==stageMode)fit.click()
}
function switchViewport(expanded){
 stageMode=expanded;
 if(presented?.target)Object.assign(presented.target,stageMode?presented.native:presented.locked);
 syncSceneFit();
 requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))
}
function frameForAppearance(cache,clipList,initial){
 viewports.set(cache,{initial,clipList,canvas:find('canvas.sprite-stage-figure')})
}
function stableViewport(cache,scene,measure,native){
 const view=viewports.get(cache);
 if(!view)return native;
 if(presented!==view){
  presented=view;
  if(ready)setTimeout(publish,0)
 }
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
 if(stageMode)queueMicrotask(syncSceneFit);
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
function frameModule(url,source){
 if(!url.endsWith('/create-sprite-renderer-Dz2ehLke.js'))return source;
 // Apply this archive's view preference only at display time. Preserve the
 // original clip poses, timings, measured bounds, sequence and effects data.
 const setup='return{clips:i,slots:e.slots.map(({name:e})=>e),initialAnimation:a.name}';
 const fit='A=b.get(t)??H(k),b.set(t,A)';
 const center='o.position.y=(a.minY+a.maxY)/2+(l?D.y:0)+r.y*o.zoom;';
 if(!source.includes(setup)||!source.includes(fit)||!source.includes(center))return source;
 framingSupported=true;
 return source.replace(setup,'globalThis.frameForAppearance(b,i,a);'+setup)
  .replace(fit,fit+',A=globalThis.stableViewport(b,k,H,A)')
  .replace(center,center+'globalThis.followSubject(b,o,D,t,n);')
}
function prepareDocuments(resources){
 const scripts=[],references=new Map();
 for(const [url,entry] of Object.entries(resources)){
  const [mime,body]=entry;
  if(mime==='application/javascript'){
   const ref=body.match(/^var e=`(\/assets\/[^`]+\.json)`;export\{e as default\};\s*$/);
   if(ref)references.set(url,ref[1]);else scripts.push([url,body]);
   continue
  }
  if(mime==='text/html'||mime==='text/css')continue;
  if(mime==='application/json'){urlTable.set(url,body);continue}
  const binary=mime!=='text/plain';
  const blob=new Blob([binary?bytes(body):body],{type:mime});
  urlTable.set(url,blob);
  urls[url]=URL.createObjectURL(blob)
 }
 // Preserve the original site URLs as module identities when replayed from a local file.
 const imports={};
 for(const [url,text] of scripts){
  const body=text.replace(/((?:from\s*|import\(\s*|import\s*)["'`])\.\/([A-Za-z0-9_.-]+\.js)(["'`])/g,'$1https://skeydb.com/assets/$2$3')
   // Static Vite JSON references only contain a URL. Resolve those without a second disk read.
   .replace(/import\(["'`](https:\/\/skeydb\.com\/assets\/[^"'`]+\.js)["'`]\)/g,(code,ref)=>
    references.has(ref)?'Promise.resolve({default:'+JSON.stringify(references.get(ref))+'})':code)
   .replaceAll('import.meta.resolve(e)','new URL(e,"https://skeydb.com/").href')
   .replace(/basename:JN\((`\/`)\),children:/g,'basename:JN($1),window:globalThis.archivedAddress,children:');
  imports[url]=urls[url]=create('text/javascript',frameModule(url,body))
 }
 const map=document.createElement('script');map.type='importmap';map.nonce='bW9yaW1lbnMtbG9jYWw=';
 map.textContent=JSON.stringify({imports});
 document.head.append(map);
 for(const [url,[mime,body]] of Object.entries(resources)){
  if(mime!=='text/css')continue;
  const css=body.replace(/url\((["']?)(\/assets\/[^()"']+)\1\)/g,(_,q,src)=>'url("'+assetUrl(src)+'")');
  urls[url]=create(mime,css)
 }
}
function resolveLinks(){
 // This page is a viewing pane. It must never move focus from the atlas.
 HTMLElement.prototype.focus=function(){};
 HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
 const open=XMLHttpRequest.prototype.open;
 XMLHttpRequest.prototype.open=function(method,url,...rest){
  const ref=absolute(url);
  return open.call(this,method,urls[ref]||(/^(blob|data):/.test(ref)?ref:'data:,'),...rest)
 };
 // Resolve the original browser's stylesheet, image and module-preload links in memory.
 for(const [proto,prop] of [[HTMLImageElement.prototype,'src'],[HTMLLinkElement.prototype,'href']]){
  const descriptor=Object.getOwnPropertyDescriptor(proto,prop);
  Object.defineProperty(proto,prop,{...descriptor,set(value){
   if(typeof value==='string'&&/^(\/assets\/|https:\/\/(?:assets\.)?skeydb\.com\/)/.test(value))value=assetUrl(value);
   descriptor.set.call(this,value)
  }})
 }
 const set=Element.prototype.setAttribute;
 Element.prototype.setAttribute=function(name,value){
  if(this instanceof HTMLImageElement&&name==='src'&&value?.startsWith('/assets/'))value=assetUrl(value);
  return set.call(this,name,value)
 };
 const rawFetch=globalThis.fetch;
 globalThis.fetch=async function(input,init){
  const name=typeof input==='string'?input:input.url||input.href;
  const url=absolute(name);
  if(/^blob:|^data:/.test(url))return rawFetch(input,init);
  const item=urlTable.get(url);
  if(!item)return new Response(null,{status:404});
  if(init?.signal?.aborted)throw new DOMException('Aborted','AbortError');
  return new Response(item,{headers:{'content-type':item.type||'application/json'}})
 };
}
async function openPage(msg){
 pageName=msg.name;
 const [shared,local]=await Promise.all([unpack(msg.shared),unpack(msg.local)]);
 pageKeys=Object.keys(local.resources);
 pageInfo=local.page;
 // A private history for the archived page keeps the atlas URL and the Back button intact.
 const location=new URL(pageInfo.url);
 let current={idx:0};
 globalThis.archivedAddress={
  location,document,
  history:{get state(){return current},replaceState(v){current=v},pushState(v){current=v},go(){}},
  addEventListener:globalThis.addEventListener.bind(globalThis),
  removeEventListener:globalThis.removeEventListener.bind(globalThis)
 };
 const resources=Object.assign(shared.resources,local.resources);
 const html=resources[pageInfo.url][1];
 const js=html.match(/<script[^>]*src="([^"]+)"/)[1],css=html.match(/rel="stylesheet"[^>]*href="([^"]+)"/)[1];
 prepareDocuments(resources);
 resolveLinks();
 const link=document.createElement('link');link.rel='stylesheet';link.href=assetUrl(css);
 document.head.append(link);
 const module=document.createElement('script');module.type='module';module.src=assetUrl(js);
 module.onerror=()=>report({error:true});document.head.append(module);
 waitForPage(msg)
}
async function nextPage(msg){
 const local=await unpack(msg.local);
 watch?.disconnect();
 pageName=msg.name;
 ready=false;userPaused=false;state='';stageMode=false;
 for(const url of pageKeys){
  if(urls[url])URL.revokeObjectURL(urls[url]);
  delete urls[url];urlTable.delete(url);
 }
 pageKeys=Object.keys(local.resources);
 for(const [url,[mime,body]] of Object.entries(local.resources)){
  if(mime==='text/html')continue;
  if(mime==='application/json'){urlTable.set(url,body);continue}
  const blob=new Blob([mime.startsWith('text/')?body:bytes(body)],{type:mime});
  urlTable.set(url,blob);urls[url]=URL.createObjectURL(blob)
 }
 const lastStage=find('canvas.sprite-stage-figure');
 pageInfo=local.page;
 globalThis.archivedAddress.location=new URL(pageInfo.url);
 globalThis.dispatchEvent(new PopStateEvent('popstate',{state:{idx:0}}));
 waitForPage(msg,lastStage)
}
const find=selector=>document.querySelector(selector);
const many=selector=>Array.from(document.querySelectorAll(selector));
let state='',ready=false,visible=true,userPaused=false;
function syncPlayback(){
 const control=find('.sprite-play');
 if(!control)return;
 const playing=control.getAttribute('aria-label')==='Pause animation';
 if(playing!==(!userPaused&&visible))control.click()
}
function publish(){
 if(!ready)return;
 const clips=many('.sprite-clip-entry'),skins=many('.sprite-skin-options button');
 const canvas=find('canvas.sprite-stage-figure');
 if(!clips.length||!canvas||framingSupported&&(presented?.clipList.length!==clips.length||presented.canvas!==canvas))return;
 const next={
  ready:true,labels:clips.map(el=>el.querySelector('.sprite-clip-name').textContent),
  selected:clips.findIndex(b=>b.getAttribute('aria-current')==='true'),
  alt:skins.findIndex(b=>b.getAttribute('aria-pressed')==='true'),
  paused:userPaused,expanded:stageMode
 };
 const check=JSON.stringify(next);
 if(check!==state){state=check;report(next)}
}
function waitForPage(msg,lastStage){
 let tries=0,formClicked=false;
 const timer=setInterval(()=>{
  const count=many('.sprite-clip-entry').length;
  const alternate=msg.form&&pageInfo.alternate?.kind==='form';
  if(++tries>160){clearInterval(timer);report({error:true});return}
  const canvas=find('canvas.sprite-stage-figure');
  if(!count||!canvas||canvas===lastStage||framingSupported&&(presented?.canvas!==canvas||presented.clipList.length!==count))return;
  if(alternate&&!formClicked){
   const form=many('button').find(b=>b.textContent.trim()===pageInfo.alternate.name);
   if(!form)return;
   formClicked=true;form.click();return
  }
  if(count!==(alternate?pageInfo.alternate.clips:pageInfo.clips))return;
  clearInterval(timer);
  ready=true;
  syncPlayback();
  watch=new MutationObserver(()=>{if(!document.hidden)publish()});
  watch.observe(document.body,{subtree:true,attributes:true,attributeFilter:['aria-current','aria-pressed']});
  publish()
 },55)
}
window.addEventListener('message',event=>{
 if(event.source!==parent||!event.data)return;
 const msg=event.data;
 if(msg.topic==='open'&&!opened){
  opened=true;
  openPage(msg).catch(error=>{console.error(error);report({error:true})})
 }
 if(msg.topic==='navigate'&&opened&&ready)nextPage(msg).catch(()=>report({error:true}));
 if(msg.topic==='visibility'){visible=!!msg.visible;if(ready)syncPlayback()}
 if(msg.topic!=='control'||!ready)return;
 if(msg.action==='stage')switchViewport(!!msg.expanded);
 if(msg.action==='skin')find('.sprite-skin-options button[aria-pressed=false]')?.click();
 if(msg.action==='pause'){userPaused=!userPaused;syncPlayback()}
 const options=many('.sprite-clip-entry');
 if(msg.action==='clip'&&Number.isInteger(msg.index))options[msg.index]?.click();
 if(msg.action==='prev'||msg.action==='next'){
  const i=options.indexOf(find('.sprite-clip-entry[aria-current=true]'));
  options[(i+(msg.action==='prev'?-1:1)+options.length)%options.length]?.click()
 }
 if(['prev','next','clip','skin'].includes(msg.action)){userPaused=false;setTimeout(syncPlayback,100)}
 setTimeout(publish,30)
});
parent.postMessage({topic:'morimens-ready'},'*');
