import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import http from 'node:http';
import { createApp } from '../backend/server.mjs';
import { syncGithub } from '../scripts/sync-github.mjs';

const bi = value => ({ zh: value, en: value });
test('public configuration includes default workstation pages and preserves explicit visibility',async t=>{
 const f=await fixture(t);const p=await f.editor();
 const excel=p.site.pages.find(page=>page.id==='ws-tools-excel-tool');
 assert.ok(excel,'fresh public API must include the spreadsheet page');
 assert.ok(p.site.pages.some(page=>page.id==='aigc'));
 excel.hidden=true;assert.equal((await f.save(p)).status,200);
 const saved=await fetch(f.base+'/api/portfolio').then(r=>r.json());
 assert.equal(saved.site.pages.some(page=>page.id===excel.id),false);
 assert.equal((await f.editor()).site.pages.find(page=>page.id===excel.id).hidden,true);
});
test('engineering contact and dual images persist with revision and reject missing media',async t=>{
 const f=await fixture(t);const upload=await fetch(`${f.base}/api/upload`,{method:'POST',headers:{...f.headers,'Content-Type':'image/png','X-Filename':'concept.png'},body:Buffer.from([137,80,78,71,13,10,26,10,0,0])});
 assert.equal(upload.status,201);const media=await upload.json();const p=seed();
 p.site={header:{links:[]},contact:{email:'a@example.com',wechat:'test',qr:media.url},pages:[{id:'aigc',name:'AIGC',parent:'',blocks:[{id:'service-rag',title:'RAG',text:'Test',image:media.url,businessImage:media.url,autoplay:false,slideSeconds:10}]}]};
 assert.equal((await f.save(p)).status,200);const saved=await f.editor();assert.equal(saved.site.pages[0].blocks[0].businessImage,media.url);assert.equal(saved.site.contact.qr,media.url);
 saved.site.pages[0].blocks[0].businessImage='/media/00000000-0000-4000-8000-000000000000.png';assert.equal((await f.save(saved)).status,400);
});
const seed = () => ({ schemaVersion: 1, revision: 0, profile: { name: 'Kuz', role: bi('Engineer'), headline: bi('Build'), intro: bi('Hello'), availability: bi('Open'), github: 'https://github.com/Wang-Kuz' }, copy: {}, projects: [{ id: 'demo', name: bi('Demo'), tagline: bi('Demo'), summary: bi('Demo'), role: bi('Dev'), problem: bi('Problem'), solution: bi('Solution'), outcome: bi('Observed'), status: bi('Prototype'), categories: ['software'], tech: ['Node'], github: 'https://github.com/Wang-Kuz/demo', featured: true, visible: true, delivered: false, evidence: bi('Source review'), media: [] }] });
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'pscv-test-'));
  await mkdir(path.join(root, 'data')); await mkdir(path.join(root, 'frontend'));
  await writeFile(path.join(root, 'data', 'portfolio.seed.json'), JSON.stringify(seed()));
  await writeFile(path.join(root, 'data', 'repositories.json'), JSON.stringify({ owner: 'Wang-Kuz', repositories: [] }));
  await writeFile(path.join(root, 'frontend', 'index.html'), '<title>Test</title>');
  const server = await createApp({ root, dataDir: path.join(root, 'local-data'),workstationRoot:path.join(root,'workstation') });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const { token } = await fetch(`${base}/api/session`).then(r => r.json());
  const headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': token, Origin: base };
  t.after(async () => { await new Promise(resolve => server.close(resolve)); await rm(root, { recursive: true, force: true }); });
  return { root, server, base, headers, editor: () => fetch(base+'/api/editor/portfolio',{headers}).then(r=>r.json()), save: body => fetch(`${base}/api/portfolio`, { method: 'PUT', headers, body: JSON.stringify(body) }) };
}
test('local API serves seed and atomically persists edits with backup and revision', async t => {
  const f = await fixture(t); const body = await f.editor();
  body.profile.name = 'Edited'; const result = await f.save(body); assert.equal(result.status, 200);
  const saved = await result.json(); assert.equal(saved.revision, 1);
  assert.equal(JSON.parse(await readFile(path.join(f.root, 'local-data', 'portfolio.json'), 'utf8')).profile.name, 'Edited');
  assert.equal((await readdir(path.join(f.root, 'local-data', 'backups'))).length, 1);
  assert.equal((await fetch(`${f.base}/api/portfolio`).then(r => r.json())).profile.name, 'Edited');
  assert.equal((await f.save(body)).status, 409);
});
test('concurrent writes cannot both accept the same revision', async t => {
  const f = await fixture(t); const results = await Promise.all([f.save(seed()), f.save(seed())]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
});
test('foreign origins, missing tokens and forged hosts cannot mutate content', async t => {
  const f = await fixture(t);
  for (const headers of [{ 'Content-Type': 'application/json' }, { ...f.headers, Origin: 'https://evil.example' }]) {
    assert.equal((await fetch(`${f.base}/api/portfolio`, { method: 'PUT', headers, body: JSON.stringify(seed()) })).status, 403);
  }
  const forged = await new Promise((resolve, reject) => { const req = http.get(`${f.base}/api/session`, { headers: { Host: 'evil.example' } }, res => { res.resume(); resolve(res.statusCode); }); req.on('error', reject); });
  assert.equal(forged, 403);
  assert.equal((await fetch(`${f.base}/api/session`, { headers: { Origin: 'https://evil.example' } })).status, 403);
});
test('invalid categories, unsafe URLs and malformed fields are rejected', async t => {
  const f = await fixture(t);
  for (const mutate of [p => p.profile.github = 'javascript:alert(1)', p => p.projects[0].categories = ['invented'], p => p.projects[0].name = 'bad', p => p.projects.push({ ...p.projects[0] }), p => p.revision = -1]) {
    const p = seed(); mutate(p); assert.equal((await f.save(p)).status, 400);
  }
});
test('media upload validates signature and supports playback byte ranges and suffixes', async t => {
  const f = await fixture(t); const bytes = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(120)]);
  const upload = await fetch(`${f.base}/api/upload`, { method: 'POST', headers: { ...f.headers, 'Content-Type': 'video/mp4', 'X-Filename': 'demo.mp4' }, body: bytes });
  assert.equal(upload.status, 201); const media = await upload.json(); assert.equal(media.type, 'video');
  assert.equal((await fetch(f.base+media.url)).status,404);
  assert.equal((await fetch(f.base+'/api/editor'+media.url,{headers:f.headers})).status,200);
  const p = seed(); p.projects[0].media.push({ ...media, chapters: [{ time: 1.25, title: bi('Part') }] }); assert.equal((await f.save(p)).status, 200);
  const range = await fetch(`${f.base}${media.url}`, { headers: { Range: 'bytes=4-11' } });
  assert.equal(range.status, 206); assert.equal(range.headers.get('content-range'), `bytes 4-11/${bytes.length}`); assert.equal(await range.text(), 'ftypisom');
  const suffix = await fetch(`${f.base}${media.url}`, { headers: { Range: 'bytes=-5' } }); assert.equal((await suffix.arrayBuffer()).byteLength, 5);
  assert.equal((await fetch(`${f.base}${media.url}`, { headers: { Range: 'bytes=9999-' } })).status, 416);
  const head = await fetch(`${f.base}${media.url}`, { method: 'HEAD' }); assert.equal(Number(head.headers.get('content-length')), bytes.length);

});
test('unsupported and spoofed uploads leave no usable files', async t => {
  const f = await fixture(t);
  for (const name of ['payload.svg', 'fake.png']) {
    const r = await fetch(`${f.base}/api/upload`, { method: 'POST', headers: { ...f.headers, 'Content-Type': 'image/png', 'X-Filename': name }, body: '<script>alert(1)</script>' });
    assert.equal(r.status, 400);
  }
  assert.equal((await readdir(path.join(f.root, 'local-data', 'uploads'))).length, 0);
});
test('source, configuration and traversal paths are not served', async t => {
  const f = await fixture(t);
  for (const url of ['/backend/server.mjs', '/data/portfolio.seed.json', '/media/%2e%2e%2fportfolio.json', '/.git/config']) {
    const r = await fetch(`${f.base}${url}`); assert.ok([400, 404].includes(r.status), `${url}: ${r.status}`);
  }
  assert.equal((await fetch(`${f.base}/api/health`).then(r => r.json())).app, 'kuz-pscv');
});
test('a fresh server instance reads saved local content rather than resetting to seed', async t => {
  const f = await fixture(t); const p = seed(); p.profile.name = 'Persistent owner'; await f.save(p);
  const restarted = await createApp({ root: f.root }); restarted.listen(0, '127.0.0.1'); await once(restarted, 'listening');
  t.after(() => new Promise(resolve => restarted.close(resolve)));
  const result = await fetch(`http://127.0.0.1:${restarted.address().port}/api/portfolio`).then(r => r.json());
  assert.equal(result.profile.name, 'Persistent owner'); assert.equal(result.revision, 1);
});
test('GitHub public fallback preserves known private repositories and custom content', async t => {
  const f = await fixture(t); const privateRepo = { name: 'PrivateProject', url: 'https://github.com/Wang-Kuz/PrivateProject', visibility: 'private', defaultBranch: 'main', size: 1 };
  await writeFile(path.join(f.root, 'data', 'repositories.json'), JSON.stringify({ owner: 'Wang-Kuz', repositories: [privateRepo] }));
  await writeFile(path.join(f.root, 'README.md'), 'Before\n<!-- REPOSITORIES:START -->old<!-- REPOSITORIES:END -->\nAfter');
  const edited = seed(); edited.profile.name = 'Keep my edit'; await f.save(edited);
  const result = await syncGithub({ root: f.root, loadAuthenticated: async () => { throw new Error('gh unavailable'); }, loadPublic: async () => [{ name: 'PublicProject', url: 'https://github.com/Wang-Kuz/PublicProject', visibility: 'public', defaultBranch: 'main', size: 10 }] });
  assert.equal(result.coverage, 'partial'); assert.equal(result.repositories.length, 2);
  assert.ok(result.repositories.some(r => r.name === 'PrivateProject'));
  const readme = await readFile(path.join(f.root, 'README.md'), 'utf8'); assert.ok(readme.startsWith('Before\n')); assert.ok(readme.endsWith('\nAfter')); assert.ok(readme.includes('PublicProject'));
  assert.equal((await fetch(`${f.base}/api/portfolio`).then(r => r.json())).profile.name, 'Keep my edit');
});
test('failed sync and malformed README markers preserve inventory', async t => {
  const f = await fixture(t); const file = path.join(f.root, 'data', 'repositories.json'); const before = await readFile(file, 'utf8');
  await assert.rejects(syncGithub({ root: f.root, loadAuthenticated: async () => { throw new Error('offline'); }, loadPublic: async () => { throw new Error('offline'); } }));
  assert.equal(await readFile(file, 'utf8'), before);
  await writeFile(path.join(f.root, 'README.md'), 'No markers');
  await assert.rejects(syncGithub({ root: f.root, loadAuthenticated: async () => [{ name: 'Demo', url: 'https://github.com/Wang-Kuz/Demo', visibility: 'private' }] }), /markers/);
  assert.equal(await readFile(file, 'utf8'), before);
});

test('site configuration persists, hierarchy rejects cycles, analytics reports real requests', async t => {
  const f=await fixture(t);const body=seed();
  body.site={header:{links:[{label:'首页',href:'/'}],logo:''},pages:[{id:'home',name:'首页',parent:'',blocks:[{id:'hero',title:'测试标题',text:'正文',image:'',hidden:true}]},{id:'child',name:'子页',parent:'home',blocks:[]}]};
  assert.equal((await f.save(body)).status,200);
  const stored=await f.editor();assert.equal(stored.site.pages[0].blocks.find(b=>b.id==='hero').hidden,true);
  stored.site.pages[0].parent='child';assert.equal((await f.save(stored)).status,400);
  stored.site.pages[0].parent='';stored.site.header.links[0].href='javascript:alert(1)';assert.equal((await f.save(stored)).status,400);
  assert.equal((await fetch(f.base+'/api/visit?page=child')).status,200);
  const a=await fetch(f.base+'/api/analytics',{headers:f.headers}).then(r=>r.json());assert.equal(Object.values(a.counts).reduce((x,y)=>x+y,0),1);assert.ok(Object.keys(a.counts)[0].endsWith('|child'));
});

 test('cross-site document navigation works while cross-site API access stays blocked',async t=>{
 const f=await fixture(t);
 const request=(route,mode)=>new Promise((resolve,reject)=>{http.get(f.base+route,{headers:{'sec-fetch-site':'cross-site','sec-fetch-mode':mode}},res=>{res.resume();resolve(res.statusCode);}).on('error',reject);});
 assert.equal(await request('/','navigate'),200);
 assert.equal(await request('/api/session','navigate'),403);
 assert.equal(await request('/api/portfolio','cors'),403);
 });

test('fresh install can save the complete editor draft without a preinstalled QR media file',async t=>{
 const f=await fixture(t);const p=await f.editor();
 const {organizeSite}=await import('../frontend/page-structure.js');
 p.site=organizeSite(p.site||{header:{links:[]},pages:[{id:'home',name:'个人品宣',parent:'',blocks:[]}]},p.projects);
 const response=await f.save(p);assert.equal(response.status,200,await response.text());
});

test('web GitHub sync writes runtime inventory without modifying read-only release source',async t=>{
 const f=await fixture(t),seedPath=path.join(f.root,'data','repositories.json');const before=await readFile(seedPath,'utf8');
 const result=await syncGithub({root:f.root,runtimeDir:path.join(f.root,'local-data'),loadAuthenticated:async()=>[{name:'demo',url:'https://github.com/Wang-Kuz/demo',visibility:'public'}]});
 assert.equal(result.repositories.length,1);assert.equal(await readFile(seedPath,'utf8'),before);
 assert.equal(JSON.parse(await readFile(path.join(f.root,'local-data','repositories.json'),'utf8')).repositories.length,1);
 assert.equal((await fetch(f.base+'/api/repositories').then(r=>r.json())).repositories.length,1);
});

test('initial public HTML follows published blocks and excludes hidden details without JavaScript',async t=>{
  const f=await fixture(t);
  await writeFile(path.join(f.root,'frontend','index.html'),'<title>PSCV</title><main><!-- PUBLIC_CONTENT --></main>');
  const home=()=>fetch(f.base+'/').then(r=>r.text());
  assert.match(await home(),/<h1>Build<\/h1>/);
  const p=await f.editor();
  const blocks=p.site.pages.find(page=>page.id==='home').blocks;
  blocks.find(b=>b.id==='home').title='Edited <heading> & introduction';
  blocks.find(b=>b.id==='work').hidden=true;
  assert.equal((await f.save(p)).status,200);
  const html=await home();assert.match(html,/Edited &lt;heading&gt; &amp; introduction/);
  assert.doesNotMatch(html,/<section id="work">|<heading>/);
  const text=await fetch(f.base+'/?format=text');
  assert.match(text.headers.get('content-type'),/^text\/plain/);
  assert.match(await text.text(),/Edited <heading> & introduction/);
  const archive=await fetch(f.base+'/?page=projects').then(r=>r.text());
  assert.match(archive,/href='\.\/\?page=project-demo'/);
  const published=await f.editor();
  published.projects[0].visible=false;
  assert.equal((await f.save(published)).status,200);
  assert.doesNotMatch(await fetch(f.base+'/?page=projects').then(r=>r.text()),/project-demo/);
  const hidden=await fetch(f.base+'/?page=project-demo');assert.equal(hidden.status,404);assert.doesNotMatch(await hidden.text(),/Observed/);
  const head=await fetch(f.base+'/',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
});

test('lab migration, public reading and journey counts respect published configuration',async t=>{
 const f=await fixture(t),get=url=>fetch(f.base+url);
 const p=await f.editor();
 assert.equal(p.site.pages.find(p=>p.id==='rag-lab').parent,'aigc');
 assert.match(await (await get('/?page=rag-lab&format=text')).text(),/500 元/);
 for(let i=0;i<2;i++)assert.equal((await get('/api/visit?page=rag-lab&stage=demo&topic=rag')).status,200);
 assert.equal((await get('/api/visit?page=rag-lab&topic=arbitrary')).status,400);
 const stats=await(await fetch(f.base+'/api/analytics',{headers:f.headers})).json();assert.deepEqual(Object.values(stats.events),[1]);assert.deepEqual(stats.counts,{});
 p.site.pages.find(p=>p.id==='rag-lab').hidden=true;
 assert.equal((await f.save(p)).status,200);
 assert.equal((await get('/?page=rag-lab')).status,404);
 assert.doesNotMatch(await(await get('/?page=aigc')).text(),/href=['"][^'"]*page=rag-lab/);
});

test('private editor and published portfolio have separate data, media, inventories and page scopes',async t=>{
  const f=await fixture(t), data=await f.editor(), sentinel='offline-record-reference';
  const home=data.site.pages.find(p=>p.id==='home'),ws=data.site.pages.find(p=>p.id==='ws-index');
  const service=data.site.pages.find(p=>p.id==='aigc').blocks.find(b=>b.id==='service-rag');
  service.slideSeconds=10;service.autoplay=false;service.title='Public service';
  data.copy.eng_rag_promise=bi('Custom RAG promise');
  data.copy.eng_avatar_promise=bi(sentinel);
  data.site.pages.find(p=>p.id==='aigc').blocks.find(b=>b.id==='service-avatar').hidden=true;
  ws.blocks.push({id:'text-19',title:sentinel,text:'',image:''});
  const priv={id:'page-123',name:sentinel,parent:'ws-index',blocks:[{id:'intro',title:sentinel,text:''}]};
  data.site.pages.push(priv,{id:'ws-honors-index',name:sentinel,parent:'ws-index',legacy:'/workstation/honors/index.html',blocks:[]});
  data.site.header.links.push({label:'legacy',href:'/Home/'},{label:sentinel,href:'/kuzpscv/?page=home#contact',hidden:true},{label:'Explore the lab',href:'/?page=rag-lab'});
  home.header={links:[{label:'legacy',href:'/workstation/honors/index.html'},{label:'Projects',href:'/?page=projects'}]};
  home.blocks.push({id:'section-timeline',title:sentinel,text:'',image:''});
  const about=home.blocks.find(b=>b.id==='about');about.buttonLabel=sentinel;about.buttonHidden=true;
  data.site.pages.find(p=>p.id==='rag-lab').header={visible:false,brand:sentinel,links:[]};
  home.blocks.find(b=>b.id==='manifest').hidden=true;data.copy.manifestTitle=bi(sentinel);
  data.privateMetadata=sentinel;data.profile.privateNotes=sentinel;data.copy.privateField=bi(sentinel);
  data.site.operatorMemo=sentinel;
  data.projects[0].privateNotes=sentinel;
  const hidden={...structuredClone(data.projects[0]),id:'draft-project',name:bi(sentinel),visible:false};
  data.projects.push(hidden);
  assert.equal((await f.save(data)).status,200);
  await writeFile(path.join(f.root,'data','repositories.json'),JSON.stringify({repositories:[
    {name:sentinel,visibility:'private',url:'https://github.com/Wang-Kuz/secret'}, {name:'Published',visibility:'public',url:'https://github.com/Wang-Kuz/Published'}]}));
  const read=p=>fetch(f.base+p), pub=await (await read('/api/portfolio')).json();
  assert.equal(pub.site.publicView,true);assert(!JSON.stringify(pub).includes(sentinel));assert(!JSON.stringify(pub).includes('/Home/'));
  assert.deepEqual(pub.site.header.hiddenDestinations,['/#contact']);
  assert(!pub.site.header.workstationLinks.some(l=>l.href==='/#contact'));
  assert(pub.site.header.workstationLinks.some(l=>l.label==='Explore the lab'));
  assert.deepEqual(pub.site.pages.find(p=>p.id==='home').header.workstationLinks,[{label:'Projects',href:'/?page=projects'}]);
  assert.equal(pub.copy.eng_rag_promise.zh,'Custom RAG promise');
  const exposed=pub.site.pages.find(p=>p.id==='aigc').blocks.find(b=>b.id==='service-rag');
  assert.equal(exposed.slideSeconds,10);assert.equal(exposed.autoplay,false);assert.equal(exposed.title,'Public service');
  const inv=await(await read('/api/repositories')).json();assert.equal(inv.total,2);assert.equal(inv.repositories.length,1);assert(!JSON.stringify(inv).includes(sentinel));
  for(const p of ['/api/editor/portfolio','/api/editor/repositories','/api/analytics','/api/editor/preview?page=home']){
    assert.equal((await read(p)).status,403,p);
  }
  const full=await f.editor();assert.equal(full.privateMetadata,sentinel);assert.equal(full.projects.length,2);
  const privateInv=await fetch(f.base+'/api/editor/repositories',{headers:f.headers}).then(r=>r.json());
  assert.equal(privateInv.repositories[0].name,sentinel);
  assert.equal((await f.save(pub)).status,400);
  for(const id of ['ws-honors-index','page-123','project-draft-project']){
    for(const route of ['/?page='+id,'/index.html?preview=1&page='+id,'/?format=text&page='+id]){
      const r=await read(route);assert.equal(r.status,404);assert(!(await r.text()).includes(sentinel));
    }
  }
  for(const route of ['/workstation/honors/index.html','/workstation/assets/progress.json','/workstation/backend/api.py','/workstation/test_typewriter.html'])assert.equal((await read(route)).status,404);
});

test('workstation documents and authenticated preview honor page, parent and card publication',async t=>{
  const f=await fixture(t),data=await f.editor(),root=path.join(f.root,'workstation');
  await mkdir(path.join(root,'tools'),{recursive:true});
  const studio='<html><head></head><body><header class="ws-header unified-header"><nav class="fallback-links"><a href="/kuzpscv/#contact">静态联系</a></nav></header><p id="tool-matches">24 项工具</p><article data-target="ws-tools-pdf"><h2>Hidden PDF</h2></article><article data-target="ws-tools-count">Count</article></body></html>';
  await writeFile(path.join(root,'studio.html'),studio);await writeFile(path.join(root,'tools/pdf.html'),'<html><head></head><body>PDF utility</body></html>');
  data.site.pages.find(p=>p.id==='ws-tools-pdf').hidden=true;
  data.site.pages.find(p=>p.id==='ws-studio').header={links:[{label:'Browse projects',href:'/?page=projects'}]};
  const card=data.site.pages.find(p=>p.id==='ws-studio').blocks.find(b=>b.id==='lab-pdf-intro');card.title='Unlisted card copy';
  assert.equal((await f.save(data)).status,200);
  const read=p=>fetch(f.base+p);for(const p of ['/workstation/tools/pdf.html','/workstation/tools/pdf.html?preview=1','/?page=ws-tools-pdf'])assert.equal((await read(p)).status,404);
  const collection=await(await read('/api/portfolio')).text();assert(!collection.includes('Unlisted card copy'));assert(!collection.includes('button-quick-pdf'));
  const list=await(await read('/workstation/studio.html')).text();assert(!list.includes('Hidden PDF'));assert(!list.includes('静态联系'));assert.match(list,/Browse projects/);assert.match(list,/Count/);assert.match(list,/1 项工具/);
  const template=await fetch(f.base+'/api/editor/preview?page=ws-tools-pdf',{headers:f.headers});assert.equal(template.status,200);
  assert.match(await template.text(),/<base href="\/workstation\/tools\/">/);assert.match(template.headers.get('content-security-policy'),/base-uri 'self'/);
  assert.equal((await fetch(f.base+'/api/editor/preview?page=ws-honors-index',{headers:f.headers})).status,404);
  const full=await f.editor();full.site.pages.find(p=>p.id==='ws-index').hidden=true;
  assert.equal((await f.save(full)).status,200);assert.equal((await read('/workstation/studio.html')).status,404);
  const pub=await(await read('/api/portfolio')).json();assert(!pub.site.pages.some(p=>p.id.startsWith('ws-')));
  assert.equal((await read('/?page=workstation&preview=1')).status,404);
});

test('image previews can render local image URLs on both the public site and the editor',async t=>{
 const f=await fixture(t),root=path.join(f.root,'workstation','tools');
 await mkdir(root,{recursive:true});
 for(const slug of ['images-pdf','contact-sheet']){
  await writeFile(path.join(root,slug+'.html'),'<html><head></head><body>Image preview</body></html>');
  for(const [route,headers] of [['/workstation/tools/'+slug+'.html',{}],['/api/editor/preview?page=ws-tools-'+slug,f.headers]]){
   const response=await fetch(f.base+route,{headers});
   assert.equal(response.status,200);
   const policy=response.headers.get('content-security-policy');
   assert.match(policy,/img-src [^;]*blob:/);
   assert.match(policy,/connect-src 'self';/);
  }
 }
});

test('all curated stories remain readable, while source URLs require a public inventory match', async t => {
  const f=await fixture(t);
  await writeFile(path.join(f.root,'frontend/index.html'),'<!-- PUBLIC_CONTENT -->');
  const inventory=path.join(f.root,'data/repositories.json');
  const source=(await f.editor()).projects[0].github;
  for(const visibility of ['PrIvAtE','unknown','PUBLIC',null]) {
    if(visibility)await writeFile(inventory,JSON.stringify({repositories:[{name:'demo',url:source,visibility}]}));
    else await rm(inventory);
    const read=async route=>(await fetch(f.base+route)).text();
    const portfolio=JSON.parse(await read('/api/portfolio'));
    assert.equal(portfolio.projects[0].name.zh,'Demo');
    assert.equal(portfolio.projects[0].github,visibility==='PUBLIC'?source:undefined);
    for(const route of ['/?page=projects','/?page=project-demo','/?page=project-demo&format=text']) {
      const document=await read(route);
      assert(document.includes('Demo'));assert.equal(document.includes(source),visibility==='PUBLIC',route);
    }
    assert.equal((await f.editor()).projects[0].github,source);
  }
});

test('workstation configuration retains published navigation and current CMS blocks without portfolio records',async t=>{
  const f=await fixture(t),draft=await f.editor();
  const find=id=>draft.site.pages.find(p=>p.id===id);
  const studio=find('ws-studio'),records=find('ws-tools-records');
  const action=studio.blocks.find(b=>b.id==='button-lab-records');
  action.href='/?page=project-demo#case-evidence';action.buttonLabel='Open evidence';
  studio.blocks=studio.blocks.filter(b=>b.id!=='button-lab-uuid');
  studio.blocks.find(b=>b.id==='button-lab-ndjson').buttonHidden=true;
  studio.hiddenTools=['ws-tools-image'];
  find('ws-tools-sha256').hidden=true;
  records.blocks=records.blocks.filter(b=>b.id!=='intro');
  records.blocks.find(b=>b.id==='name').title='Custom record converter';
  records.header={brand:'Data team',links:[{label:'Case',href:'/?page=project-demo#case-evidence'}]};
  draft.site.header.links=[{label:'Projects',href:'/?page=projects'}, {label:'Contact',href:'#contact',hidden:true}];
  draft.profile.intro=bi('PORTFOLIO_ONLY_SENTINEL');
  assert.equal((await f.save(draft)).status,200);

  const get=async query=>(await fetch(f.base+'/api/portfolio'+query)).json();
  const full=await get(''),scope=page=>get('?scope=workstation'+(page?'&page='+page:''));
  const pub=new Map(full.site.pages.map(p=>[p.id,p]));
  const headers=h=>Object.fromEntries(['visible','autoHide','brand','logo','workstationLinks'].filter(key=>Object.hasOwn(h,key)).map(key=>[key,h[key]]));
  const expected=full.site.pages.filter(p=>p.legacy);
  for(const page of expected) {
    const slim=await scope(page.id);
    assert.deepEqual(Object.keys(slim),['site']);
    assert.equal(slim.site.publicView,true);
    assert.deepEqual(slim.site.header,headers(full.site.header));
    assert.deepEqual(slim.site.pages.filter(p=>p.legacy).map(p=>[p.id,p.name,p.parent,p.legacy]),expected.map(p=>[p.id,p.name,p.parent,p.legacy]));
    assert.deepEqual(slim.site.pages.filter(p=>!p.legacy),[{id:'projects'}]);
    const current=slim.site.pages.find(p=>p.id===page.id);
    assert.deepEqual(current.blocks,page.blocks,page.id);
    if(page.header)assert.deepEqual(current.header,headers(page.header));
    for(const other of slim.site.pages.filter(p=>p.id!==page.id && p.id!=='ws-studio')) {
      assert.ok(!Object.hasOwn(other,'blocks') && !Object.hasOwn(other,'header'),other.id);
    }
  }
  const detail=await scope(records.id),catalogue=detail.site.pages.find(p=>p.id===studio.id);
  assert.equal(detail.site.pages.find(p=>p.id===records.id).blocks.some(b=>b.id==='intro'),false);
  assert.equal(detail.site.pages.some(p=>p.id==='ws-tools-sha256'),false);
  assert.deepEqual(catalogue.hiddenTools,pub.get('ws-studio').hiddenTools);
  assert.deepEqual(catalogue.blocks.find(b=>b.id===action.id),{id:action.id,href:action.href,buttonLabel:action.buttonLabel});
  assert.equal(catalogue.blocks.some(b=>b.id==='button-lab-uuid'||b.id==='button-lab-ndjson'),false);
  assert.doesNotMatch(JSON.stringify(detail),/PORTFOLIO_ONLY_SENTINEL|\bcaseLinks\b/);
  assert.deepEqual(await scope(),await scope('ws-index'));
  assert.deepEqual(await get('?scope=unknown'),full);
  const unpublished=await get('?scope=workstation&page=ws-tools-sha256&includeHidden=true&preview=1');
  assert.ok(!unpublished.site.pages.some(p=>p.id==='ws-tools-sha256'));
  assert.ok(!unpublished.site.pages.some(p=>p.id!=='ws-studio'&&p.blocks));
  const jump=await fetch(f.base+'/?page=ws-tools-records&lang=en',{redirect:'manual'});
  assert.equal(jump.headers.get('location'),'/workstation/tools/records.html?lang=en');

  const fullDraft=await f.editor();
  assert.ok(fullDraft.site.pages.find(p=>p.id==='ws-tools-sha256').hidden);
  fullDraft.site.pages.find(p=>p.id==='ws-studio').hidden=true;
  assert.equal((await f.save(fullDraft)).status,200);
  const closed=await scope('ws-tools-records');
  assert.deepEqual(closed.site.pages.filter(p=>p.legacy).map(p=>p.id),['ws-index']);
  assert.ok(!closed.site.header.workstationLinks.some(l=>l.href==='/workstation/studio.html'));
});
