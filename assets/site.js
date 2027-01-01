"use strict";
(()=>{
 const parts=window.atlasParts;
 const config=parts.release;
 const data=window.MORIMENS_CATALOG={...parts.catalog,records:parts.records};
 window.MORIMENS_VALUES=parts.values;
 window.MORIMENS_GAME_MOVIES=Object.fromEntries(data.records
  .filter(r=>r.type==='character'&&r.details.local_video?.length)
  .map(r=>[r.id,r.details.local_video]));
 const script=src=>new Promise((resolve,reject)=>{
  const tag=document.createElement('script');
  tag.src=src;tag.async=false;tag.onload=resolve;tag.onerror=()=>reject(new Error(src));document.head.append(tag)
 });
 // Small library icons are grouped by category. Load only groups that enter the viewport.
 const blobs=new Map(),groups=new Map();
 const imageURL=key=>{
  if(!blobs.has(key)){
   const data=parts.icons?.[key];
   if(!data)throw new Error('找不到图像');
   blobs.set(key,'data:image/webp;base64,'+data)
  }
  return blobs.get(key)
 };
 async function loadIcon(img){
  const key=img.dataset.art,src=parts.art_index?.[key];
  if(!src)return;
  try{
   if(!groups.has(src))groups.set(src,script(src));
   await groups.get(src);
   if(img.isConnected&&img.dataset.art===key){
    img.src=imageURL(key);delete img.dataset.art
   }
  }catch{
   groups.delete(src);
   if(img.isConnected)img.src='assets/seal.svg'
  }
 }
 const inView=new IntersectionObserver(entries=>{
  for(const {isIntersecting,target} of entries){
   if(!isIntersecting)continue;
   inView.unobserve(target);loadIcon(target)
  }
 },{rootMargin:'350px'});
 const eachImage=(node,fn)=>{
  if(node.nodeType!==1)return;
  if(node.matches('img[data-art]'))fn(node);
  node.querySelectorAll('img[data-art]').forEach(fn)
 };
 new MutationObserver(changes=>{
  for(const change of changes){
   for(const n of change.removedNodes)eachImage(n,img=>inView.unobserve(img));
   for(const n of change.addedNodes)eachImage(n,img=>inView.observe(img))
  }
 }).observe(document.body,{childList:true,subtree:true});
 let loading;
 window.loadAtlas=()=>loading??=Promise.all(config.map_scripts.map(script)).then(()=>{
  const atlas={};
  for(const k of config.map_keys)atlas[k]=parts['map_'+k];
  for(const stage of atlas.stages){
   if(stage.guide_id){
    stage.guide=atlas.guides[stage.guide_id];
    delete stage.guide_id
   }
   if(!stage.initial_relic_ids)continue;
   stage.initial_relics=stage.initial_relic_ids.map(id=>{
    const relic=atlas.initial_items[id];
    if(!relic)throw new Error('Missing starting relic '+id);
    return relic
   });
   delete stage.initial_relic_ids
  }
  delete atlas.guides;
  window.MORIMENS_MAPS=atlas;return atlas
 });
 document.documentElement.classList.remove('loading')
})();
