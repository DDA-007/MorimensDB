"use strict";
// Portable web archive. The isolated frame cannot read the user's local files or preferences.
const archiveReader=(()=>{
 const pending=new Map(),latest=new Map();
 function readPart(name){
  if(latest.has(name))return Promise.resolve(latest.get(name));
  if(window.readMediaPart)return window.readMediaPart(name).then(blob=>{
   if(name==='shared')latest.set(name,blob);
   return blob
  });
  if(pending.has(name))return pending.get(name).promise;
  const script=document.createElement('script');
  const entry={script};
  entry.promise=new Promise((resolve,reject)=>{Object.assign(entry,{resolve,reject})});
  pending.set(name,entry);
  script.src='viewer/pages/'+name+'.js';
  script.dataset.archivePart=name;
  script.onerror=()=>{pending.delete(name);script.remove();entry.reject(Error('文件不可用'))};
  script.onload=()=>{script.remove();if(pending.delete(name))entry.reject(Error('内容不完整'))};
  document.head.append(script);
  return entry.promise
 }
 window.readArchivePart=blob=>{
  const script=document.currentScript,key=script?.dataset.archivePart,request=pending.get(key);
  if(!request||script!==request.script||typeof blob!=='string')return;
  if(key==='shared')latest.set(key,blob);
  request.resolve(blob);
  pending.delete(key)
 };
 function send(frame,data){frame?.contentWindow?.postMessage(data,'*')}
 async function change(frame){
  const name=frame.dataset.archive;
  let delivered=false;
  try{
   const local=await readPart(name);
   if(!frame.isConnected||name!==frame.dataset.archive)return;
   send(frame,{topic:'navigate',name,local,form:frame.dataset.form==='true'});
   delivered=true
  }finally{
   // Older browser builds may recreate a moved iframe. A fresh page is always safe.
   setTimeout(()=>{
    if(frame.isConnected&&frame.dataset.archive===name&&!frame.closest('.figure')?.classList.contains('ready'))frame.src='viewer/frame.html'
   },delivered?1500:0)
  }
 }
 window.addEventListener('message',async event=>{
  const frame=document.querySelector('iframe[data-archive]');
  if(!frame||event.source!==frame.contentWindow)return;
  const name=frame.dataset.archive;
  if(!/^awakener-\d{4}$/.test(name))return;
  const msg=event.data;
  if(msg?.topic==='morimens-ready'){
   try{
    const [shared,local]=await Promise.all([readPart('shared'),readPart(name)]);
    if(frame.isConnected)send(frame,{topic:'open',name,shared,local,form:frame.dataset.form==='true'});
   }catch{frame.dispatchEvent(new CustomEvent('viewer-state',{detail:{error:true},bubbles:true}))}
  }
  if(msg?.topic==='morimens-state'&&msg.name===name)frame.dispatchEvent(new CustomEvent('viewer-state',{detail:msg,bubbles:true}));
 });
 return {send,change}
})();


icons.pause='<path d="M8 5v14m8-14v14" stroke-width="3"/>';
icons.skin='<path d="m8 3-6 4 2.5 5 2-1v10h11V11l2 1L22 7l-6-4c-1 5-7 5-8 0Z"/>';
const motionNames={'Idle':'待机','Strike':'打击','Defense':'防御','Rouse':'灵知觉醒','Hit':'受击','Pursuit':'追击','Skill':'技能','Exalt':'狂气爆发','March In':'入场','Move':'移动','Back':'返回','Special':'特殊动作','Traphase Attack':'对弈打击','Traphase Defense':'对弈防御','Attack':'攻击','Dead':'退场','Death':'退场','Evade':'闪避','Win':'胜利','Transform':'变身','PVP Ex Skill':'对弈爆发','Exalt End':'爆发收尾','Exalt Loop':'爆发持续','Exalt Start':'爆发起手','Stand Up':'起身'};
function clipLabel(text){
 if(text==='Exit')return '退场';
 if(/^Special \d+ start$/.test(text))return '特殊动作 '+text.split(' ')[1]+' · 起手';
 const name=text.replace(/\s+\d+(?:-\d+)?$/,'');
 return (motionNames[name]||name)+text.slice(name.length)
}
function preserveFigure(r){
 closeTheater(false);
 const old=$('.figure.ready iframe');
 if(!r.details.sprite_viewer||!old||!document.body.moveBefore||r.id.endsWith(old.dataset.archive))return null;
 document.body.moveBefore(old,main);
 return old
}
function spritePanel(r,alt,reuse){
 const id=r.id.split(':').at(-1),meta=r.details.sprite_viewer;
 if(!meta||!/^awakener-\d{4}$/.test(id))return '';
 if(meta.kind==='reference')return `<button class="btn action-source" data-action="media-pack">${icon('play',15)} 战斗动作 · ${alt&&meta.alternate?.clips||meta.clip_count}</button>`;
 const button=(key,label,glyph)=>`<button data-sprite="${key}" aria-label="${label}" title="${label}">${icon(glyph,16)}</button>`;
 return `<section class="figure" aria-label="${esc(displayName(r))}的战斗动作">
 <div class="stage-top"><span><small>战斗动作</small><strong>${esc(displayName(r))}</strong></span>${button('collapse','关闭大图','clear')}</div>
 <div class="figure-view">${reuse?'':`<iframe title="${esc(displayName(r))}的战斗小人" sandbox="allow-scripts" tabindex="-1" data-archive="${id}" data-form="${!!alt}" src="viewer/frame.html"></iframe>`}<i class="figure-mark">${icon('wheel',31)}</i><button class="figure-open" data-sprite="expand" aria-label="放大观看战斗动作" title="放大观看">${icon('zoom',17)}</button></div>
 <div class="figure-tools" hidden>${button('prev','上一个动作','left')}${button('pause','暂停','pause')}<label title="选择动作">${icon('list',17)}<select id="clip" aria-label="选择动作"></select></label>${button('next','下一个动作','right')}${meta.alternate?.kind==='skin'?button('skin','切换外观','skin'):''}</div></section>`
}
let figureObserver;
function watchFigure(previous,r,alt){
 figureObserver?.disconnect();
 if(previous){
  previous.dataset.archive=r.id.split(':').at(-1);
  previous.dataset.form=String(!!alt);
  previous.title=displayName(r)+'的战斗小人';
  $('.figure-view').moveBefore(previous,null);
  archiveReader.change(previous).catch(()=>{})
 }
 const frame=$('iframe[data-archive]');if(!frame)return;
 const root=frame.closest('.figure'),tools=$('.figure-tools',root);
 const retry=()=>{root.classList.add('unavailable');$('.figure-mark',root).innerHTML='<button data-sprite="retry">'+icon('reset',16)+' 重新加载</button>'};
 root.addEventListener('viewer-state',e=>{
  const msg=e.detail;
  if(msg.error){retry();return}
  if(!Array.isArray(msg.labels)||!msg.labels.length)return;
  root.classList.remove('unavailable');
  root.classList.add('ready');tools.hidden=false;
  const sel=$('#clip',root);
  if(sel.options.length!==msg.labels.length||msg.labels.some((s,i)=>clipLabel(String(s))!==sel.options[i]?.text))sel.replaceChildren(...msg.labels.map((s,i)=>new Option(clipLabel(String(s)),i)));
  sel.selectedIndex=msg.selected;
  sel.parentElement.title='选择动作 · '+sel.selectedOptions[0]?.text;
  const pause=$('[data-sprite=pause]',root);
  pause.title=msg.paused?'播放':'暂停';pause.setAttribute('aria-label',pause.title);pause.innerHTML=icon(msg.paused?'play':'pause',16);
  const skin=$('[data-sprite=skin]',root);
  if(skin)skin.setAttribute('aria-pressed',msg.alt>0)
 });
 root.onclick=e=>{
  const action=e.target.closest('button')?.dataset.sprite;if(!action)return;
  if(action==='expand'){openTheater(root);return}
  if(action==='collapse'){closeTheater();return}
  if(action==='retry'){
   root.classList.remove('ready','unavailable');$('.figure-mark',root).innerHTML=icon('wheel',31);tools.hidden=true;frame.src='viewer/frame.html';return
  }
  archiveReader.send(frame,{topic:'control',action})
 };
 $('#clip',root).onchange=e=>archiveReader.send(frame,{topic:'control',action:'clip',index:+e.target.value});
 figureObserver=new IntersectionObserver(([entry])=>archiveReader.send(frame,{topic:'visibility',visible:entry.isIntersecting}));
 figureObserver.observe(root)
}

let theater=null;
function openTheater(root){
 if(theater||!root.classList.contains('ready'))return;
 const box=root.getBoundingClientRect();
 const spacer=document.createElement('div');
 spacer.className='figure-spacer';
 spacer.setAttribute('aria-hidden','true');
 spacer.style.cssText=`width:${box.width}px;height:${box.height}px;max-width:100%`;
 root.before(spacer);
 const blocked=[];
 for(let el=root;el&&el!==document.body;el=el.parentElement){
  for(const other of el.parentElement.children){
   if(other!==el&&!other.inert&&other instanceof HTMLElement){other.inert=true;blocked.push(other)}
  }
 }
 theater={root,spacer,blocked};
 document.body.classList.add('watching');
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
 root.classList.add('expanded');
 if(root.showPopover){
  root.setAttribute('popover','manual');root.showPopover()
 }
 archiveReader.send($('iframe',root),{topic:'control',action:'stage',expanded:true});
 $('[data-sprite="collapse"]',root).focus({preventScroll:true})
}
function closeTheater(restore=true){
 if(!theater)return;
 const {root,spacer,blocked}=theater;theater=null;
 archiveReader.send($('iframe',root),{topic:'control',action:'stage',expanded:false});
 if(root.hasAttribute('popover')){
  if(root.matches(':popover-open'))root.hidePopover();
  root.removeAttribute('popover')
 }
 root.classList.remove('expanded');root.removeAttribute('role');root.removeAttribute('aria-modal');
 document.body.classList.remove('watching');
 for(const el of blocked)el.inert=false;
 spacer.remove();
 if(restore)$('.figure-open',root)?.focus({preventScroll:true})
}
document.addEventListener('keydown',e=>{
 if(!theater||e.isComposing)return;
 e.stopImmediatePropagation();
 if(e.key==='Escape'){e.preventDefault();closeTheater();return}
 if(e.target.matches('select')||e.altKey||e.ctrlKey||e.metaKey)return;
 const key={'ArrowLeft':'prev','ArrowRight':'next',' ':'pause'}[e.key];
 if(key){e.preventDefault();$('[data-sprite="'+key+'"]',theater.root)?.click()}
},true);
document.addEventListener('pointerdown',e=>{
 if(!theater)return;
 const box=theater.root.getBoundingClientRect();
 if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom){e.preventDefault();closeTheater()}
},true);
