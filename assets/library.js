"use strict";
// Match all active facets against one particular version. A row can have multiple values on one axis.
const realmOrder=['混沌','深海','血肉','超维','忘却篇','无','其他'];
const originOrder=['调查行动','特遣记录','意识潜游','幻梦深潜','无光之境','超验存在','融蚀之墟','禁忌纂录','融蚀深渊','融灾禁区','唤醒体','活动'];
const typeOrder='原初 主宰 潜能 统御 处决 腐蚀 洞察 凋亡 血祭 无明 漫溢 汇流 交融 超维 血肉 深海 起源 萌芽 节律 无厌 脓血 狂想 诡丽 适性 进击 戏法 诅咒 护佑 双生 增殖 至臻 即刻 初始 事件 受祝 负罪 活动 维度影像 创构'.split(' ');
const duelTypes=['pvp_kit','pvp_wheel','pvp_posse','pvp_state'];
const isDuel=t=>duelTypes.includes(t);
const isArchive=t=>t==='book'||t==='pvp';
const archiveOf=t=>isDuel(t)?'pvp':'book';
const duelCosts=['0','1','2','3','4','5','X','持有'];
const libraryGroups={
 relic:[['source','分类',['星辰篇','忘却篇','维度影像','活动','时灵摆','唤醒体专属','其他']],
  ['tier','品质',['银','金','特殊','诅咒','受祝','负罪','初始','强化','专属','灵摆']],
  ['group','类型',typeOrder],['obtain','来源',originOrder],['origin','界域',realmOrder],['quality','稀有度',['SSR','SR','N']]],
 posse:[['group','类型',['普通钥令','原初记忆']],['origin','界域',realmOrder],['owner','归属']],
 covenant:[['stat','主属性'],['obtain','获取途径']],
 orison:[['tier','品质',['普通','高级','特殊']]],
 enemy:[['battle','战斗',['普通战','精英战','最终战']],['grade','阶层',['主宰','精英','眷族','空壳']],['origin','界域',realmOrder],['species','类型']],
 glossary:[['topic','类别',['界域','界域机制','属性','卡牌机制','衍生卡','战斗机制','战斗词条','专属机制','命轮效果','敌人特性']]],
 pvp_kit:[['position','定位',['守护','斗争','灵智','凶星','祝福']],['origin','界域',realmOrder],['cost','算力',duelCosts]],
 pvp_wheel:[['cost','算力',duelCosts],['quality','稀有度',['SSR','SR','R']],['origin','界域',realmOrder]],
 pvp_posse:[['origin','界域',realmOrder],['owner','归属']],
 pvp_state:[['topic','类别',['伤害','防护','控制','目标','资源','回合','卡牌']]],
 mode:[['play','对局类型']]
};
const asList=x=>Array.isArray(x)?x:(x?[x]:[]);
const actorsByName=new Map(records.filter(r=>r.type==='character').map(r=>[r.name,r]));
const libLabel=(k,x)=>k==='tier'?({银:'白银',金:'黄金'})[x]||x:x;
const libraryPageSize=48;
const compactLibrary=matchMedia('(max-width: 900px), (max-height: 700px)');
const shortLibrary=matchMedia('(max-height: 700px) and (max-width: 540px), (max-height: 520px)');
const libraryIcons={
 filter:'<path d="M3 6h18M3 12h18M3 18h18"/><path d="M8 4v4m8 2v4m-6 2v4" stroke-width="3"/>',
 mosaic:'<path d="M4 4h3v3H4zm6.5 0h3v3h-3zM17 4h3v3h-3zM4 10.5h3v3H4zm6.5 0h3v3h-3zm6.5 0h3v3h-3zM4 17h3v3H4zm6.5 0h3v3h-3zm6.5 0h3v3h-3z"/>',
 relic:'<path d="m4 8 4-5h8l4 5-8 13L4 8Zm0 0h16M8 3l2 5 2 13 2-13 2-5"/>',
 posse:'<circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="1"/><path d="m12 12 9 9m-6-6 3-3m0 6 3-3"/>',
 covenant:'<path d="m12 2 8 5v10l-8 5-8-5V7l8-5ZM4 7l8 5 8-5M12 12v10"/><circle cx="12" cy="7" r="1.5"/>',
 orison:'<path d="M12 2 4 7v10l8 5 8-5V7l-8-5ZM8 16l8-8m-8 0 8 8m-4-11v14"/>',
 glossary:'<circle cx="12" cy="12" r="8.7"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8ZM12 1v3m0 16v3M1 12h3m16 0h3"/>',
 pvp_kit:'<path d="M4 4h4l11 13-2 2L4 8V4Zm11 16 5-5m-2 3 3 3M16 4h4v4l-4 4m-5-1 5-7M8 13l-4 4 3 3 5-5m-9 0 6 6m-3-3-3 3"/>',
 enemy:'<path d="M4 14 2 4l6 4 4-2 4 2 6-4-2 10-3 5-5 3-5-3-3-5Zm3-2 3 2m7-2-3 2m-4 4 2-1 2 1"/>',
 mode:'<path d="M5 22V3m0 1c6-5 8 5 15 0v10c-7 5-10-5-15 0"/>',
 bless:'<path d="M12 3v18M3 12h18M8 8 4 4m12 4 4-4M8 16l-4 4m12-4 4 4"/><circle cx="12" cy="12" r="5"/>',
 fate:'<path d="m12 2 2 7 7 3-7 2-2 8-2-8-7-2 7-3 2-7ZM3 4l3 3m12 10 3 3M3 20l3-3M18 7l3-3"/>',
 mind:'<path d="M2 12Q12-4 22 12 12 28 2 12ZM12 1v3m0 16v3"/><circle cx="12" cy="12" r="4"/>'
};
Object.assign(icons,libraryIcons,{pvp:libraryIcons.pvp_kit,pvp_state:libraryIcons.glossary,pvp_wheel:icons.wheel,pvp_posse:libraryIcons.posse});
const positionIcon={'守护':'shield','斗争':'attack','祝福':'bless','凶星':'fate','灵智':'mind'};
function subjectIcon(r){
 return positionIcon[r.role]||({'属性':'heart','战斗词条':'mind','专属机制':'fate','战斗机制':'attack','卡牌机制':'list','衍生卡':'cards','命轮效果':'wheel','敌人特性':'enemy','界域机制':'glossary'})[r.role]||r.type
}
function libraryVersions(r){
 const d=r.details;
 switch(r.type){
 case 'relic':return d.variants.map(v=>({recordId:r.id,source:v.category_zh,group:v.group_zh,tier:v.tier_zh,quality:v.rarity,origin:d.realm_label,obtain:v.acquisition_modes,variant:v}));
 case 'posse':return [{group:d.classification_zh,origin:d.realm_label,owner:d.owner}];
 case 'covenant':return [{stat:r.role,obtain:d.acquisition_group}];
 case 'orison':return d.variants.map(v=>({tier:v.tier,variant:v}));
 case 'glossary':return [{topic:r.role}];
 case 'enemy':return [{battle:d.battle_types,grade:d['阶层']?.split('、'),origin:baseRealm(r),species:d['怪物类型']?.split('、')}];
 case 'pvp_kit':return [{position:r.role,origin:baseRealm(r),cost:[...new Set(d.traphase_cards.filter(c=>c.kind==='技能').map(c=>String(c.cost??c.cost_mode)))]}];
 case 'pvp_wheel':return [{cost:String(d.traphase_cards[0].cost),quality:r.rarity,origin:r.realm}];
 case 'pvp_posse':return [{origin:d.realm_label,owner:d.owner}];
 case 'pvp_state':return [{topic:d.topic}];
 case 'mode':return [{play:r.mode_scope==='pvp'?'玩家对战':'探索与挑战'}];
 default:return [{}]
 }
}
const versions=new Map(records.map(r=>[r.id,libraryVersions(r)]));
function relicName(r,v){
 if(!v)return r.name;
 if(v.name_zh)return v.name_zh;
 const prefix=['受祝','负罪'].includes(v.tier_zh)?v.tier_zh+'·':'';
 const beta=v.name_en?.includes('β')||v.label.endsWith('β');
 const plus=/\+\s*β?$/u.test(v.name_en)?'+':'';
 if(v.name_en?.startsWith('☆')&&!r.name.startsWith('☆'))return '☆'+r.name+'☆';
 if(v.category_zh==='时灵摆'&&/[α-ι]"?$/.test(v.name_en)){
  return r.name.replace(/[α-ι]/,v.name_en.match(/([α-ι])"?$/)[1])
 }
 return prefix+r.name+plus+(beta?'β':'')
}
function libraryFields(t){return libraryGroups[t]||[]}
function exclusiveField(type,key){return key==='source'||type==='posse'&&key==='group'}
function libraryRecords(t){
 const entries=records.filter(r=>r.type===t);
 if(t!=='relic'&&t!=='orison')return entries;
 return entries.flatMap(r=>versions.get(r.id).map(picked=>{
  const v=picked.variant,name=t==='relic'?relicName(r,v):r.name;
  const g=v.set_id&&r.details.sets.find(g=>g.id===v.set_id);
  const labels=[r.name,name,...r.aliases.filter(a=>!a.endsWith('+')),r.details.name_en,r.details.realm_label,
   v.name_en,v.name_zh,v.game_id,v.enchant_id,...(v.aliases||[]),v.label,v.category_zh,v.group_zh,v.tier_zh,libLabel('tier',v.tier_zh),v.tier,v.rarity,v.effect,...(v.acquisition_modes||[]),
   ...(v.event_sources||[]).flatMap(s=>[s.name,...s.steps]),...(v.relic_sources||[]).map(s=>s.name),
   ...(r.details.owner||[]),...(r.details.pinyin||[])];
  if(g)labels.push(g.name+'套装',g.name_en,...g.bonuses.map(b=>b.pieces+'件 '+b.effect));
  return {...r,name,picked,rarity:t==='relic'?v.rarity:r.rarity,variantText:labels.map(fold).join(' ')}
 }))
}
const libraryPools=new Map(Object.keys(libraryGroups).map(t=>[t,libraryRecords(t)]));
function isDirectory(v){return !v.category&&!v.word}
// The directory links use the same route as a hand-picked filter.
const directoryItems=[
 ['relic','件','source',['星辰篇','忘却篇'],['relic:relic-0220']],
 ['posse','个','group',['普通钥令','原初记忆'],['posse:posse-0009']],
 ['covenant','套','stat',['暴击率','界域精通'],['covenant:covenant-0005']],
 ['orison','种','tier',['普通','高级'],['orison:orison-0006']],
 ['enemy','种','grade',['主宰','眷族'],['enemy:300c-4e30-7a70-4e4b-606f-300d']],
 ['mode','种','play',['探索与挑战','玩家对战'],['relic:relic-0289']],
 ['glossary','条','topic',['战斗词条','卡牌机制'],['relic:relic-0064']],
 ['all','项','sort',['name','rarity'],['seal']]
];
const bookTypes=directoryItems.map(([type])=>type).filter(type=>type!=='all');
const bookEntries=records.filter(r=>bookTypes.includes(r.type));
const allBooks=category=>!category||category==='all';
function libraryDirectory(){
 const items=directoryItems.map(([type,unit,key,links,art])=>{
  const pool=type==='all'?bookEntries:libraryPools.get(type),count=new Set(pool.map(r=>r.id)).size;
  const amount=`${count} ${unit}`+(pool.length>count?`<span> · ${pool.length} 个版本</span>`:'');
  const images=art.map(id=>{
   const r=lookup(id),pic=id==='seal'?'assets/seal.svg':r?.details.card_image||r?.image?.path;
   return pic?`<img alt="" ${imageAttrs(pic)}>`:icon(type,60)
  }).join('');
  const shortcut=s=>({name:'按名称',rarity:'按稀有度'})[s]||s;
  const fast=links.map(s=>`<a href="#${type}?${key}=${encodeURIComponent(s)}" aria-label="${types[type]} · ${esc(shortcut(s))}">${esc(shortcut(s))}</a>`).join('');
  return `<div class="directory-item dir-${type}">
   <a data-filter="category" data-val="${type}" href="#${type}" class="directory-entry">
    <span class="directory-art" aria-hidden="true">${images}</span>
    <h2>${types[type]}${icon('right',15)}</h2><span class="directory-total">${amount}</span>
   </a><div class="directory-shortcuts">${fast}</div>
  </div>`
 });
 return `<nav class="directory" aria-label="资料分类">${items.join('')}</nav>`
}
function matchParts(spec,parts,skip=''){
 return Object.entries(parts).every(([key,values])=>key===skip||!asList(values).length||asList(values).some(value=>asList(spec[key]).includes(value)))
}
function selectedVersion(r,values={}){
 return r.picked?(matchParts(r.picked,values)?r.picked:null):versions.get(r.id).find(row=>matchParts(row,values))
}
// Match text and all facets on the same variant before counting and paging by record ID.
function groupVersionResults(rows,needle){
 const results=[],seen=new Map();
 for(const row of rows){
  if(!row.picked){results.push(row);continue}
  let entry=seen.get(row.id);
  if(!entry){
   entry={...row,matchedVariants:[]};
   seen.set(row.id,entry);results.push(entry)
  }else if(needle&&fold(row.name)===needle&&fold(entry.name)!==needle){
   Object.assign(entry,row)
  }
  entry.matchedVariants.push(row.picked.variant)
 }
 return results
}
// The default representative follows chapter order, then set order, with the base form first.
function relicPosition(r){
 const v=r.picked.variant;
 const group=v.set_id&&r.details.sets.find(g=>g.id===v.set_id);
 const chapter=libraryGroups.relic[0][2].indexOf(v.category_zh);
 if(group)return group.sort_order*100+group.member_ids.indexOf(r.id)*2+Number(!!v.upgraded_from);
 const i=typeOrder.indexOf(v.group_zh);
 return chapter*10000+(i<0?99:i)*100
}
libraryPools.get('relic').sort((a,b)=>relicPosition(a)-relicPosition(b));
const librarySearchRows=bookTypes.flatMap(k=>libraryPools.get(k));
const libraryScopes=new Map([...libraryPools].map(([k,rows])=>[k,rows.map(r=>r.picked||versions.get(r.id)[0])]));
function libraryChoices(rows,key,order){
 const values=[...new Set(rows.flatMap(r=>asList(r[key])))];
 const rank=s=>order?.includes(s)?order.indexOf(s):Infinity;
 return values.sort((a,b)=>rank(a)-rank(b)||(key==='owner'?a.localeCompare(b,'zh-CN'):0))
}
function pageLayout(v){
 return v.category==='relic'?v.relicLayout||prefs.read('view-relic','tiles'):v.layout
}
function libraryOrders(v){
 const orders=[['default','默认'],['name','名称']];
 if(allBooks(v.category)||v.category==='relic')orders.push(['rarity','稀有度']);
 if(v.category==='pvp_kit')orders.push(['hp','生命值']);
 if(v.category==='pvp_wheel')orders.push(['cost','算力']);
 return orders
}
function libraryAddress(v){
 const qs=new URLSearchParams();
 for(const [key]of libraryFields(v.category))for(const value of asList(v.parts[key]))qs.append(key,value);
 if(v.word)qs.set('q',v.word);
 if(v.order!=='default')qs.set('sort',v.order);
 if(v.page>1)qs.set('page',v.page);
 return '#'+(v.category==='pvp_kit'?'pvp':v.category||'book')+(qs.size?'?'+qs.toString():'')
}
function readLibraryAddress(t,query){
 const group=archiveOf(t),prev=browses[group];
 const v={...initial(group),category:t==='book'?'':t};
 const qs=new URLSearchParams(query);
 const rows=libraryScopes.get(v.category)||[];
 v.word=qs.get('q')||'';
 const order=qs.get('sort');
 if(libraryOrders(v).some(([k])=>k===order))v.order=order;
 v.page=Math.max(1,parseInt(qs.get('page'),10)||1);
 for(const [key]of libraryFields(v.category)){
  const values=new Set(libraryChoices(rows,key));
  const chosen=[...new Set(qs.getAll(key))].filter(s=>values.has(s));
  if(chosen.length)v.parts[key]=exclusiveField(v.category,key)?chosen.slice(0,1):chosen
 }
 if(compactLibrary.matches&&qs.size)v.panel='closed';
 if(location.hash===libraryAddress(prev)){
  v.panel=prev.panel;v.folded=prev.folded;v.ownersOpen=prev.ownersOpen
 }
 browses[group]=v
}
function entryIndex(r){
 const i=focusVariant?listing.findIndex(it=>it.id===r.id&&it.picked?.variant.id===focusVariant):-1;
 return i<0?listing.findIndex(it=>it.id===r.id):i
}
function librarySourceButton(v,key,value,n,primary){
 const curr=asList(v.parts[key]);
 const selected=value?curr.includes(value):!curr.length;
 const label=key==='cost'&&value&&primary?value+' 费':libLabel(key,value)||(primary?'全部':'不限');
 const owner=key==='owner'&&actorsByName.get(value);
 const art=owner?`<img loading="lazy" alt="" ${imageAttrs(owner.details.portrait)}>`:key==='origin'&&value&&realms[value]?sigil(value):key==='position'&&value?duelRoleIcon(value):'';
 const color=key==='tier'&&value?`<i class="quality-mark" data-tone="${esc(value)}"></i>`:'';
 return `<button type="button" data-part="${key}" data-val="${esc(value)}" aria-pressed="${selected}" title="${esc(label)} · ${n} ${v.category==='relic'?'件':'项'}" ${n||selected?'':'disabled'}>${art}${color}${esc(label)}${primary?`<small>${n}</small>`:''}</button>`
}
function libraryBar(v){
 const fields=libraryFields(v.category),pool=libraryScopes.get(v.category)||[];
 if(!fields.length)return '';
 const relic=v.category==='relic',source=asList(v.parts.source)[0];
 const scoped=source?pool.filter(row=>row.source===source):pool;
 const lines=[];
 for(const [k,title,order] of fields){
  const primary=lines.length===0;
  const all=k==='source'?pool:scoped;
  const exclusive=exclusiveField(v.category,k);
  const available=exclusive?pool:all.filter(row=>matchParts(row,v.parts,k));
  const values=libraryChoices(all,k,order);
  if(!values.length||!primary&&values.length===1&&!v.parts[k]&&(k==='quality'||all.every(row=>asList(row[k]).length)))continue;
  const counts=new Map(),total=new Set();
  for(const row of available){
   const id=row.recordId||row;
   total.add(id);
   for(const s of asList(row[k])){
    if(!counts.has(s))counts.set(s,new Set());
    counts.get(s).add(id)
   }
  }
  const selected=asList(v.parts[k]);
  const restrict=k==='owner'&&values.length>12;
  const choices=restrict?values.filter(s=>counts.has(s)||selected.includes(s)):values;
  if(restrict&&!choices.length)continue;
  const limit=compactLibrary.matches?8:12;
  const short=restrict&&!v.ownersOpen&&choices.length>limit;
  const list=short?choices.filter((s,i)=>i<limit||selected.includes(s)):choices;
  const visible=short?`展开 ${choices.length} 人`:'收起';
  const more=restrict&&choices.length>limit?`<button data-action="more-owners" class="owner-more" aria-expanded="${!short}">${visible}${icon(short?'down':'up',13)}</button>`:'';
  const clear=librarySourceButton(v,k,'',total.size,primary);
  const content=list.map(s=>librarySourceButton(v,k,s,counts.get(s)?.size||0,primary)).join('');
  const hint=exclusive||title.length>2?'':'<small>多选</small>';
  lines.push({k,title,length:selected.length,html:`<div id="lib-${k}" class="lib-line ${primary?'library-primary':''}" role="group" aria-label="${title}${exclusive?'':'，可多选'}">
   <span class="lib-name">${title}${hint}</span><div class="lib-picks">${clear}${content}${more}</div></div>`})
 }
 const first=lines.shift();
 if(!first)return '';
 const current=v.panel==='closed'?null:lines.find(row=>row.k===v.panel)||lines.find(row=>row.length)||(shortLibrary.matches||isDuel(v.category)&&compactLibrary.matches?null:lines[0]);
 const tabs=lines.length>1?`<div class="lib-panels" role="group" aria-label="筛选项目">${lines.map(row=>`<button data-panel="${row.k}" aria-controls="lib-${row.k}" aria-expanded="${current===row}" aria-pressed="${current===row}">${row.title}${row.length?`<b>${row.length}</b>`:current===row?'<small>多选</small>':''}</button>`).join('')}</div>`:'';
 const details=lines.map(line=>line.html.replace('class="lib-line','class="lib-line '+(line===current?'visible-panel':''))).join('');
 const setNames=asList(v.parts.group);
 const set=relic&&setNames.length===1&&(!source||source==='星辰篇')&&relicSets.find(g=>g.name===setNames[0]&&
  (source||!scoped.some(row=>row.group===g.name&&!row.variant.set_id)));
 const summary=set?`<div class="set-panel set-selected">${setSummary(set)}</div>`:'';
 const close=icon('clear',12);
 const active=fields.flatMap(([k,label])=>asList(v.parts[k]).map(s=>
  `<button data-remove-part="${k}" data-val="${esc(s)}" aria-label="移除${label}${esc(libLabel(k,s))}">${esc(libLabel(k,s))}${close}</button>`)).join('');
 const reset=active?`<div class="lib-chosen"><span class="lib-name">已选</span>${active}<button class="quiet" data-action="reset-parts">${icon('reset',14)}清空筛选</button></div>`:'';
 return `<section class="library-bar${v.folded?' folded':''}" aria-label="${types[v.category]}筛选">
  <div class="lib-controls" id="lib-controls" ${v.folded?'hidden':''}>${first.html}${tabs}${details}</div>
  ${reset}${summary}</section>`
}
function libraryTools(v,total,pages){
 const layout=pageLayout(v),relic=v.category==='relic';
 const modes=[...(relic?[['tiles','图标','mosaic']]:[]),['grid','卡片','grid'],['list','列表','list']];
 const sort=libraryOrders(v).map(([key,name])=>`<button data-sort="${key}" aria-pressed="${v.order===key}">${name}${key==='hp'?' ↓':key==='cost'?' ↑':''}</button>`).join('');
 const views=modes.map(([key,name,ico])=>`<button data-layout="${key}" aria-label="${name}视图" title="${name}视图" aria-pressed="${layout===key}">${icon(ico,17)}<span>${name}</span></button>`).join('');
 const sets=relic?`<button class="sets-btn" data-action="show-sets" aria-haspopup="dialog">${icon('relic',16)}套装一览</button>`:'';
 const toggle=libraryFields(v.category).length?`<button class="filter-btn" data-action="toggle-filter" aria-controls="lib-controls" aria-expanded="${!v.folded}">${icon('filter',15)}<span>${v.folded?'筛选':'收起筛选'}</span>${icon(v.folded?'down':'up',13)}</button>`:'';
 const pager=pages>1?`<div class="lib-mini-pager">${pageButton(v.page-1,pages,'上一页','left')}<span>${v.page} / ${pages}</span>${pageButton(v.page+1,pages,'下一页','right')}</div>`:'';
 return `<div class="lib-stat">${allBooks(v.category)?'<span>全部资料</span>':''}<strong>${total}</strong> ${archiveUnit(v.category)}</div>${toggle}${sets}
  <div class="lib-sort" role="group" aria-label="排序">${icon('sort',16)}${sort}</div>
  <div class="lib-views" role="group" aria-label="视图">${views}</div>${pager}`
}
function pageButton(i,pages,title='',ico='',current=0){
 return `<button data-lib-page="${i}" ${i<1||i>pages?'disabled':''} ${i===current?'aria-current="page"':''} aria-label="${title||'第 '+i+' 页'}">${ico?icon(ico,16):i}</button>`
}
function libraryPager(current,pages){
 if(pages<=1)return '';
 const buttons=[];
 for(let i=1;i<=pages;i++){
  if(i===1||i===pages||Math.abs(current-i)<=1)buttons.push(pageButton(i,pages,'','',current));
  else if((i===2&&current>3)||(i===pages-1&&current<pages-2))buttons.push('<span>…</span>')
 }
 return `<nav class="lib-pager" aria-label="资料分页">${pageButton(current-1,pages,'上一页','left')}${buttons.join('')}${pageButton(current+1,pages,'下一页','right')}</nav>`
}
function updatePinnedTools(){
 const bar=$('#book-tools'),btn=bar&&$('.filter-btn span',bar);
 if(!btn)return;
 const pinned=$('#filters').getBoundingClientRect().bottom<=1;
 bar.classList.toggle('pinned',pinned);
 const title=pinned||browses[screen].folded?'筛选':compactLibrary.matches?'收起':'收起筛选';
 if(title!==btn.textContent)btn.textContent=title
}
function libraryResults(v){
 if(!v.category&&isDirectory(v)!==!!$('.directory'))renderFilters();
 if(isDirectory(v)){
  for(const selector of ['#book-tools','#results','#more'])$(selector).replaceChildren();
  $('#clear').hidden=true;$('.search-box kbd').hidden=false;
  if(location.hash!=='#book'){history.replaceState(null,'','#book');routeKey=location.hash}
  return
 }
 const pages=Math.ceil(listing.length/libraryPageSize),mode=pageLayout(v);
 v.page=Math.min(Math.max(1,v.page||1),pages||1);
 const start=(v.page-1)*libraryPageSize,shown=listing.slice(start,start+libraryPageSize);
 const suggestion=!shown.length&&v.word&&allBooks(v.category)?duelSuggestion(v.word):'';
 const body=shown.length?`<div class="results ${mode} book">${shown.map(r=>libraryRow(r)).join('')}</div>`:
  `<div class="empty">${icon('search',34)}<h2>没有找到匹配的资料</h2>${suggestion}${v.word?btn('clear','清空搜索','clear'):''}${Object.keys(v.parts).length?btn('reset-parts','清空筛选','reset'):''}</div>`;
 $('#book-tools').innerHTML=libraryTools(v,listing.length,pages);
 $('#results').innerHTML=body;
 $('#more').innerHTML=libraryPager(v.page,pages);
 updatePinnedTools();
 $('#clear').hidden=!v.word;$('.search-box kbd').hidden=!!v.word;
 const target=libraryAddress(v);
 if(isDuel(v.category))updateDuelCounts(v);
 if(target!==location.hash){history.replaceState(null,'',target);routeKey=location.hash}
}
function libraryClick(el,v){
 if(el.matches('a'))return true;
 const d=el.dataset,a=d.action;
 if(a==='show-sets'){showRelicSets();return true}
 const part=d.part||d.removePart;
 const early=el.closest('#filters');
 const focusKey=['part','filter','panel','sort','layout','action','libPage','removePart'].find(k=>k in d);
 const scrolled=$('#filters').getBoundingClientRect().bottom<=1;
 let top=false,showFilters=false;
 if(d.filter==='category'){
  if(d.val===v.category)return true;
  v.category=d.val;v.parts={};v.order='default';v.folded=false;v.panel='';v.ownersOpen=false
 }else if(d.selectSet){
  closePopup();v.parts={source:['星辰篇'],group:[d.selectSet]};v.folded=false;v.panel='group';$('#search').value=v.word='';showFilters=true
 }else if(part){
  const key=part,list=asList(v.parts[key]),value=d.val;
  const add=value&&!list.includes(value);
  if(exclusiveField(v.category,key)){
   const old=v.parts;
   v.parts=add?{[key]:[value]}:{};
   for(const [field] of libraryFields(v.category)){
    if(field===key||!old[field])continue;
    const keep=old[field].filter(option=>libraryScopes.get(v.category).some(row=>matchParts(row,{...v.parts,[field]:[option]})));
    if(keep.length)v.parts[field]=keep
   }
   v.panel=add&&['星辰篇','忘却篇'].includes(value)?'group':''
   v.ownersOpen=false
  }else{
   const next=!value?[]:add?[...list,value]:list.filter(x=>x!==value);
   if(next.length)v.parts[key]=next;else delete v.parts[key];
   if(key!=='owner')v.ownersOpen=false
  }
 }else if(a==='reset-parts'){
  v.parts={};v.ownersOpen=false;v.folded=false
 }else if(a==='toggle-filter'){
  v.folded=scrolled?false:!v.folded;showFilters=!v.folded
 }else if(a==='more-owners')v.ownersOpen=!v.ownersOpen;
 else if(d.panel)v.panel=el.getAttribute('aria-pressed')==='true'?'closed':d.panel;
 else if(d.sort)v.order=d.sort;
 else if(d.layout){
  const relic=v.category==='relic';
  if(relic)v.relicLayout=d.layout;else v.layout=d.layout;
  prefs.write(relic?'view-relic':'view-'+screen,d.layout)
 }else if(d.libPage){
  v.page=+d.libPage;top=true
 }else return false;
 if(!d.libPage&&!d.layout&&!d.panel&&a!=='toggle-filter'&&a!=='more-owners')v.page=1;
 if(!d.libPage&&!d.layout&&!d.sort)renderFilters();
 renderResults();
 const focus=focusKey&&$$(early?'#filters button':'#book-tools button').find(b=>b.dataset[focusKey]===d[focusKey]&&b.dataset.val===d.val&&!b.disabled);
 if(focus)focus.focus({preventScroll:true});
 if(d.selectSet)$('[data-part=group][aria-pressed=true]')?.focus({preventScroll:true});
 if(showFilters&&d.selectSet)($('.set-selected')||$('#book-tools')).scrollIntoView({block:'start'});
 else if(showFilters)$('#filters').scrollIntoView({block:'start'});
 else if(top||scrolled&&(d.sort||d.layout))window.scrollBy(0,$('#filters').getBoundingClientRect().bottom);
 else if(compactLibrary.matches&&part&&d.val){
  // Reveal the first item without pushing the controls being used off screen.
  const bottom=$('#results').getBoundingClientRect().top+100-innerHeight;
  const row=focus?.closest('.lib-line')||$('.lib-panels');
  const room=(row?.getBoundingClientRect().top||0)-55;
  if(bottom>0&&room>0)window.scrollBy(0,Math.min(room,bottom))
 }
 return true
}
function matchedUpgrade(r,v){
 if(v.upgrade_to)return r.matchedVariants?.find(item=>item.id===v.upgrade_to);
 if(v.tier==='Base')return r.matchedVariants?.find(item=>item.category_zh===v.category_zh&&item.tier==='Upgraded');
 if(v.tier_zh==='银'&&v.name_zh)return r.matchedVariants?.find(item=>
  item.category_zh===v.category_zh&&item.tier_zh==='金'&&item.name_zh===v.name_zh+'+')
}
function tierWord(tier){
 return ({银:'<i>白</i>银',金:'<i>黄</i>金',初始:'初<i>始</i>',强化:'强<i>化</i>'})[tier]||esc(tier)
}
function relicEffects(base,upgrade){
 // Highlight a change only when both descriptions use the same wording.
 const items=[base,upgrade],parts=items.map(v=>gearText(v).split(/(\d+(?:\.\d+)?%?)/));
 const same=parts[0].length===parts[1].length&&parts[0].every((s,i)=>i%2||s===parts[1][i]);
 const effects=items.map((v,n)=>{
  const text=parts[n].map((s,i)=>same&&i%2&&s!==parts[1-n][i]?`<em>${esc(s)}</em>`:esc(s)).join('');
  return `<span class="tier-effect" data-tone="${esc(v.tier_zh)}"><b>${esc(libLabel('tier',v.tier_zh))}</b><span>${text}</span></span>`
 });
 return `<p class="tier-comparison">${effects.join('')}</p>`
}
function relicTile(r,v){
 const caption=r.name.replace(/^维度影像[·・]/,''),group=relicGroupName(v);
 const pair=matchedUpgrade(r,v);
 const tag=pair?`<span class="tier-chain"><span>${tierWord(v.tier_zh)}</span>${icon('right',12)}<span>${tierWord(pair.tier_zh)}</span></span>`:esc(libLabel('tier',v.tier_zh));
 const label=pair?variantLabel(v)+' → '+libLabel('tier',pair.tier_zh)+(group?' · '+group:''):relicLabel(v);
 const count=r.matchedVariants?.filter(item=>item.category_zh===v.category_zh).length;
 const small=v.category_zh==='维度影像'?r.details.realm_label:v.set_id?group:pair?v.label.split(' · ')[0]:count>1?count+' 个版本':
  v.category_zh==='时灵摆'||v.label.split(' · ').length>2?v.label:[v.category_zh,group].filter(Boolean).join(' · ');
 const tone=esc(v.tier_zh);
 return `<article class="library-card relic relic-tile" data-tone="${tone}">
  <a href="${route(r)}/${v.id}" data-preview="${v.id}" aria-label="查看${esc(caption)}，${esc(label)}">
   <span class="tile-tag">${tag}</span>
   <div class="tile-picture">${r.image?.path?`<img loading="lazy" alt="" ${imageAttrs(r.image.path)}>`:icon('relic',34)}</div>
   <h3>${esc(caption)}</h3><small>${esc(small)}</small>
  </a>${starBtn(r)}</article>`
}
function libraryRow(r){
 if(isDuel(r.type))return duelRow(r);
 const d=r.details,v=browses[screen];
 const chosen=screen==='book'&&(r.picked||Object.keys(v.parts).length);
 const spec=selectedVersion(r,chosen?v.parts:{}),version=spec?.variant;
 if(screen==='book'&&r.type==='relic'&&pageLayout(v)==='tiles'&&version)return relicTile(r,version);
 const pair=chosen&&r.type==='relic'&&matchedUpgrade(r,version);
 const art=(r.type==='orison'&&chosen&&version?.image)||d.portrait||r.image?.path||d.card_image;
 let label=r.role||types[r.type],text=r.summary||d.description_en||'';
 if(r.type==='posse')label=[d.classification_zh,d.realm_label,...d.owner||[]].filter(Boolean).join(' · ');
 if(r.type==='relic'){
  const labels=pair?[version.label.split(' · ')[0],relicGroupName(version)]:chosen?[relicLabel(version),version.rarity]:[...d.categories_zh,...(d.sets||[]).map(s=>s.name+'套装')];
  label=labels.filter(Boolean).join(' · ')
 }
 if(r.type==='orison')label=chosen?version.tier:d.variants.map(t=>t.tier).join(' · ');
 if(r.type==='enemy'){
  label=[...d.battle_types,d['阶层'],d['怪物类型']].filter(Boolean).join(' · ');
  const match=fieldMatch(r,fold(v.word));
  const hit=d.enemy_skills.find(q=>match.endsWith('/skill-'+q.skill_id));
  if(hit)text=hit.name+' · '+hit.effect
 }
 if(r.type==='mode')label=spec.play;
 if(d.realm_rules)label=d.advanced?'进阶界域':'基础界域';
 if(chosen&&version&&!pair)text=r.type==='relic'?gearText(version):version.effect;
 const body=pair?relicEffects(version,pair):`<p>${esc(text)}</p>`;
 const prefix=screen==='book'&&allBooks(v.category)&&label!==types[r.type]?types[r.type]+' · ':'';
 const name=r.name,meta=esc(prefix+label);
 return `<article class="row-card library-card ${r.type}"><a href="${d.combat_forms||d.pieces?resultRoute(r):route(r)+(chosen&&version?'/'+version.id:'')}" aria-label="查看${esc(name)}"><div class="row-art">${d.realm_rules?sigil(d.base_realm):art?`<img loading="lazy" alt="" ${imageAttrs(art)}>`:icon(subjectIcon(r),30)}</div>
 <div class="row-title"><h3>${esc(name)}</h3><small>${meta}</small></div><div class="row-label">${r.type==='enemy'?(d.enemy_skills.length?d.enemy_skills.length+' 种招式 · ':'')+num(d.map_encounters.stage_count)+' 关':esc(version?.name_en||d.name_en||types[r.type])}</div>
 ${body}${icon('right',18)}</a>${starBtn(r)}</article>`
}
function closePeek(){
 const popup=$('#relic-peek');
 if(!popup)return;
 $('[aria-describedby="relic-peek"]')?.removeAttribute('aria-describedby');
 popup.remove()
}
function previewRelic(el){
 const r=listing.find(row=>row.picked?.variant.id===el.dataset.preview);
 if(!r||modal.open||innerWidth<=700)return;
 closePeek();
 const v=r.picked.variant,group=v.set_id&&r.details.sets.find(g=>g.id===v.set_id),pair=matchedUpgrade(r,v);
 const box=document.createElement('aside');
 box.id='relic-peek';box.setAttribute('role','tooltip');
 const effect=pair?relicEffects(v,pair):`<p>${esc(gearText(v))}</p>`;
 const label=pair?[v.label.split(' · ')[0],relicGroupName(v)].filter(Boolean).join(' · '):relicLabel(v);
 box.innerHTML=`<small>${esc(label)}</small><h3>${esc(r.name)}</h3>${effect}${group?setBonusRows(group):''}`;
 main.append(box);el.setAttribute('aria-describedby',box.id);
 const b=el.getBoundingClientRect(),w=box.offsetWidth,h=box.offsetHeight;
 box.style.left=Math.max(8,b.right+15+w<document.documentElement.clientWidth?b.right+10:b.left-w-10)+'px';
 box.style.top=Math.max(10,Math.min(innerHeight-h-10,b.top+(b.height-h)/2))+'px'
}
main.addEventListener('pointerover',e=>{
 const el=e.target.closest('a[data-preview]');
 if(el&&e.pointerType==='mouse'&&!el.contains(e.relatedTarget))previewRelic(el)
});
main.addEventListener('pointerout',e=>{
 const el=e.target.closest('a[data-preview]');
 if(el&&!el.contains(e.relatedTarget))closePeek()
});
main.addEventListener('focusin',e=>{if(e.target.matches('a[data-preview]:focus-visible'))previewRelic(e.target)});
main.addEventListener('focusout',closePeek);
window.addEventListener('scroll',closePeek,{passive:true});
window.addEventListener('resize',closePeek,{passive:true});
for(const query of [compactLibrary,shortLibrary])query.addEventListener('change',()=>{
 if(isArchive(screen)){renderFilters();updatePinnedTools()}
});
