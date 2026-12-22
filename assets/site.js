"use strict";
(()=>{
 const online=location.protocol==='https:'||location.protocol==='http:';
 const parts=window.atlasParts;
 const config=parts.release;
 const media=parts.media;
 const data=window.MORIMENS_CATALOG={...parts.catalog,records:parts.records};
 const scripts=['shared','library','reader','equipment','detail','map-filters','maps','app'];
 const script=src=>new Promise((resolve,reject)=>{
  const tag=document.createElement('script');
  tag.src=src;tag.async=false;tag.onload=resolve;tag.onerror=()=>reject(new Error(src));document.head.append(tag)
 });
 const table=Object.create(null),originals=parts.images;
 const registry='morimensdb-viewer-v1';
 const state={db:null,zip:null};
 function localStore(mode,next){
  if(!state.db)return Promise.reject(new Error('本地存储不可用'));
  return new Promise((resolve,reject)=>{
   const tx=state.db.transaction('resources',mode);
   const req=next(tx.objectStore('resources'));
   tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)
  })
 }
 async function restore(){
  if(!('indexedDB' in window))return;
  state.db=await new Promise((resolve,reject)=>{
   const req=indexedDB.open(registry,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('resources');
   req.onerror=()=>reject(req.error);
   req.onblocked=()=>reject(new Error('busy'));
   req.onsuccess=()=>resolve(req.result)
  });
  const saved=await localStore('readonly',store=>store.get('bundle'));
  if(saved?.digest===media.sha256&&saved.zip?.size===media.size)state.zip=saved.zip
 }
 function slice(key,type){
  const [offset,size]=media.entries[key];
  return state.zip.slice(offset,offset+size,type)
 }
 function resolveImage(key){
  if(typeof key!=='string'||!Object.hasOwn(originals,key))return key;
  if(!table[key]){
   if(state.zip)table[key]=URL.createObjectURL(slice(key,'image/webp'));
   else table[key]=online?config.art_base+originals[key]:key
  }
  return table[key]
 }
 function artwork(record){
  if(!record||typeof record!=='object')return;
  for(const [k,v] of Object.entries(record)){
   if(typeof v==='string'&&v.startsWith('assets/images/'))record[k]=resolveImage(v);
   else if(v&&typeof v==='object')artwork(v)
  }
 }
 function prepare(){
  window.artPathFor=resolveImage;
  document.documentElement.style.setProperty('--tide','url("'+resolveImage('assets/images/tide.webp')+'")');
  window.MORIMENS_VALUES=parts.values;
  window.MORIMENS_GAME_MOVIES={};
  if(state.zip)window.readMediaPart=async name=>{
   if(!/^(?:shared|awakener-\d{4})$/.test(name))throw new Error('未知动作');
   const src=await slice('viewer/pages/'+name+'.js','text/plain').text();
   const prefix='window.readArchivePart("';
   if(!src.startsWith(prefix)||!src.trim().endsWith('");'))throw new Error('动作内容不完整');
   return src.trim().slice(prefix.length,-3)
  };
  for(const r of data.records){
   artwork(r);
   const d=r.details;
   if(!d.sprite_viewer)continue;
   if(state.zip||window.MORIMENS_PRELOADED){
    d.sprite_viewer.kind='embedded_archive';
    if(d.local_video?.length)window.MORIMENS_GAME_MOVIES[r.id]=d.local_video.map(v=>({
      label:v.label,src:state.zip?URL.createObjectURL(slice(v.src,'video/mp4')):v.src
    }))
   }else d.sprite_viewer.kind='reference'
  }
  let loading;
  window.loadAtlas=()=>loading??=Promise.all(config.map_scripts.map(script)).then(()=>{
   const atlas={};
   for(const k of config.map_keys)atlas[k]=parts['map_'+k];
   artwork(atlas.enemies);window.MORIMENS_MAPS=atlas;return atlas
  });
 }
 async function loadZip(file){
  if(file.size!==media.size)throw new Error('这个资源包与当前图鉴版本不匹配。');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
  if(hash!==media.sha256)throw new Error('资源包不完整或版本不匹配。');
  await localStore('readwrite',s=>s.put({digest:hash,zip:file},'bundle'))
 }
 function mediaBox(actor){
  const actorViewer=actor?.details.sprite_viewer;
  const labels=actorViewer&&(form&&actorViewer.alternate?actorViewer.alternate.actions:actorViewer.actions);
  const menu=labels?`<div class="action-tags">${labels.map(name=>`<span>${esc(name)}</span>`).join('')}</div>`:'';
  popup(labels?actor.name+' · 战斗动作':'本地媒体',`${menu}<div class="reading media-box"><p>${state.zip?'已载入 63 名唤醒体的战斗动作和 20 段游戏演出。':'载入已有的图鉴媒体包，即可在角色页播放战斗动作、切换外观和查看演出。'}</p><p>文件保存在当前浏览器中，随时可以移除。</p>
   ${state.zip?'<button class="btn" id="clear-pack">移除本地媒体</button>':'<label class="btn primary">选择媒体包<input type="file" id="media-file" accept=".zip" hidden></label>'}
   ${labels?link(actorViewer.source_url,'在 SKeyDB 查看动作'):''}
   <p id="media-status" role="status"></p></div>`);
  const picker=document.getElementById('media-file');
  if(picker)picker.onchange=async e=>{
   e.stopPropagation();
   const file=picker.files?.[0];if(!file)return;
   const note=document.getElementById('media-status');
   picker.disabled=true;note.textContent='正在检查媒体包…';
   try{await loadZip(file);location.reload()}
   catch(error){picker.value='';picker.disabled=false;note.textContent=error.name==='QuotaExceededError'?'浏览器的可用空间不足。':error.message}
  };
  else document.getElementById('clear-pack').onclick=async()=>{
   await localStore('readwrite',s=>s.delete('bundle'));location.reload()
  }
 }
 function fallback(e){
  const img=e.target;
  if(!(img instanceof HTMLImageElement)||img.dataset.replaced)return;
  img.dataset.replaced='true';
  const label=(img.alt||img.closest('article,.tiny,.portrait')?.querySelector('h3,span')?.textContent||'✧').replace(/[^\u4e00-\u9fffA-Za-z0-9✧]/g,'').slice(0,2);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="420" viewBox="0 0 320 420"><defs><radialGradient id="r"><stop stop-color="#29545a"/><stop offset="1" stop-color="#111f28"/></radialGradient></defs><rect width="320" height="420" fill="url(#r)"/><g fill="none" stroke="#c3a96f" opacity=".6"><circle cx="160" cy="185" r="93"/><circle cx="160" cy="185" r="84"/><path d="M160 52 266 185 160 318 54 185Z"/></g><text x="160" y="201" text-anchor="middle" font-family="serif" font-size="49" fill="#efd8a9">${label||'✧'}</text></svg>`;
  img.src='data:image/svg+xml,'+encodeURIComponent(svg)
 }
 async function start(){
  document.addEventListener('error',fallback,true);
  await restore().catch(()=>{});
  prepare();
  await Promise.all(scripts.map(n=>script('assets/'+n+'.js')));
  document.addEventListener('click',e=>{
   const open=e.target.closest('[data-action=media-pack]');if(!open)return;
   e.stopImmediatePropagation();mediaBox(open.classList.contains('action-source')?active:null)
  },true);
  document.documentElement.classList.remove('loading')
 }
 start().catch(()=>{
  document.documentElement.classList.remove('loading');
  document.getElementById('main').innerHTML='<section class="empty"><h2>图鉴加载未完成</h2><button class="btn" id="again">重新加载</button></section>';
  document.getElementById('again').onclick=()=>location.reload()
 })
})();
