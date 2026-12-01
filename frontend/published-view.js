// This projection is shared by the public service and the CMS preview. Editing
// and backups continue to use the complete source document.
import {WORKSTATION_PAGES} from './workstation-pages.js';
import {JOURNEY_TOPICS} from './engineering-content.js';
import {COPY_DEFAULTS} from './copy.js';
import {organizeSite} from './page-structure.js';

const catalogue=new Map(WORKSTATION_PAGES.map(p=>[p.id,p]));
const fields=(source,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(source||{},k)).map(k=>[k,source[k]]));
const pair=value=>fields(value,['zh','en']);
const toolId=id=>id.startsWith('ws-tools-');
const retired=/^(?:admin|debug|test[-_]typewriter|1panel|hermes|honors(?:-index)?|timeline|achievements|ws-honors-index|workstation)$/i;
const retiredBlock=/^(?:section-)?(?:timeline|achievements|honors|progress)$/i;
const privateLabel=/1panel|hermes|管理后台|控制中心|配置与服务|人生履历|个人履历|成长时间线|荣誉展示/i;
const pageFields=['id','name','parent','hidden'];
const blockFields=['id','label','title','text','image','fit','businessImage','autoplay','slideSeconds','hidden','href','buttonLabel','buttonHidden'];

function pageAllowed(page,projects) {
  if (retired.test(page.id)) return false;
  if (page.id.startsWith('ws-') || page.legacy) return catalogue.has(page.id);
  if (page.id.startsWith('project-')) return projects.has(page.id.slice(8));
  return !privateLabel.test(page.name||'');
}

function navigable(href,pages,context='home') {
  if (!href || !/^(?:#|\/(?!\/))/.test(href)) return false;
  let url;
  try {url=new URL(href,'https://portfolio.invalid/');} catch {return false;}
  if(url.origin!=='https://portfolio.invalid')return false;
  const pathname=url.pathname.replace(/^\/kuzpscv(?=\/|$)/,'')||'/';
  const target=href.startsWith('#')?pages.get(context):['/','/index.html'].includes(pathname)
    ?pages.get(url.searchParams.get('page')||'home')
    :[...pages.values()].find(p=>p.legacy===pathname);
  if(!target)return false;
  if(!url.hash)return true;
  let anchor;
  try {anchor=decodeURIComponent(url.hash.slice(1));} catch {return false;}
  return anchor==='main'||target.blocks.some(b=>b.id===anchor || b.id==='section-'+anchor) ||
    (target.id.startsWith('project-')&&['case-evidence','case-media'].includes(anchor));
}

function legacyIntroduction(text){
  return /个人工作站|工作空间|成长与探索|人生履历|成长[时時][间間][轴線线]|荣誉展示|personal workstation|my workspace|my journey/i.test(text||'');
}

export const defaultToolLinks=[
  {label:'工具目录',href:'/workstation/studio.html'}, {label:'工程作品',href:'/?page=projects'},
  {label:'AIGC 工程',href:'/?page=aigc'}, {label:'联系',href:'/#contact'}
];
export function normalizedDestination(href) {
  if(typeof href!=='string'||!href.startsWith('/')&&!href.startsWith('#'))return '';
  try {
    const url=new URL(href,'https://portfolio.invalid/');
    const path=url.pathname.replace(/^\/kuzpscv(?=\/|$)/,'')||'/';
    if(path!=='/'&&path!=='/index.html')return path+url.search+url.hash;
    const id=url.searchParams.get('page');
    return '/'+(id&&id!=='home'?'?page='+encodeURIComponent(id):'')+url.hash;
  }catch{return '';}
}
function header(source,pages,independent=false) {
  if(source?.visible===false)return {visible:false,links:[],workstationLinks:[],hiddenDestinations:[]};
  const h=fields(source,['visible','autoHide','brand','logo','home']);
  h.settings=false;
  h.links=(source?.links||[]).filter(l=>!l.hidden&&!privateLabel.test(l.label)&&navigable(l.href,pages)).map(l=>fields(l,['label','href']));
  for(const l of h.links)if(l.href==='/workstation/index.html'&&/^(个人工作站|工作站|个人介绍)$/.test(l.label))l.label='工具工作站';
  const hidden=new Set((source?.links||[]).filter(l=>l.hidden).map(l=>normalizedDestination(l.href)));
  h.hiddenDestinations=defaultToolLinks.filter(l=>hidden.has(l.href)).map(l=>l.href);
  const visible=h.links.filter(l=>!h.hiddenDestinations.includes(normalizedDestination(l.href)));
  if(independent)h.workstationLinks=visible;
  else {
    const defaults=new Set(defaultToolLinks.map(l=>l.href));
    h.workstationLinks=defaultToolLinks.filter(l=>!hidden.has(l.href)&&navigable(l.href,pages)).map(l=>
      visible.find(link=>normalizedDestination(link.href)===l.href)||l);
    for(const link of visible){
      const to=normalizedDestination(link.href);
      if(defaults.has(to)||to==='/workstation/index.html'||to==='/#about'&&link.label==='关于')continue;
      h.workstationLinks.push(link);
    }
  }
  return h;
}

export function publishedSite(site,projects=[],{includeHidden=false}={}) {
  const normalized=organizeSite(site,projects);
  const projectIds=new Set(projects.filter(p=>includeHidden||p.visible!==false).map(p=>p.id));
  const allowed=new Map(normalized.pages.filter(p=>
    pageAllowed(p,projectIds)&&(includeHidden||!p.hidden)&&
    (includeHidden||!p.id.startsWith('project-')||p.blocks.some(b=>b.id==='project-detail'&&!b.hidden))
  ).map(p=>[p.id,p]));
  const reachable=new Map();
  function canPublish(id,ancestors=new Set()){
    if(reachable.has(id))return reachable.get(id);
    const page=allowed.get(id);
    if(!page||ancestors.has(id))return false;
    const canonical=catalogue.get(id);
    const parents=new Set([page.parent,canonical?.parent].filter(Boolean));
    const next=new Set(ancestors).add(id);
    const valid=[...parents].every(parent=>(canonical||!catalogue.has(parent))&&canPublish(parent,next));
    reachable.set(id,valid);return valid;
  }
  const pages=new Map();
  for(const page of allowed.values()) {
    if(!canPublish(page.id))continue;
    const canonical=catalogue.get(page.id);
    const validBlocks=canonical&&new Set(canonical.blocks.map(b=>b.id));
    const p=fields(page,pageFields);
    if(canonical)p.legacy=canonical.legacy;
    p.blocks=page.blocks.filter(b=>(includeHidden||!b.hidden)&&(!validBlocks||validBlocks.has(b.id))&&!retiredBlock.test(b.id)).map(b=>fields(b,blockFields));
    if(page.hiddenTools)p.hiddenTools=page.hiddenTools.filter(id=>canPublish(id)&&toolId(id));
    pages.set(p.id,p);
  }
  if(!includeHidden) {
    const studio=pages.get('ws-studio'),home=pages.get('ws-index');
    const hiddenTools=new Set(studio?.hiddenTools||[]);
    const hideBlocks=new Set();
    for(const action of catalogue.get('ws-studio').blocks.filter(b=>b.id.startsWith('button-'))) {
      const target=[...catalogue.values()].find(p=>p.legacy===action.href);
      const button=studio?.blocks.find(b=>b.id===action.id);
      if(!target||pages.has(target.id)&&!hiddenTools.has(target.id)&&button&&!button.buttonHidden)continue;
      hiddenTools.add(target.id);
      hideBlocks.add(action.id);
      if(action.id.startsWith('button-lab-')){
        const prefix=action.id.slice(7);
        hideBlocks.add(prefix+'-name');hideBlocks.add(prefix+'-intro');
      }else {
        const offset=3+Number(action.id.slice('button-launch-'.length))*2;
        hideBlocks.add('text-'+offset);hideBlocks.add('text-'+(offset+1));
      }
    }
    if(studio)studio.blocks=studio.blocks.filter(b=>!hideBlocks.has(b.id));
    if(home)home.blocks=home.blocks.filter(b=>{
      if(b.id.startsWith('button-quick-'))return !hiddenTools.has('ws-tools-'+b.id.slice('button-quick-'.length));
      if(['section-product-demo','product-demo-title'].includes(b.id))return !hiddenTools.has('ws-tools-records');
      return true;
    });
  }
  for(const p of pages.values()) {
    const source=allowed.get(p.id);
    if(source.header)p.header=header(source.header,pages,true);
    if(p.id==='home'){
      const gateway=p.blocks.find(b=>b.id==='workstation-guide');
      if(gateway)for(const field of ['title','text','buttonLabel'])if(legacyIntroduction(gateway[field]))delete gateway[field];
    }
    for(const b of p.blocks)if(b.buttonHidden||b.href&&(privateLabel.test(b.buttonLabel||'')||!navigable(b.href,pages,p.id))){
      delete b.href;delete b.buttonLabel;b.buttonHidden=true;
    }
  }
  const result={layoutVersion:normalized.layoutVersion,publicView:true,pages:[...pages.values()],header:header(normalized.header,pages)};
  if(result.pages.some(p=>p.blocks.some(b=>b.id==='contact')))result.contact=fields(normalized.contact,['email','wechat','qr']);
  result.caseLinks=Object.fromEntries(Object.entries(normalized.caseLinks||{}).filter(([k])=>JOURNEY_TOPICS.includes(k)).map(([k,ids])=>[k,ids.filter(id=>pages.has('project-'+id))]));
  return result;
}

function sourceUrls(inventory) {
  const urls=new Map();
  for(const repo of inventory?.repositories||[]) {
    if(typeof repo.url!=='string'||!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i.test(repo.url))continue;
    const repoKey=repo.url.replace(/\/$/,'').toLowerCase();
    if(String(repo.visibility).toLowerCase()==='public')urls.set(repoKey,repo.url);
  }
  return urls;
}

function publishedProject(project,urls) {
  const p=fields(project,['id','categories','tech','featured','visible','delivered']);
  for(const k of ['name','tagline','summary','role','problem','solution','outcome','status','evidence'])p[k]=pair(project[k]);
  const source=urls.get(String(project.github||'').replace(/\/$/,'').toLowerCase());
  if(source)p.github=source;
  p.media=(project.media||[]).map(m=>({...fields(m,['id','type','url']),title:pair(m.title),chapters:(m.chapters||[]).map(c=>({time:c.time,title:pair(c.title)}))}));
  return p;
}

const homeCopy=[
  [/^(hero|field|orbit|homeContents)/,'home'],[/^manifest/,'manifest'],[/^stats/,'numbers'],
  [/^(expertise|skill)/,'expertise'],[/^(cap|work|visual)/,'work'],[/^gatewayAigc/,'aigc-guide'],
  [/^gatewayProjects/,'projects-guide'],[/^gatewayWorkstation/,'workstation-guide'],[/^about/,'about']
];
export function publishedPortfolio(data,inventory) {
  const site=publishedSite(data.site,data.projects);
  const byId=new Map(site.pages.map(p=>[p.id,p]));
  const visible=(page,block)=>byId.get(page)?.blocks.some(b=>b.id===block);
  const urls=sourceUrls(inventory);
  const projects=data.projects.filter(p=>byId.has('project-'+p.id)).map(p=>publishedProject(p,urls));
  const profile=fields(data.profile,['name','github']);
  for(const k of ['headline','intro','availability','role'])profile[k]=visible('home','home')?pair(data.profile[k]):{zh:'',en:''};
  function copyVisible(key) {
    if(!Object.hasOwn(COPY_DEFAULTS,key)||key==='adminLabel'||key==='privateNote')return false;
    const group=homeCopy.find(([pattern])=>pattern.test(key));
    if(group)return visible('home',group[1]);
    if(key.startsWith('eng_'))return visible('aigc','service-'+key.split('_')[1]);
    if(key.startsWith('eng'))return byId.has('aigc');
    if(key.startsWith('lab'))return visible('rag-lab',key==='labPractice'?'lab-practice':'lab-demo');
    if(key.startsWith('reach'))return !!site.contact;
    if(/^(archive|projectSearch|resultsLabel|filterNavigation|privateNote)/.test(key))return visible('projects','archive');
    return true;
  }
  const copy=Object.fromEntries(Object.entries(data.copy||{}).filter(([key])=>copyVisible(key)).map(([k,v])=>[k,pair(v)]));
  for(const key of ['gatewayWorkstationEyebrow','gatewayWorkstationTitle','gatewayWorkstationBody','gatewayWorkstationAction']){
    if(!copy[key])continue;
    for(const lang of ['zh','en']){
      if(legacyIntroduction(copy[key][lang]))copy[key][lang]=COPY_DEFAULTS[key][lang];
    }
  }
  return {schemaVersion:data.schemaVersion,revision:data.revision,profile,copy,projects,site};
}
