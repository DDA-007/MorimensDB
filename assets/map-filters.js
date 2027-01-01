"use strict";
// Selectors are conventional <select>s. Small groups remain visible in full, even on phones.
const stageFields=['category','chapter','part','series','zone','variant','wave','style','floor','difficulty','number','manic'];
const defaultStageFilter=()=>({...Object.fromEntries(stageFields.map(k=>[k,''])),word:'',page:0});
const difficulties=['普通','困难','癫狂'];
const stageField=(s,k)=>k==='part'?s.chapter_number:k==='number'?s.stage_number:
 k==='style'&&s.series==='月沼之镜'?'moon':k==='manic'?(s.name.includes('癫狂')?'yes':''):s[k];
function stageMatches(s){
 for(const key of stageFields)if(stageFilter[key]&&stageFilter[key]!==String(stageField(s,key)??''))return false;
 return true;
}
function filterForStage(s){
 const f={...defaultStageFilter(),category:s.category,chapter:s.chapter};
 const fields={
  '主线':['difficulty','part'],'融灾':['difficulty'],'日常挑战':['style','difficulty'],
  '无光之境':['zone','series','floor'],'记忆回廊':['difficulty'],'活动 / 支线':['series','floor','difficulty'],
  '模拟战':['series','difficulty'],'其他':['series','floor']
 };
 for(const key of fields[s.category]||[])f[key]=String(stageField(s,key)??'');
 return f;
}
function updateStageFilters(){
 const f=stageFilter,selected=f.category;
 $('#map-categories').innerHTML=`<div class="facet-row">${['',...Object.keys(atlas.meta.categories)].map(c=>`<button class="facet" data-cat="${esc(c)}" aria-pressed="${selected===c}">${esc(c.replace(' / ','/')||'全部')}</button>`).join('')}</div>`;
 const root=$('#map-filters');
 const data=selected?atlas.stages.filter(s=>s.category===selected):atlas.stages;
 let rows=data,html='';
 const values=k=>[...new Set(rows.map(s=>stageField(s,k)).filter(n=>n!=null&&n!==''))].map(String);
 const numbers=(k)=>values(k).sort((a,b)=>+a-+b);
 // Prune a stale secondary selection as soon as its parent changes.
 const narrow=(k,options=values(k))=>{
  if(!options.includes(f[k]))f[k]='';
  if(f[k])rows=rows.filter(s=>String(stageField(s,k))===f[k]);
 };
 const pick=(k,label,options=values(k),text=v=>v)=>{
  narrow(k,options);
  if(!options.length)return '';
  return choice('map-'+k,label,[['','全部'+label],...options.map(v=>[v,text(v)])],f[k])
 };
 const pair=(...items)=>items.some(Boolean)?`<div class="story-pickers">${items.join('')}</div>`:'';
 const title=(label,extra='')=>`<div class="filter-caption"><span>${label}</span>${extra}</div>`;
 const mode=(k,label,options,columns=options.length+1,text=v=>v,always=[],useHeading=false,extra='')=>{
  const available=new Set(options),list=always.length?always:options;
  const before=rows;
  narrow(k,options);
  if(!list.length)return '';
  const button=(v,caption)=>{
   const disabled=v&&!available.has(v),value=esc(v);
   const hint=disabled?'当前分组未收录此项':(v?label+' '+caption:'全部'+label)+' · '+(v?before.filter(s=>String(stageField(s,k))===v).length:before.length)+' 关';
   const pressed=v===f[k]&&!(k==='difficulty'&&!v&&f.manic);
   return `<button data-map-field="${k}" data-${k}="${value}" aria-pressed="${pressed}" title="${esc(hint)}" ${disabled?'disabled':''}>${esc(caption)}</button>`;
  };
  const head=useHeading?title(label,`<div>${extra}${button('','全部')}</div>`):'';
  return head+`<div class="story-mode" style="--columns:${columns}" role="group" aria-label="${esc(label)}">${useHeading?'':button('','全部')}${list.map(v=>button(v,text(v))).join('')}</div>`;
 };
 const floorPicker=()=>pick('floor','层数',numbers('floor'),n=>'第 '+n+' 层');
 const groups=()=>pick('series','分组');
 if(selected==='主线'){
  const book=pick('chapter','篇章');
  const dif=mode('difficulty','主线难度',values('difficulty'),3,v=>v,difficulties.filter(k=>data.some(s=>s.difficulty===k)));
  const chapter=pick('part','章节',numbers('part'),n=>+n?'第 '+n+' 章':'序章');
  html=pair(book,chapter)+dif
 }else if(selected==='融灾'){
  const period=pick('chapter','期数');
  const zone=pick('wave',rows.every(s=>s.period>=70)?'禁区':'波次',numbers('wave'),v=>rows.every(s=>s.period>=70)?'第'+['','一','二','三','四','五'][+v]+'禁区':'第 '+v+' 波');
  const options=values('difficulty');
  const caption=v=>v.replace('级警报','').replace(/^V$/,'Ⅴ');
  html=pair(period,zone);
  if(!f.chapter){
   html+=pair(pick('difficulty','难度',options,v=>v.length<4&&/^[ABCS]+$/.test(v)?'危险等级 '+v:v))
  }else{
   const label=options.includes('SSS')?'危险等级':options[0]?.endsWith('警报')?'警报等级':'难度';
   html+=title(label,options.includes('SSS')&&options.includes('癫狂')?'<small>癫狂 · Lv.96–100</small>':'');
   html+=mode('difficulty',label,options,options.length===7?4:options.length+1,caption)
  }
 }else if(selected==='日常挑战'){
  html=mode('chapter','篇章',values('chapter'),3);
  const astral=f.chapter==='星辰篇';
  if(!astral){
   const styles=values('style').sort((a,b)=>(+a||0)-(+b||0));
   html+=pair(pick('style','风格',styles,v=>v==='moon'?'月沼之镜':'风格 '+v))
  }
  if(f.style==='moon'){
   f.manic=f.difficulty='';
   html+=mode('number','月沼之镜',numbers('number'))
  }else{
   f.number='';
   narrow('manic');
   const manic=`<button data-map-field="manic" data-manic="${f.manic?'':'yes'}" aria-pressed="${!!f.manic}">仅癫狂</button>`;
   html+=mode('difficulty','挑战难度',numbers('difficulty'),6,v=>v,Array.from({length:12},(_,i)=>String(i+1)),true,manic);
   if(astral){
    if(f.difficulty&&values('style').length)html+=mode('style','挑战风格',numbers('style'),5,v=>v,[],true);
    else f.style=''
   }
  }
 }else if(selected==='无光之境'){
  const zone=pick('zone','界域');
  const series=mode('series','间隙类型',values('series'),3);
  // The four rotation versions are independent of the numbered floors.
  const variant=pick('variant','版本',numbers('variant'),v=>'轮转 '+v);
  html=pair(zone,variant)+series+mode('floor','层数',numbers('floor'),rows.some(s=>s.floor>4)?8:4,v=>v,[],true)
 }else if(selected==='活动 / 支线'||selected==='其他'){
  const group=selected==='其他'?'':pick('chapter','活动');
  const kind=groups();
  html=pair(group,kind)+pair(floorPicker(),pick('number','关号',numbers('number'),v=>'第 '+v+' 关'));
  const dif=values('difficulty');
  html+=mode('difficulty','难度',[...difficulties,...['1','2','3']].filter(k=>dif.includes(k)),Math.min(dif.length+1,4))
 }else if(selected==='记忆回廊'){
  html=pair(pick('chapter','分组'))+mode('difficulty','难度',difficulties)
 }else if(selected==='模拟战'){
  html=pair(groups())+mode('difficulty','模拟战难度',numbers('difficulty'),5,v=>v,[],true)
 }else{
  html=`<div class="stage-list-title">${icon('list')}关卡目录</div>`+pick('chapter','分组')
 }
 root.classList.toggle('story',!!selected);
 root.innerHTML=html;
}
