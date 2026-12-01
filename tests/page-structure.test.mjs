import test from 'node:test';import assert from 'node:assert/strict';import {organizeSite} from '../frontend/page-structure.js';import {splitScroll} from '../frontend/scroll-flow.js';
test('legacy workstation text stays in the editor while product blocks are added once',()=>{
 const input={layoutVersion:5,header:{links:[]},pages:[{id:'home',blocks:[]},{id:'ws-index',blocks:[{id:'text-6',title:'Project Alpha'},{id:'text-7',text:'My custom description'}]}]};
 const result=organizeSite(input),page=result.pages.find(p=>p.id==='ws-index');
 assert.equal(page.blocks.find(b=>b.id==='text-6').title,'Project Alpha');
 assert.ok(page.blocks.some(b=>b.id==='product-title'));
 assert.equal(page.blocks.find(b=>b.id==='text-7').text,'My custom description');
 assert.equal(page.blocks.find(b=>b.id==='button-projects').href,'/?page=projects');
 page.blocks=page.blocks.filter(b=>b.id!=='button-projects');assert.deepEqual(organizeSite(result),result);
});
test('scroll hands remaining distance back to the page at both rail ends',()=>{assert.deepEqual(splitScroll(950,1000,100),{next:1000,remaining:50});assert.deepEqual(splitScroll(20,1000,-80),{next:0,remaining:-60});assert.deepEqual(splitScroll(1000,1000,90),{next:1000,remaining:90});assert.deepEqual(splitScroll(0,1000,-90),{next:0,remaining:-90});});
test('page migration is idempotent, separates workspaces and preserves custom blocks',()=>{const input={header:{links:[]},pages:[{id:'home',parent:'',blocks:[{id:'home'},{id:'archive'},{id:'custom',text:'keep'}]},{id:'workstation',parent:'home',blocks:[]}]};const p=[{id:'sample',name:{zh:'示例'}}];const a=organizeSite(input,p);assert(!a.pages.some(p=>p.id==='workstation'));assert.equal(a.pages.find(p=>p.id==='ws-index').parent,'');assert.equal(a.pages.find(p=>p.id==='ws-tools-format-tool').parent,'ws-studio');assert.equal(a.pages.find(p=>p.id==='project-sample').parent,'projects');assert.equal(a.pages.find(p=>p.id==='projects').parent,'home');assert(a.pages.find(p=>p.id==='home').blocks.some(b=>b.text==='keep'));assert.deepEqual(organizeSite(a,p),a);assert.equal(input.pages.length,2);});

test('gateway migration inserts once and preserves removal after migration',()=>{const a=organizeSite({layoutVersion:3,header:{links:[]},pages:[{id:'home',parent:'',blocks:[{id:'work'},{id:'about'}]}]});assert.deepEqual(a.pages[0].blocks.map(b=>b.id),['work','aigc-guide','projects-guide','workstation-guide','about','contact']);a.pages[0].blocks=a.pages[0].blocks.filter(b=>b.id!=='projects-guide');assert.deepEqual(organizeSite(a),a);});

test('toolbox upgrade preserves operator edits and respects a subsequent page deletion',()=>{
 const initial={layoutVersion:6,header:{links:[]},pages:[{id:'ws-studio',blocks:[{id:'lab-media-name',title:'我的音频工具'}]}]};
 const upgraded=organizeSite(initial);
 assert.equal(upgraded.pages.find(p=>p.id==='ws-studio').blocks.find(b=>b.id==='lab-media-name').title,'我的音频工具');
 for(const id of ['document','media','pdf','image','downloads','network'])assert.equal(upgraded.pages.find(p=>p.id==='ws-tools-'+id).parent,'ws-studio');
 upgraded.pages=upgraded.pages.filter(p=>p.id!=='ws-tools-pdf');
 assert.deepEqual(organizeSite(upgraded),upgraded);
});
