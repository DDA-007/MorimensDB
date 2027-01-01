"use strict";
// The atlas is a separate local script so opening the character grid never has to parse it.
let atlas,atlasLoad,stage,stageIndex,stageResults=[],stageFilter=defaultStageFilter();
let mapLayout=0,mapNodes=[],mapSelection=-1,mapGroups=[],mapScale=1;
const mapKinds={hex:'六边格',chain:'线性路线',branch:'分支路线'};
const nodeGlyphs={
 '开始':['origin','pin'],'战斗':['fight','attack'],'随机战斗':['fight','attack'],'精英':['elite','elite'],'最终战':['boss','boss'],
 '剧情':['story','book'],'事件':['story','question'],'随机事件':['story','question'],'自性觉知':['story','question'],
 '联络点':['heal','heart'],'幻象':['purple','eye'],'锈蚀门扉':['metal','lock'],'锈蚀钥匙':['gold','key'],
 '灰烬遗迹':['gold','ruins'],'不牢固的地板':['metal','crack'],'探照灯':['gold','sun'],'黑印':['gold','wheel'],'造物':['gold','all'],
 '褪色遗骨':['metal','bone'],'隧道':['portal','tunnel'],'单行密道':['portal','next'],'密道出口':['portal','exit'],
 '融痕':['purple','shop'],'造物融痕':['purple','shop'],'刻印融痕':['purple','shop'],'恶沼':['purple','water'],'血污之池':['fight','water'],
 '隐藏奖励':['gold','star'],'指令节点':['story','cards'],'随机节点':['story','question'],'审查会探员':['fight','attack']
};
Object.assign(icons,{
 boss:'<path d="m6 8 6-3 6 3 4-5-1 8-3 2-1 5-5 4-5-4-1-5-3-2-1-8ZM8 11l2 2m6-2-2 2m-2 2v3"/>',
 elite:'<path d="M3 3l5 2 11 13-1 1L5 8zM21 3l-5 2-4 4m-2 4-5 5 1 1 6-5m2 5 5-5M5 14l5 5m-7 2 3-3m15 3-3-3"/>',
 question:'<path d="M7.4 8a4.6 4.6 0 1 1 7 3.9c-1.9 1.2-2.4 2-2.4 4.1m0 4v.2" stroke-width="2.5"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="1.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
 key:'<circle cx="16" cy="8" r="5"/><path d="m12.5 11.5-9 9m2-2 2.5 2.5m1-6 2 2"/>',
 ruins:'<path d="m2 8 10-6 10 6H2zm3 3v7m5-7v7m4-7v7m5-7v7M2 21h20"/>',
 crack:'<path d="m3 9 6-4 3 5-4 3 4 6zm12-4 6 4-8 10 4-7-3-2z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
 bone:'<path d="M6 9A3 3 0 1 1 9 6l9 9a3 3 0 1 1-3 3zm2 6-3 3m11-9 3-3"/>',
 tunnel:'<path d="M3 19v-7a9 9 0 0 1 18 0v7h-4v-7a5 5 0 0 0-10 0v7zM12 14v2m0 3v2"/>',
 exit:'<path d="M11 4H4v16h7m-1-8h12m-5-5 5 5-5 5"/>',
 shop:'<path d="M5 12v8h14v-8M2 8l3-5h14l3 5a3 3 0 0 1-5 2 3.4 3.4 0 0 1-5 0 3.4 3.4 0 0 1-5 0 3 3 0 0 1-5-2zm8 12v-5h4v5"/>',
 water:'<path d="M3 10q3-3 6 0t6 0 6 0M3 15q3-3 6 0t6 0 6 0M3 20q3-3 6 0t6 0 6 0M12 3v1"/>'
});
const nodeStyle=n=>nodeGlyphs[n]||['gold','all'];
function mapBundle(){
 if(window.MORIMENS_MAPS)return Promise.resolve(window.MORIMENS_MAPS);
 if(window.loadAtlas)return window.loadAtlas();
 if(!atlasLoad)atlasLoad=new Promise((ok,fail)=>{
  const s=document.createElement('script');s.src='data/maps.js';s.onload=()=>ok(window.MORIMENS_MAPS);s.onerror=fail;document.head.append(s)
 });
 return atlasLoad;
}
const stagePageSize=100;
function lastStagePage(){
 return stageResults.length<=600?0:Math.ceil(stageResults.length/stagePageSize)-1
}
function stageSearchKey(s){
 return [s.id,s.name,s.code,s.chapter,s.category,s.label,s.series,s.zone,
  s.chapter_number!=null?'第'+s.chapter_number+'章':'',s.wave?'第'+s.wave+'波':'',
  s.variant?'版本'+s.variant:'',s.difficulty,s.wave&&s.label.startsWith('G')?'G档':'',
  'Lv'+s.level,...(s.guide?.objectives||[]).map(o=>o.name),...(s.guide?.difficulties||[]).map(b=>'Lv'+b.level),
  ...(s.event_ids||[]).map(i=>atlas.events[i].name),...(atlas.resonances[s.resonance_group]?.nodes||[]).map(n=>n.name),...(s.initial_relics||[]).flatMap(r=>[r.name,r.game_id,r.label,r.group_zh,...(lookup(r.id)?.aliases||[])]),...s.node_names,...s.enemy_ids.map(i=>atlas.enemies[i].name)].map(fold).join(' ')
}
function categoryFilter(category,word='',enemy=''){
 const f={...defaultStageFilter(),category,word,enemy};
 if(category==='融灾'&&!word)f.chapter=atlas.stages.find(s=>s.category===category)?.chapter||'';
 return f
}
async function renderMap(fragment=''){
 const [id,params='']=fragment.split('?');
 if(!atlas){
  main.innerHTML='<div class="wrap empty">地图加载中…</div>';
  try{const data=await mapBundle();atlas={...data,stages:data.stages.filter(s=>s.series!=='测试')};stageIndex=new Map(atlas.stages.map(s=>[s.id,s]));atlas.stages.forEach(s=>s.search=stageSearchKey(s))}
  catch{main.innerHTML='<div class="wrap empty">地图暂时无法打开，请刷新后重试。</div>';return}
  if(screen!=='map'||(location.hash.split('/')[1]||'')!==fragment)return
 }
 const options=new URLSearchParams(params);
 const enemy=id==='find'?options.get('enemy'):'';
 const relic=id==='find'?atlas.initial_items?.[Number(options.get('relic'))]:null;
 const scene=id==='find'?atlas.events?.[Number(options.get('event'))]:null;
 const direct=stageIndex.get(Number(id));
 const initial=stageIndex.get(153550)||atlas.stages[0];
 const target=direct||stage||initial;
 if(direct&&!stageResults.includes(direct))stageFilter=filterForStage(direct);
 if(stage===undefined&&!direct)stageFilter=categoryFilter(initial.category);
 if(enemy){
  const category=options.get('category');
  stageFilter=categoryFilter(Object.hasOwn(atlas.meta.categories,category)?category:'',enemy,enemy);
  const monster=Number(options.get('monster'));
  if(atlas.enemies[monster]?.name===enemy)stageFilter.monster=monster
 }else if(relic){
  stageFilter={...categoryFilter('',relic.name),relic:relic.game_id}
 }else if(scene){
  stageFilter={...categoryFilter('',scene.name),eventId:scene.event_id}
 }
 main.innerHTML=`<div class="wrap browse atlas">${hero('map',stageFilter.word,'搜索关卡、节点、事件或敌人')}<div id="map-categories" class="toolbar"></div><div class="atlas-grid"><section id="stage-picker" aria-label="关卡目录"><div id="map-filters"></div><div id="map-pages"></div><div id="stage-list" tabindex="0"></div></section><section id="stage-view" aria-label="关卡布局"></section></div></div>`;
 updateStageFilters();filterStages();
 stage=!enemy&&!relic&&!scene&&stageResults.includes(target)?target:stageResults[0]||null;
 renderStageList(true);
 if(stage)selectStage(stage,direct&&['x','step','layout','segment'].some(k=>options.has(k))?options:null);else noStage();
 if(direct?.resonance_group&&options.has('resonance'))showJournal('resonances',Number(options.get('resonance')));
 else if(direct?.guide&&options.has('guide'))showJournal();
 else if(direct&&options.has('event'))openMapEvent(Number(options.get('event')));
 if(id&&!direct&&!enemy&&!relic&&!scene)toast('此关卡无可用布局，已显示可查阅的地图');
}
function filterStages(){
 const f=stageFilter,terms=f.word.split(/\s+/).map(fold).filter(Boolean),query=fold(f.word);
 const number=f.word.match(/(?:^|\s)(\d+)-(\d+)(?:\s|$)/);
 stageResults=atlas.stages.filter(s=>stageMatches(s)&&(
   f.eventId?s.event_ids?.includes(f.eventId):
   f.relic?s.initial_relics?.some(r=>r.game_id===f.relic):
   f.monster?s.enemy_ids.includes(f.monster):
   f.enemy?s.enemy_ids.some(i=>atlas.enemies[i].name===f.enemy):
   (!number||s.chapter_number===+number[1]&&s.stage_number===+number[2])&&terms.every(term=>s.search.includes(term))));
 if(query){
  const rank=s=>String(s.id)===query?4:fold(s.name)===query?3:fold(s.label)===query?2:fold(s.name).includes(query)?1:0;
  stageResults.sort((a,b)=>rank(b)-rank(a))
 }
 $('#count').textContent=num(stageResults.length)+' 关';$('#clear').hidden=!f.word;$('.search-box kbd').hidden=!!f.word;
}
function renderStageList(reveal=false){
 const f=stageFilter,box=$('#stage-list'),last=lastStagePage(),i=stageResults.indexOf(stage);
 f.page=last&&reveal&&i>=0?Math.floor(i/stagePageSize):Math.min(last,f.page);
 const shown=last?stageResults.slice(f.page*stagePageSize,(f.page+1)*stagePageSize):stageResults;
 const nav=(n,t)=>`<button data-stage-page="${n}" ${n<0||n>last||n===f.page?'disabled':''}>${t}</button>`;
 const pages=()=>choice('map-page','跳转页码',Array.from({length:last+1},(_,i)=>[i,(i+1)+' / '+(last+1)+' 页']),f.page);
 $('#map-pages').innerHTML=last?`${nav(0,'首页')}${nav(f.page-1,icon('left',16)+'<span class="sr-only">上一页</span>')}${pages()}${nav(f.page+1,icon('right',16)+'<span class="sr-only">下一页</span>')}${nav(last,'末页')}`:'';
 box.innerHTML=shown.length?shown.map(s=>`<button class="stage-row" data-stage="${s.id}" aria-current="${s===stage}"><span>${esc(s.name)}</span>${icon('right',16)}<small>${esc(stageCaption(s))}</small><b>${s.level?'Lv.'+(stageBand(s)?.level||s.level):''}</b></button>`).join(''):
 `<div class="stage-empty"><p>没有匹配的关卡</p>${f.word?btn('clear','清空搜索','reset'):btn('reset-map','清空筛选','reset')}</div>`;
 const on=$('[aria-current="true"]',box);
 box.scrollTop=reveal&&on?on.offsetTop-box.offsetTop-box.clientHeight/2+on.offsetHeight/2:0;
}
function stageCaption(s){
 if(s.random_steps)return s.chapter+' · 随机路线 · 难度 '+s.difficulty;
 if(s.category==='无光之境')return '第 '+s.floor+' 层'+(s.variant?' · 轮转 '+s.variant:' · 间隙');
 if(s.category==='日常挑战'&&s.style)return s.chapter+' · 风格 '+s.style+' · 难度 '+s.difficulty;
 if(s.category==='融灾'&&s.label.startsWith('G'))return s.chapter;
 if(s.category==='记忆回廊')return s.chapter+(s.label.includes('V2')?' · 第二版':'');
 if(s.category==='活动 / 支线'){
  const season=s.label.includes('复刻')?'复刻':s.series?.startsWith('支线')?s.series:'';
  return [s.chapter,season,s.floor?'第 '+s.floor+' 层':'',s.difficulty?(/^\d+$/.test(s.difficulty)?'难度 '+s.difficulty:s.difficulty):'',s.stage_number?'第 '+s.stage_number+' 关':''].filter(Boolean).join(' · ')
 }
 return [s.chapter,s.label!==s.name?s.label.replace('关卡组@',''):''].filter(Boolean).join(' · ')||s.category
}
function noStage(){
 $('#stage-view').innerHTML='<div class="empty"><h2>没有匹配的关卡</h2><p>可以修改搜索词，或切换到全部分类。</p>'+btn('reset-map','清空筛选','reset')+'</div>';
 stage=null;document.title='关卡地图 · 忘却前夜';
 history.replaceState(null,'','#map')
}
function filteredNode(s){
 const {enemy,monster,eventId}=stageFilter;
 const pos=namedMapNodes(s).find(n=>n.options.some(o=>eventId?o.event_ids?.includes(eventId):
  o.battles?.some(b=>b.enemies.some(m=>monster?m.id===monster:m.name===enemy))));
 if(!pos)return null;
 const keys=['layout','x','y','segment','group_id','step'].filter(k=>k in pos);
 return new URLSearchParams(keys.map(k=>[k,pos[k]]))
}
function selectStage(target,params=null){
 stage=target;mapLayout=0;mapSelection=-1;mapGroups=stage.segments?.map(s=>s.groups[0])||[];mapScale=1;
 const focus=!!params;
 if(!params&&(stageFilter.enemy||stageFilter.eventId))params=filteredNode(target);
 if(params){
  const layout=Number(params.get('layout')||1)-1;
  if(stage.layouts?.[layout])mapLayout=layout;
  const i=Number(params.get('segment'))-1,group=Number(params.get('group_id'));
  if(stage.segments?.[i]?.groups.includes(group))mapGroups[i]=group
 }
 document.title=stage.name+' · 关卡地图 · 忘却前夜';
 drawStage(params,focus);
}
function chooseStage(s,scroll=false){
 if(!s)return;
 const changed=stage!==s;
 if(changed)selectStage(s);
 const hash=stageFilter.enemy||stageFilter.eventId?nodeAnchor():'#map/'+s.id;
 if(location.hash!==hash)history.replaceState(null,'',hash);
 $$('.stage-row').forEach(e=>e.setAttribute('aria-current',e.dataset.stage===String(s.id)));
 if(scroll&&matchMedia('(max-width:850px)').matches)$('#stage-view').scrollIntoView({block:'start'});
}
function openMapFirst(){chooseStage(stageResults[0],true)}
function closestStage(old,key){
 if(!old||old.category!==stageFilter.category)return;
 if(stageResults.includes(old))return old;
 if(key==='difficulty'&&old.category==='主线'){
  const sameChapter=stageResults.filter(s=>s.chapter===old.chapter&&s.chapter_number===old.chapter_number);
  const same=sameChapter.find(s=>s.name===old.name);
  if(!same&&old.chapter_number)toast('当前关卡没有对应难度，已显示'+(sameChapter.length?'本章':'列表')+'首关');
  return same||sameChapter[0]
 }
 const keys={
  '融灾':['wave','difficulty','chapter'],'日常挑战':['style','difficulty','chapter','number'],
  '无光之境':['zone','floor','variant','series'],'主线':['chapter','difficulty','part','number'],
  '模拟战':['series','difficulty'],'记忆回廊':['chapter','difficulty'],
  '活动 / 支线':['chapter','series','floor','difficulty','number']
 }[old.category];
 if(!keys)return;
 let pool=stageResults;
 for(const field of keys){
  if(field===key)continue;
  const same=pool.filter(s=>stageField(s,field)===stageField(old,field));
  if(same.length)pool=same
 }
 return pool[0];
}
function findStages(key=''){
 $('#toast').classList.remove('open');
 stageFilter.page=0;
 // A numeric search pins one exact code. Release it when switching difficulty to follow the same battle.
 if(key==='difficulty'&&stage&&/^(?:\d+-\d+|[A-G]\d|\d{4,})$/i.test(stageFilter.word.trim()))$('#search').value=stageFilter.word='';
 filterStages();
 if(stageResults.length){
  chooseStage((key&&closestStage(stage,key))||stageResults[0])
 }else noStage();
 renderStageList(!!key)
}
function goStagePage(n){
 if(n<0||n>lastStagePage())return;
 stageFilter.page=n;
 chooseStage(stageResults[n*stagePageSize]);
 renderStageList()
}
function setStageFilter(k,value){
 stageFilter[k]=value;
 if(k==='chapter'&&stageFilter.category==='日常挑战'){
  stageFilter.style=stageFilter.number='';
 }
 if(k==='chapter'&&stageFilter.category==='主线')stageFilter.part='';
 if(k==='difficulty'&&!value)stageFilter.manic='';
 updateStageFilters();
 findStages(k);
}
function mapInput(el){
 if(el.id==='draw-search'){filterCandidates(el.value);return}
 if(el.id==='node-search'){listMatchingNodes(el.value);return}
 if(el.id!=='search')return;
 stageFilter.word=el.value;stageFilter.enemy='';stageFilter.eventId=stageFilter.monster=stageFilter.relic=0;
 findStages()
}
function mapChange(el){
 const key=el.id.replace(/^map-/,'');
 if(el.id.startsWith('map-')&&stageFields.includes(key))setStageFilter(key,el.value);
 if(el.id==='map-page')goStagePage(+el.value);
 if(el.id==='map-layout'){mapLayout=Number(el.value);mapSelection=-1;drawStage();rememberNode()}
 if(el.id.startsWith('branch-')){
  const segment=Number(el.id.split('-')[1])+1;
  mapGroups[segment-1]=Number(el.value);mapSelection=-1;
  drawStage(new URLSearchParams({segment,group_id:el.value,step:1}));rememberNode()
 }
}
function mapClick(el){
 const d=el.dataset,a=d.action;
 if(a==='guide'||a==='resonances'){showJournal(a);return}
 if(d.term&&modal.open){detailClick(el);return}
 if(d.field==='bracket'){changeBracket(+d.value);return}
 if(d.openEvent){openMapEvent(+d.openEvent);return}
 if(d.eventNext){followMapEvent(+d.eventNext,+d.choice);return}
 if(d.eventBack!=null){backMapEvent();return}
 if(a==='event-link'){copyText(mapEventLink(),'已复制事件链接');return}
 if(d.resonance){jumpResonance(+d.resonance);return}
 if(d.initial!=null){initialPopup(stage.initial_relics[+d.initial]);return}
 if(a==='node-list'){showNodeList();return}
 if(a==='node-copy'){copyText(stageText(mapSelection));return}
 if(d.locate!=null){
  closePopup();selectCell(+d.locate);rememberNode();
  const cell=$('.map-node[data-pick="'+d.locate+'"]');
  cell?.focus({preventScroll:true});cell?.scrollIntoView({block:'nearest',inline:'center'});return
 }
 if(d.cat!=null){stageFilter={...categoryFilter(d.cat,stageFilter.word,stageFilter.enemy),relic:stageFilter.relic,monster:stageFilter.monster,eventId:stageFilter.eventId};updateStageFilters();findStages()}
 if(d.mapField)setStageFilter(d.mapField,d[d.mapField]);
 if(d.stagePage!=null)goStagePage(+d.stagePage);
 if(a==='clear'){$('#search').value=stageFilter.word=stageFilter.enemy='';stageFilter.eventId=stageFilter.monster=stageFilter.relic=0;findStages();$('#search').focus()}
 if(a==='reset-map'){stageFilter=defaultStageFilter();$('#search').value='';updateStageFilters();findStages()}
 if(d.stage)chooseStage(stageIndex.get(+d.stage),true);
 if(d.pick!=null){
  selectCell(+d.pick);rememberNode();
  if(stage.random_steps){
   const gap=$('#map-detail').getBoundingClientRect().top+150-innerHeight;
   if(gap>0)window.scrollBy(0,Math.min(gap,Math.max(0,el.getBoundingClientRect().top-12)))
  }
 }
 if(d.legend){
  const options=mapNodes.map((cell,i)=>cell.options.some(v=>v.name===d.legend)?i:-1).filter(i=>i>=0);
  selectCell(options.find(i=>i>mapSelection)??options[0]);rememberNode();
  $('.map-node[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});
 }
 if(d.enemy)enemyPopup(+d.enemy);
 if(a==='map-json')saveJson('关卡-'+stage.id+'-'+stage.name,exportStage());
 if(a==='map-copy')copyText(stageText());
 if(a==='enlarge'){mapScale=mapScale===1?1.5:1;const box=$('.hex-box');box.style.setProperty('--zoom',mapScale);el.innerHTML=icon(mapScale===1?'plus':'minus',16)+(mapScale===1?'放大':'还原');el.setAttribute('aria-pressed',mapScale!==1)}
}
function stageHeading(){
 const s=stage,band=stageBand(s),more=s.layouts?.length>1?choice('map-layout','当前布局',s.layouts.map((v,i)=>[i,'布局 '+(i+1)]),mapLayout):'';
 return `<header class="stage-head"><div><div class="stage-meta">${esc([s.category,stageCaption(s)].filter(Boolean).join('　/　'))}</div><div class="stage-name"><h2>${esc(s.name)}</h2>${band?`<b>Lv.${band.level}</b>`:s.level?'<b>Lv.'+s.level+'</b>':''}</div></div><div class="stage-actions">${!band&&s.recommended_level>1&&s.recommended_level!==s.level?`<small>推荐 Lv.${s.recommended_level}</small>`:''}${more}${journalActions(s)}${btn('map-copy','复制路线','copy')}${btn('map-json','导出','download')}</div></header>`
}
function initialArt(item){
 const path=byId.get(item.id)?.image?.path;
 return path?`<img ${imageAttrs(path)} alt="">`:icon('wheel',30)
}
function initialVersion(item){
 const record=byId.get(item.id),v=record.details.variants.find(v=>v.id===item.variant_id);
 return {v,group:v.set_id&&record.details.sets.find(g=>g.id===v.set_id)}
}
function initialExport(item){
 const {v,group}=initialVersion(item);
 const result={...item,account_level:accountLevel,effect:gearText(v)};
 if(group)result.set_bonuses=group.bonuses.map(b=>({pieces:b.pieces,effect:gearText(b)}));
 return result
}
function initialStrip(s){
 if(!s.initial_relics?.length)return '';
 return `<section class="initial-strip" aria-label="初始造物"><h3>初始造物</h3><div>${s.initial_relics.map((item,i)=>`<button data-initial="${i}" aria-haspopup="dialog">${initialArt(item)}<span>${esc(item.name)}<small>${esc(relicLabel(initialVersion(item).v))}</small></span>${icon('right',14)}</button>`).join('')}</div></section>`
}
function initialPopup(item){
 const {v,group:g}=initialVersion(item);
 const scaled=Object.values(v.effect_args).some(x=>x.kind!=='fixed');
 popup(item.name,`<div class="initial-info"><div>${initialArt(item)}<span>${esc(relicLabel(v))}${scaled?' · 守密人 Lv.'+accountLevel:''}</span></div><p>${esc(gearText(v))}</p>${g?`<section class="set-panel">${setSummary(g)}</section>`:''}<a class="btn" href="#${item.id.replace(':','/')}/${item.variant_id}">造物详情 ${icon('right',15)}</a></div>`)
}
function nodeInfo(id){
 const node=atlas.nodes[id],kind=atlas.node_types[node.type];
 const info={id,type:node.type,name:kind[0],battles:node.battle?[node.battle]:[]};
 if(node.title)info.title=node.title;
 if(node.text)info.text=node.text;
 if(node.event_id)Object.assign(info,{event_id:node.event_id,event_ids:node.event_ids,title:atlas.events[node.event_id].name});
 return info
}
function makeCell(options,coord,location){
 const i=mapNodes.length;
 mapNodes.push({options,coord,location});
 return i;
}
function nodeAnchor(i=mapSelection){
 return '#map/'+stage.id+'?'+new URLSearchParams(mapNodes[i].location)
}
function rememberNode(){
 const hash=nodeAnchor();
 if(location.hash!==hash)history.replaceState(null,'',hash)
}
function cellButton(i,css=''){
 const {options,coord}=mapNodes[i],name=options[0].name,[tone,glyph]=nodeStyle(name);
 const title=coord+' · '+nodeCaption(mapNodes[i]);
 const where=Object.entries(mapNodes[i].location).map(([k,v])=>'data-'+k.replace('_','-')+'="'+v+'"').join(' ');
 return `<button data-pick="${i}" ${where} class="map-node tone-${tone}" aria-label="${esc(title)}" title="${esc(title)}" style="${css}" aria-pressed="false"><span>${icon(glyph,22)}${options.length>1?'<b>'+options.length+'</b>':''}</span></button>`;
}
function hexLayout(){
 const layout=atlas.layouts[stage.layouts[mapLayout]];
 const walls=new Set(layout.walls.map(x=>x.join(','))),cellIndex=new Map();
 for(const [x,y,...ids] of layout.cells)cellIndex.set([x,y].join(','),makeCell(ids.map(nodeInfo),`坐标 (${x}, ${y})`,{layout:mapLayout+1,x,y}));
 // Use the original odd-row offset. Only crop blank, impassable outer rows.
 const positions=[];
 for(let y=8;y>=1;y--)for(let x=1;x<=13;x++){
  const key=[x,y].join(',');
  positions.push({x:x+(y%2)*.5,y:(8-y)*Math.sqrt(.75),i:cellIndex.get(key),wall:walls.has(key)})
 }
 const valid=positions.filter(p=>p.i!=null||!p.wall);
 const xs=valid.map(p=>p.x),ys=valid.map(p=>p.y);
 const w=Math.max(7,Math.max(...xs)-Math.min(...xs)+1.5),h=Math.max(4,Math.max(...ys)-Math.min(...ys)+1.6);
 const centerX=(Math.min(...xs)+Math.max(...xs))/2,centerY=(Math.min(...ys)+Math.max(...ys))/2;
 let markup='';
 for(const p of positions){
  const left=50+(p.x-centerX)/w*100,top=50+(p.y-centerY)/h*100;
  const css=`left:${left}%;top:${top}%`;
  if(p.i==null)markup+=`<i class="map-node terrain ${p.wall?'wall':''}" style="${css}" aria-hidden="true"><span></span></i>`;
  else markup+=cellButton(p.i,css)
 }
 return `<div class="hex-box" style="--zoom:${mapScale};--width:${w};--height:${h}"><div class="hex-plane">${markup}</div></div>`
}
function chainLayout(){
 return `<div class="chain${stage.random_steps?' random-chain':''}">${stage.chain.map((id,i)=>{
 const index=makeCell((atlas.nodes[id].node_ids||[id]).map(nodeInfo),'第 '+(i+1)+' 步',{step:i+1});
 return `<div class="chain-item"><small>${String(i+1).padStart(2,'0')}</small>${cellButton(index)}<span>${esc(mapNodes[index].options[0].name.replace('首领战特殊事件','首领事件'))}</span></div>`
 }).join('')}</div>`
}
function branchOptions(o){return o.node_ids?o.node_ids.map(nodeInfo):[o]}
function branchLayout(){
 return `<div class="branches">${stage.segments.map((seg,i)=>{
  const group=atlas.groups[mapGroups[i]];
  const picker=seg.groups.length>1?choice('branch-'+i,'第 '+(i+1)+' 段分支',seg.groups.map(id=>[id,atlas.groups[id].name]),mapGroups[i]):'';
  return `<section><div class="branch-name"><b>${i+1}　${esc(seg.name)}</b><small>${seg.random?'随机分支':'固定段'}</small>${picker}</div><div class="branch-options">${group.options.map((o,j)=>cellButton(makeCell(branchOptions(o),`第 ${i+1} 段 · ${group.name} · 第 ${j+1} 步${seg.random?'（当前分支）':''}`,{segment:i+1,group_id:mapGroups[i],step:j+1}))).join('')}</div></section>`
 }).join('')}</div>`
}
function stageLegend(){
 const names=new Map();
 for(const cell of mapNodes)for(const name of new Set(cell.options.map(o=>o.name)))names.set(name,(names.get(name)||0)+1);
 const priority=['开始','战斗','精英','最终战','事件','联络点','锈蚀钥匙','锈蚀门扉'];
 const rank=k=>priority.includes(k)?priority.indexOf(k):20;
 return `<div class="legend" aria-label="按类型定位节点">${[...names.keys()].sort((a,b)=>rank(a)-rank(b)).map(name=>{const [tone,glyph]=nodeStyle(name);return `<button class="tone-${tone}" data-legend="${esc(name)}" title="定位下一个${esc(name)}">${icon(glyph,16)}${esc(name)} <span>${names.get(name)}</span></button>`}).join('')}</div>`
}
function drawStage(params=null,focus=false){
 mapNodes=[];
 const hex=stage.kind==='hex';
 const layout=hex?hexLayout():stage.kind==='chain'?chainLayout():branchLayout();
 $('#stage-view').innerHTML=`${stageHeading()}${initialStrip(stage)}<div class="map-canvas"><div class="chart-label"><span>${icon(hex?'grid':'map',16)} ${stage.random_steps?'随机路线':mapKinds[stage.kind]} · ${mapNodes.length} 个节点</span><span>${btn('node-list','节点一览','list','quiet')}${hex?'<button data-action="enlarge" aria-pressed="false">'+icon('plus',16)+'放大</button>':''}</span></div>${layout}</div>${stageLegend()}<section id="map-detail" aria-live="polite"></section><div class="map-note"><span>${mapNodes.some(m=>m.options.length>1)?'角标表示该格的候选节点数。':''}点击图例依次定位。</span>${btn('node-copy','复制节点','copy','quiet')}</div>`;
 if(params){
  mapSelection=mapNodes.findIndex(m=>Object.entries(m.location).every(([key,n])=>Number(params.get(key)??(key==='layout'?1:0))===n));
  if(mapSelection<0){
   toast('当前布局没有这个位置，已显示本关地图');
   history.replaceState(null,'','#map/'+stage.id)
  }
 }
 if(mapSelection<0||!mapNodes[mapSelection]){
  const boss=mapNodes.findIndex(m=>m.options.some(o=>o.name==='最终战'));
  const fight=mapNodes.findIndex(m=>m.options.some(o=>o.battles.length));
  mapSelection=boss>=0?boss:fight>=0?fight:0
 }
 selectCell(mapSelection);
 if(focus)requestAnimationFrame(()=>{
  const el=$('.map-node[aria-pressed="true"]');
  if(el&&screen==='map'){
   const box=$('#stage-view');
   if(box.getBoundingClientRect().bottom>innerHeight)box.scrollIntoView({block:'start'});
   el.scrollIntoView({block:'nearest',inline:'center'})
  }
 })
}


const battleRanks={Common:'普通战',Boss:'最终战',Elite:'精英战',PVP:'相位对弈',PVP_TRAINING:'演练'};
function enemyStats(m){
 const band=stageBand(stage);
 const bases=atlas.base_stats[band?.stats_id||stage.stats_id]||[];
 const matches=bases.filter(b=>b[4]===m.stat_type);
 const chosen=matches.find(b=>b[0]===(band?.level||stage.level))|| (matches.length===1?matches[0]:null);
 if(!chosen||m.hp==null||m.attack==null)return null;
 return {level:chosen[0],hp:Math.round(chosen[1]*m.hp),attack:Math.round(chosen[2]*m.attack),defense:m.defense==null?null:Math.round(chosen[3]*m.defense)}
}
function enemyFace(m){
 return m.image?`<img ${imageAttrs(m.image)} loading="lazy" alt="">`:icon(m.grade==='Boss'?'boss':'attack',25)
}
function enemyPopup(id){
 const m=atlas.enemies[id],stats=enemyStats(m);
 const entry=lookup(m.record_id);
 const dest=encounterLink(m.name);
 const links=(entry?`<a class="quiet" href="${route(entry)}/foe-${id}">怪物档案${icon('right',15)}</a>`:'')+
  (location.hash!==dest?`<a class="quiet" href="${esc(dest)}">查找出没关卡${icon('right',15)}</a>`:'');
 popup(m.name,`<div class="reading"><div class="foe-title">${enemyFace(m)}<div>${esc(battleRanks[m.grade]||m.grade)}<p>${esc(m.description)}</p></div></div><h3>${esc(stage.name)}${stats?' · Lv.'+stats.level:''}</h3>${stats?`<dl class="foe-stats">${panel('生命',num(stats.hp))}${panel('攻击',num(stats.attack))}${panel('防御',num(stats.defense))}</dl><p>战斗前属性估算</p>`:''}<div class="credit-links">${links}</div></div>`)
}
function showFight(bid,number){
 const b=atlas.battles[bid];
 const counts=new Map();
 for(const [id] of b.enemies)counts.set(id,(counts.get(id)||0)+1);
 return `<div class="encounter">${number?'<small>候选 '+number+' · '+esc(battleRanks[b.rank]||b.rank)+'</small>':''}<div class="foes">${[...counts.entries()].map(([id,n])=>{
  const m=atlas.enemies[id],stats=enemyStats(m);
  return `<button data-enemy="${id}">${enemyFace(m)}<span>${esc(m.name)}${n>1?' × '+n:''}${stats?'<small>Lv.'+stats.level+'　估算生命 '+num(stats.hp)+'</small>':''}</span>${icon('right',16)}</button>`
 }).join('')||'<small>随机遭遇</small>'}</div></div>`
}
// Merge identical display text only. Machine-readable exports keep source order and IDs.
function displayOptions(node){
 const seen=new Map();
 for(const o of node.options){
  const key=JSON.stringify([o.name,o.title,o.event_id,o.text||atlas.node_types[o.type]?.[1],o.battles]);
  const row=seen.get(key)||{option:o,count:0};
  row.count++;seen.set(key,row)
 }
 return [...seen.values()]
}
function candidatePanel(node){
 const first=node.options[0],events=!!first.event_id,[tone,ic]=nodeStyle(first.name);
 const placeholder=events?'查找事件或选项':'查找敌人';
 const cards=node.options.map((o,i)=>{
  const serial=`<small>${String(i+1).padStart(2,'0')}</small>`;
  if(events){
   const e=atlas.events[o.event_id],id=o.event_ids.includes(stageFilter.eventId)?stageFilter.eventId:o.event_id;
   const choices=e.choices.map(c=>c.label).join(' · ');
   return `<button data-candidate data-open-event="${id}" aria-haspopup="dialog" title="${esc(choices)}" data-find="${esc(choices)}">${serial}<span>${esc(e.name)}</span>${icon('right',14)}</button>`
  }
  const foes=new Map();
  for(const bid of o.battles)for(const [id] of atlas.battles[bid].enemies)foes.set(id,(foes.get(id)||0)+1);
  return `<div data-candidate>${serial}<div>${[...foes].map(([id,n])=>{
   const m=atlas.enemies[id],chosen=stageFilter.monster?id===stageFilter.monster:m.name===stageFilter.enemy;
   return `<button data-enemy="${id}" aria-haspopup="dialog" class="${chosen?'foe-match':''}">${enemyFace(m)}<span>${esc(m.name)}${n>1?' × '+n:''}</span></button>`
  }).join('')}</div></div>`
 }).join('');
 return `<section class="draw-pool"><div class="draw-head"><h3 class="tone-${tone}">${icon(ic,21)} ${esc(node.coord)} · ${esc(first.name)}</h3>
  <span id="draw-total">随机候选 · ${node.options.length} ${events?'项':'组'}</span>
  <label>${icon('search',16)}<input id="draw-search" type="search" autocomplete="off" aria-label="${placeholder}" placeholder="${placeholder}"></label>
 </div><div class="draw-grid${events?' draw-events':''}">${cards}</div><p class="hint" hidden>没有符合条件的候选。</p></section>`
}
function filterCandidates(word){
 const terms=word.split(/\s+/).map(fold).filter(Boolean);
 const list=$$('[data-candidate]');let count=0;
 for(const el of list){
  const text=fold(el.textContent+' '+(el.dataset.find||''));
  el.hidden=!terms.every(term=>text.includes(term));
  if(!el.hidden)count++
 }
 $('#draw-total').textContent=terms.length?`候选 · ${count} / ${list.length}`:`随机候选 · ${count} ${list[0]?.dataset.openEvent?'项':'组'}`;
 $('.draw-pool .hint').hidden=count>0
}
function selectCell(index){
 const node=mapNodes[index];if(!node)return;
 mapSelection=index;
 for(const el of $$('[data-pick]'))el.setAttribute('aria-pressed',+el.dataset.pick===index);
 for(const el of $$('[data-legend]'))el.setAttribute('aria-pressed',node.options.some(o=>o.name===el.dataset.legend));
 const pool=stage.random_steps&&node.options.length>1;
 $('#map-detail').innerHTML=pool?candidatePanel(node):displayOptions(node).map(({option:o,count},i)=>{
  const [tone,ic]=nodeStyle(o.name);
  const desc=o.text&&o.text===o.title?'':o.text||atlas.node_types[o.type]?.[1]||'';
  const title=o.event_id&&o.name!==o.title?o.name+' · '+o.title:o.title||o.name;
  const eventId=o.event_ids?.includes(stageFilter.eventId)?stageFilter.eventId:o.event_id;
  const eventBtn=eventId?`<button class="btn event-open" aria-haspopup="dialog" data-open-event="${eventId}">${icon('book',16)}查看事件${icon('right',15)}</button>`:'';
  const label=count>1?' · '+count+' 个同类候选':node.options.length>1?' · 候选 '+(i+1):'';
  const hint=o.event_id&&o.name==='事件'?'选项　'+[...new Set(atlas.events[o.event_id].choices.map(c=>c.label))].join(' · '):desc;
  return `<article class="map-info"><div><h3 class="tone-${tone}">${icon(ic,22)} ${esc(title)}<small>${esc(node.coord)}${label}</small></h3>${hint?'<p>'+esc(hint)+'</p>':''}</div>${eventBtn}${o.battles.length?'<div class="encounters">'+o.battles.map((id,j)=>showFight(id,o.battles.length>1?j+1:0)).join('')+'</div>':''}</article>`
 }).join('');
 let data=$('#stage-data');
 if(!data){
  data=document.createElement('script');data.type='application/json';data.id='stage-data';$('#stage-view').append(data)
 }
 data.textContent=JSON.stringify(exportStage()).replace(/</g,'\\u003c');
}
function namedMapNodes(s=stage){
 const battle=id=>{
  const b=atlas.battles[id];
  return {id,rank:b.rank,enemies:b.enemies.map(([id,position])=>({id,position,name:atlas.enemies[id].name,record_id:atlas.enemies[id].record_id,page:'index.html#'+atlas.enemies[id].record_id.replace(':','/')+'/foe-'+id}))}
 };
 const detailed=o=>{
  const info={type_id:o.type,name:o.name},description=o.text||atlas.node_types[o.type]?.[1];
  if(o.id!=null)info.node_id=o.id;
  if(o.title)info.title=o.title;
  if(o.event_id){info.event_id=o.event_id;info.event_ids=o.event_ids}
  if(description)info.description=description;
  if(o.battles.length)info.battles=o.battles.map(battle);
  return info
 };
 const entry=id=>detailed(nodeInfo(id));
 if(s.kind==='hex')return s.layouts.flatMap((layout_id,j)=>atlas.layouts[layout_id].cells.map(([x,y,...ids])=>({layout:j+1,layout_id,x,y,options:ids.map(entry)})));
 if(s.kind==='chain')return s.chain.map((id,j)=>{
  const choices=atlas.nodes[id].node_ids;
  return choices?{step:j+1,random_node_id:id,options:choices.map(entry)}:{step:j+1,options:[entry(id)]}
 });
 return s.segments.flatMap((segment,j)=>segment.groups.flatMap(group_id=>{
  const group=atlas.groups[group_id];
  return group.options.map((o,i)=>({segment:j+1,segment_name:segment.name,random_branch:segment.random,group_id,group_name:group.name,step:i+1,...(o.random_node_id?{random_node_id:o.random_node_id}:{}),options:branchOptions(o).map(detailed)}))
 }))
}
function eventsForStage(positions,selection){
 const entries={};
 for(const step of [selection,...positions]){
  let page;
  for(const option of step.options)for(const id of option.event_ids||[]){
   if(entries[id])continue;
   if(!page){
    const address=new URLSearchParams();
    for(const k of ['layout','x','y','segment','group_id','step'])if(k in step)address.set(k,step[k]);
    page='index.html#map/'+stage.id+'?'+address
   }
   entries[id]={...atlas.events[id],page:page+'&event='+id}
  }
 }
 return entries
}
function exportStage(){
 const {search,...data}=stage;
 if(data.initial_relics)data.initial_relics=data.initial_relics.map(initialExport);
 const subset=(table,ids)=>Object.fromEntries([...new Set(ids)].map(k=>[k,table[k]]));
 const groups=subset(atlas.groups,stage.segments?.flatMap(v=>v.groups)||[]);
 const layouts=subset(atlas.layouts,stage.layouts||[]);
 const nodeIds=stage.chain||Object.values(layouts).flatMap(v=>v.cells.flatMap(c=>c.slice(2)));
 const branchIds=Object.values(groups).flatMap(g=>g.options.flatMap(o=>o.node_ids||[]));
 const nodes=subset(atlas.nodes,[...nodeIds,...branchIds,...nodeIds.flatMap(id=>atlas.nodes[id].node_ids||[])]);
 const options=[...Object.values(nodes),...Object.values(groups).flatMap(g=>g.options)];
 const node_types=subset(atlas.node_types,options.map(v=>v.type));
 const battles=subset(atlas.battles,options.flatMap(v=>v.battles||(v.battle?[v.battle]:[])));
 const enemies=subset(atlas.enemies,stage.enemy_ids);
 const node_list=namedMapNodes(),current=mapNodes[mapSelection];
 const chosen=node_list.find(n=>Object.entries(current.location).every(([k,v])=>n[k]===v));
 const selection={...chosen,position:current.coord,page:'index.html'+nodeAnchor()};
 if(stage.kind==='branch')selection.group_ids=[...mapGroups];
 const band=stageBand(stage);
 if(band)data.selected_difficulty={...band,account_level:accountLevel};
 if(stage.event_ids)data.events=eventsForStage(node_list,selection);
 if(stage.resonance_group)data.resonances=atlas.resonances[stage.resonance_group];
 const source=stage.source_kind==='game_data'?atlas.meta.game_source:atlas.meta.source;
 const snapshot=stage.source_kind==='game_data'?atlas.meta.game_snapshot:atlas.meta.snapshot;
 return {...data,id:'stage:'+stage.id,game_id:stage.id,type:'stage',game_snapshot:atlas.meta.game_snapshot,node_list,selection,layout_ids:stage.layouts,layouts,groups,nodes,node_types,battles,enemies,base_stats:atlas.base_stats[band?.stats_id||stage.stats_id],source_url:source,snapshot,meta:{source,snapshot,coordinates:atlas.meta.coordinates,base_stats:atlas.meta.base_stats}}
}
function encounterNames(o,positions=false){
 return o.battles.map(bid=>atlas.battles[bid].enemies.map(([id,pos])=>atlas.enemies[id].name+(positions?'〔站位 '+pos+'〕':'')).join('、')).join(' 或 ')
}
function nodeSummary(n,positions=false){
 return displayOptions(n).map(({option:o,count})=>{
  const foes=encounterNames(o,positions);
  return (o.title&&o.title!==o.name?o.name+' · '+o.title:o.name)+(foes?'（'+foes+'）':'')+(count>1?'（'+count+' 个同类候选）':'')
 }).join(' 或 ')
}
function nodeCaption(n){
 return n.options.length>5?n.options[0].name+' · '+n.options.length+' 个候选':nodeSummary(n)
}
function stageText(index){
 const s=stage;
 const label=[s.name,s.category,stageCaption(s),'#'+s.id].join('　');
 const place=(s.random_steps?'随机路线':mapKinds[s.kind])+(s.kind==='hex'?' · 布局 '+(mapLayout+1)+' · 横坐标向右，纵坐标向上':s.kind==='branch'?' · 当前选择的分支':'');
 const nodes=index==null?mapNodes:[mapNodes[index]];
 const rows=nodes.map(n=>n.coord+'　'+nodeSummary(n,true)+(index==null?'':'\n'+[...new Set(n.options.map(o=>o.text||atlas.node_types[o.type]?.[1]).filter(Boolean))].join('\n')));
 if(index!=null)for(const id of new Set(nodes[0].options.map(o=>o.event_id).filter(Boolean))){
  const e=atlas.events[id];
  rows.push(e.text,...e.choices.map(c=>[c.label,c.visible_when,c.condition,c.effect,...(c.notes||[])].filter(Boolean).join(' · ')))
 }
 const initial=(s.initial_relics||[]).map(item=>{
  const {v,group:g}=initialVersion(item);
  return ['初始造物　'+item.name+'（'+relicLabel(v)+'）　'+gearText(v),...(g?g.bonuses.map(b=>g.name+' '+b.pieces+' 件　'+gearText(b)):[])].join('\n')
 });
 return [label,...initial,place,...rows,'来源　'+(s.source_kind==='game_data'?atlas.meta.game_source:atlas.meta.source)].join('\n')
}
function showNodeList(){
 popup('节点一览',`<div class="node-lookup"><label>${icon('search')}<input id="node-search" type="search" autocomplete="off" aria-label="搜索本关节点" placeholder="节点、事件、敌人或坐标"></label><span id="node-total" aria-live="polite"></span></div><div id="node-results"></div>`,'wide node-index');
 listMatchingNodes('');
 if(!matchMedia('(max-width:780px)').matches)$('#node-search').focus()
}
function listMatchingNodes(word){
 const parts=word.split(/\s+/).map(fold).filter(Boolean),xy=word.match(/^\s*[(（]?\s*(\d+)[\s,，、]+\s*(\d+)\s*[)）]?\s*$/);
 const matches=[];
 for(const [i,n] of mapNodes.entries()){
  const events=n.options.flatMap(o=>o.event_ids||[]).map(id=>id+' '+atlas.events[id].name);
  const summary=nodeSummary(n),text=fold([n.coord,summary,...events].join(' '));
  if(xy&&stage.kind==='hex'?n.coord!==`坐标 (${+xy[1]}, ${+xy[2]})`:!parts.every(k=>text.includes(k)))continue;
  const [tone,glyph]=nodeStyle(n.options[0].name);
  matches.push(`<button class="tone-${tone}" data-locate="${i}" aria-current="${i===mapSelection}">${icon(glyph)}<span><small>${esc(n.coord)}</small>${esc(nodeCaption(n))}</span>${icon('right',15)}</button>`)
 }
 $('#node-total').textContent=matches.length+' / '+mapNodes.length;
 $('#node-results').innerHTML=matches.join('')||'<p class="hint">没有找到匹配的节点。</p>'
}
