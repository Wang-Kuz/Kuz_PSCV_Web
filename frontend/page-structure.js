import {ENGINEERING_SERVICES,CONTACT_DEFAULTS} from './engineering-content.js';
import {WORKSTATION_PAGES,expandedTools,workflowTools} from './workstation-pages.js';
export function organizeSite(site,projects=[]){
 const s=structuredClone(site);
 if(s.publicView===true)return s;
 if(!s.layoutVersion){for(const p of WORKSTATION_PAGES){const found=s.pages.find(x=>x.id===p.id);if(!found)s.pages.push(structuredClone(p));else for(const b of p.blocks.filter(b=>(b.id.startsWith('section-')||b.id.startsWith('button-'))))if(!found.blocks.some(x=>x.id===b.id))found.blocks.push(structuredClone(b));}}const archive=s.pages.find(p=>p.id==='home')?.blocks.find(b=>b.id==='archive');s.pages=s.pages.filter(p=>p.id!=='workstation');
 const ws=s.pages.find(p=>p.id==='ws-index');if(ws&&!s.layoutVersion){ws.parent='';ws.name='个人工作站';}
 for(const p of s.pages){if(s.layoutVersion)continue;if(p.id==='ws-studio'){p.parent='ws-index';p.name='工具箱';}else if(p.id.startsWith('ws-tools-'))p.parent='ws-studio';else if(p.parent==='workstation')p.parent='ws-index';}
 if(!s.pages.some(p=>p.id==='projects'))s.pages.push({id:'projects',name:'项目展示',parent:'',blocks:[archive||{id:'archive',title:'',text:'',image:'',hidden:false}]});
 for(const project of projects){const id='project-'+project.id;if(!s.pages.some(p=>p.id===id))s.pages.push({id,name:project.name.zh||project.name.en,parent:'projects',blocks:[{id:'project-detail',title:'',text:'',image:'',hidden:false}]});}
 if(!s.layoutVersion){const home=s.pages.find(p=>p.id==='home');if(home)home.blocks=home.blocks.filter(b=>b.id!=='archive');s.header.links=[{label:'作品',href:'/?page=projects'},{label:'关于',href:'#about'},{label:'工作站',href:'/workstation/index.html'}];s.header.settings=false;s.header.home=false;s.layoutVersion=2;}
 if((s.layoutVersion||0)<3){const home=s.pages.find(p=>p.id==='home'),projectsPage=s.pages.find(p=>p.id==='projects');if(home&&['个人门户','个人品宣'].includes(home.name))home.name='个人品宣';if(projectsPage){projectsPage.parent='home';if(['项目展示','全部项目'].includes(projectsPage.name))projectsPage.name='项目作品';}for(const l of s.header.links||[]){if(l.href==='/?page=projects'&&l.label==='作品')l.label='项目作品';}s.layoutVersion=3;}
 if((s.layoutVersion||0)<4){const home=s.pages.find(p=>p.id==='home');if(home){let at=home.blocks.findIndex(b=>b.id==='work')+1;for(const id of ['projects-guide','workstation-guide'])if(!home.blocks.some(b=>b.id===id))home.blocks.splice(at++,0,{id,title:'',text:'',image:'',hidden:false});}s.layoutVersion=4;}
 if((s.layoutVersion||0)<5){const home=s.pages.find(p=>p.id==='home');if(home){const after=home.blocks.findIndex(b=>b.id==='work');if(!home.blocks.some(b=>b.id==='aigc-guide'))home.blocks.splice(after+1,0,{id:'aigc-guide',title:'',text:'',image:'',hidden:false});if(!home.blocks.some(b=>b.id==='contact'))home.blocks.push({id:'contact',title:'',text:'',image:'',hidden:false});}if(!s.pages.some(p=>p.id==='aigc'))s.pages.push({id:'aigc',name:'AIGC工程',parent:'home',blocks:['engineering-hero',...ENGINEERING_SERVICES.map(x=>'service-'+x.id),'contact'].map(id=>({id,title:'',text:'',image:'',hidden:false}))});if(!s.header.links.some(l=>l.href==='/?page=aigc'))s.header.links.unshift({label:'AIGC工程',href:'/?page=aigc'});s.contact??=structuredClone(CONTACT_DEFAULTS);s.layoutVersion=5;}
 if((s.layoutVersion||0)<6){
  const page=s.pages.find(p=>p.id==='ws-index'),source=WORKSTATION_PAGES.find(p=>p.id==='ws-index');
  if(page){
   if(!page.blocks.some(b=>b.id==='button-projects'))page.blocks.push(structuredClone(source.blocks.find(b=>b.id==='button-projects')));

  }
  s.layoutVersion=6;
 }
 if((s.layoutVersion||0)<7){
  const studio=s.pages.find(p=>p.id==='ws-studio');
  if(studio){
   const source=WORKSTATION_PAGES.find(p=>p.id==='ws-studio');
   for(const block of source.blocks.filter(b=>b.id.startsWith('lab-')||b.id.startsWith('button-lab-'))){
    if(!studio.blocks.some(b=>b.id===block.id))studio.blocks.push(structuredClone(block));
   }
   for(const page of WORKSTATION_PAGES.filter(p=>p.blocks.some(b=>b.id==='name')&&p.parent==='ws-studio')){
    if(!s.pages.some(p=>p.id===page.id))s.pages.push(structuredClone(page));
   }
  }
  s.layoutVersion=7;
 }
 if((s.layoutVersion||0)<8){
  if(s.pages.some(p=>p.id==='aigc') && !s.pages.some(p=>p.id==='rag-lab')){
   s.pages.push({id:'rag-lab',name:'工程实验室',parent:'aigc',blocks:['lab-demo','lab-practice','contact'].map(id=>({id,title:'',text:'',image:'',hidden:false}))});
  }
  s.layoutVersion=8;
 }

 if((s.layoutVersion||0)<9){
  const studio=s.pages.find(p=>p.id==='ws-studio');
  if(studio){
   const source=WORKSTATION_PAGES.find(p=>p.id===studio.id);
   for(const [slug] of expandedTools){
    const id='ws-tools-'+slug;
    if(!s.pages.some(p=>p.id===id))s.pages.push(structuredClone(WORKSTATION_PAGES.find(p=>p.id===id)));
    for(const key of ['lab-'+slug+'-name','lab-'+slug+'-intro','button-lab-'+slug]){
     if(!studio.blocks.some(b=>b.id===key))studio.blocks.push(structuredClone(source.blocks.find(b=>b.id===key)));
    }
   }
   for(const block of [studio.blocks.find(b=>b.id==='lab-downloads-intro'),s.pages.find(p=>p.id==='ws-tools-downloads')?.blocks.find(b=>b.id==='intro')]){
    if(block?.title==="按系统、处理器和版本从官方获取 Python 或 Java JDK。")block.title="按平台下载 Python、Java、Node.js 与 Go，浏览更多语言、编辑器和数据库。";
   }
  }
  s.layoutVersion=9;
 }
 if((s.layoutVersion||0)<11){
  for(const id of ['ws-index','ws-studio']){
   const page=s.pages.find(p=>p.id===id);
   const current=WORKSTATION_PAGES.find(p=>p.id===id);
   if(!page||!current)continue;
   for(const block of current.blocks.filter(b=>/^(section-product-|product-|button-quick-|catalog-)/.test(b.id))){
    if(!page.blocks.some(b=>b.id===block.id))page.blocks.push(structuredClone(block));
   }
   if(['个人介绍','个人工作站','成长与能力','工具箱'].includes(page.name))page.name=current.name;
  }
  s.layoutVersion=11;
 }
 if((s.layoutVersion||0)<12){
  const studio=s.pages.find(page=>page.id==='ws-studio');
  if(studio){
   const source=WORKSTATION_PAGES.find(page=>page.id===studio.id);
   for(const [slug] of workflowTools){
    const id='ws-tools-'+slug;
    if(!s.pages.some(page=>page.id===id))s.pages.push(structuredClone(WORKSTATION_PAGES.find(page=>page.id===id)));
    for(const field of ['lab-'+slug+'-name','lab-'+slug+'-intro','button-lab-'+slug]){
     if(!studio.blocks.some(block=>block.id===field))studio.blocks.push(structuredClone(source.blocks.find(block=>block.id===field)));
    }
   }
  }
  s.layoutVersion=12;
 }
 return s;
}
