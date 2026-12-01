import {publicText} from '../frontend/public-text.js';
import {WORKSTATION_PAGES} from '../frontend/workstation-pages.js';

const workstationAssets=new Set([
  'bridge.js','button-state.js','csv-text.js','display-text.js','navigation.js','navigation.css',
  'section-target.js','site-config.js','workstation-pages.js','assets/product.css','assets/js/product.js',
  'assets/js/studio.js','assets/js/tool-search.js','assets/js/pinned-tools.js','assets/pinned-tools.css','assets/js/translations.js',
  ...['catalog.css','workbench.css','directory.css','studio-layout.css',
      'document.js','downloads.js','excel.js','files.js','image.js','jdk-packages.js','local-tool.js',
      'sheet-workflows.js','sheet-workbench.js','sheet-handoff.js','sheet-workflows.css','file-studio.js','file-studio.css','file-bundle.js',
      'writing.css','writing.js','text-diff.js','subtitles.js','calendar-event.js','writing-operations.js','tool-chart.js',
      'local-operations.js','media.js','media-worker.js','network.js','pdf.js','resource-data.js',
      'resource-directory.js','runtime-packages.js'].map(name=>'tools/'+name),
  ...['chart-4.4.7.umd.js','crypto-md5.js','crypto-js.js','ffmpeg-core.js','ffmpeg-core.wasm','mammoth.browser.min.js',
      'pdf-lib.min.js','xlsx.full.min.js','chart-4.4.7.umd.js.LICENSE','FFMPEG-LICENSE',
      'MAMMOTH-LICENSE','PDFLIB-LICENSE','SHEETJS-LICENSE'].map(name=>'tools/vendor/'+name)
]);
export const workstationRoutes=new Map(WORKSTATION_PAGES.map(p=>[p.legacy,p.id]));
export const isWorkstationAsset=path=>workstationAssets.has(path.slice('/workstation/'.length));
const portfolioAssets=new Set([
  'app.js','center-observer.js','copy.js','engineering-art.js','engineering-content.js','engineering.js',
  'field.js','journey.js','lib.js','motion.js','navigation.js','page-structure.js','public-text.js',
  'sculpture-gl.js','site-config.js','title-particles.js','workstation-pages.js','published-view.js',
  'engineering-art.css','engineering.css','navigation.css','site-config.css','style.css',
  'share-aigc.png','share-case.png','share-home.png','share-projects.png'
]);
export const isPortfolioAsset=path=>portfolioAssets.has(path.slice(1));

export function referencesMedia(data,url) {
  const {site,projects}=data;
  return site.contact?.qr===url||site.header.logo===url||
    site.pages.some(p=>p.header?.logo===url||p.blocks.some(b=>b.image===url||b.businessImage===url))||
    projects.some(p=>p.media.some(m=>m.url===url));
}

const voidTags=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const tagPattern=/<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->|<\/?([a-z][\w-]*)\b(?:[^<>"']|"[^"]*"|'[^']*')*\/?>/gi;
const attr=(tag,key)=>new RegExp('\\s'+key+'="([^"]*)"','i').exec(tag)?.[1];
export function workstationDocument(source,site,page) {
  const header=page.header||site.header;
  const safe=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const url=href=>href.startsWith('/workstation/')||href.startsWith('/kuzpscv/')?href:'/kuzpscv/'+href.replace(/^\//,'');
  const nav=(header.workstationLinks||[]).map(l=>'<a href="'+safe(url(l.href))+'">'+safe(publicText(l.label))+'</a>').join('');
  if(header.visible===false)source=source.replace(/<header class="ws-header unified-header">[\s\S]*?<\/header>/,'');
  else source=source.replace(/(<nav class="fallback-links"[^>]*>)[\s\S]*?(<\/nav>)/,(_,start,end)=>start+nav+end);
  const pages=new Map(site.pages.map(p=>[p.id,p]));
  const blocks=new Map(page.blocks.map(b=>[b.id,b]));
  const studio=pages.get('ws-studio');
  const cards=new Set(studio?.hiddenTools||[]);
  const actionVisible=id=>blocks.has(id)&&!blocks.get(id).buttonHidden;
  let suppressed=null,depth=0,offset=0,count=0;
  const output=[];
  for(const match of source.matchAll(tagPattern)) {
    const [tag,name]=match;
    if(!suppressed)output.push(source.slice(offset,match.index));
    offset=match.index+tag.length;
    if(!name){if(!suppressed)output.push(tag);continue;}
    const closing=tag.startsWith('</'),element=name.toLowerCase();
    if(suppressed) {
      if(element===suppressed)depth+=closing?-1:1;
      if(!depth)suppressed=null;
      continue;
    }
    if(closing){output.push(tag);continue;}
    const blockId=attr(tag,'data-edit-block');
    const target=attr(tag,'data-target')||attr(tag,'data-public-tool');
    const href=element==='a'&&attr(tag,'href');
    let keep=!blockId||blocks.has(blockId)&&(!blockId.startsWith('button-')||actionVisible(blockId));
    if(target) {
      keep=keep&&pages.has(target)&&!cards.has(target);
      if(page.id==='ws-studio'){
        const cardAction=WORKSTATION_PAGES.find(p=>p.id==='ws-studio').blocks.find(b=>b.id.startsWith('button-')&&b.href===pages.get(target)?.legacy);
        keep=keep&&!!cardAction&&actionVisible(cardAction.id);
        if(keep)count++;
      }else if(element==='article')keep=keep&&actionVisible('button-quick-'+target.slice('ws-tools-'.length));
    }
    if(href && !href.startsWith('#') && !/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      const url=new URL(href,'https://portfolio.invalid'+page.legacy);
      const id=workstationRoutes.get(url.pathname);
      if(id)keep=keep&&pages.has(id);
      else if(url.pathname==='/kuzpscv/'||url.pathname==='/'){
        const p=pages.get(url.searchParams.get('page')||'home');
        keep=keep&&!!p&&(!url.hash||p.blocks.some(b=>b.id===url.hash.slice(1)));
      }
    }
    if(keep)output.push(tag);
    else if(!voidTags.has(element)&&!tag.endsWith('/>')){suppressed=element;depth=1;}
  }
  if(!suppressed)output.push(source.slice(offset));
  return output.join('').replace(/(<p\b[^>]*id="tool-matches"[^>]*>)\d+( 项工具<\/p>)/,(_,before,after)=>before+count+after);
}
