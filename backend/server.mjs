import {updateWorkstationStory} from './workstation-story.mjs';
import {publicDocument} from './public-document.mjs';
import {isIP,BlockList} from 'node:net';
import {CONTACT_DEFAULTS} from './contact-defaults.mjs';
import {JOURNEY_TOPICS} from '../frontend/engineering-content.js';
import {organizeSite} from '../frontend/page-structure.js';
import {publishedPortfolio,publishedSite} from '../frontend/published-view.js';
import {isWorkstationAsset,isPortfolioAsset,workstationRoutes,referencesMedia,workstationDocument} from './public-files.mjs';
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile, rename, stat, open, unlink, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { HttpError, validatePortfolio, mediaNamePattern } from './schema.mjs';
import { syncGithub } from '../scripts/sync-github.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_UPLOAD = 250 * 1024 * 1024;
const TYPES = { '.wasm':'application/wasm', '.json': 'application/json; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.woff2': 'font/woff2' };
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
async function atomicJson(file, value) {
  const temp = `${file}.${randomUUID()}.tmp`;
  try { await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' }); await rename(temp, file); }
  catch (error) { await unlink(temp).catch(() => {}); throw error; }
}
// Private/link-local addresses must never be submitted to a public geolocation service.
const privateRanges=new BlockList();
for(const [address,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.168.0.0',16],['224.0.0.0',4],['240.0.0.0',4]])privateRanges.addSubnet(address,prefix,'ipv4');
for(const [address,prefix] of [['::',96],['fc00::',7],['fe80::',10],['ff00::',8],['2001:db8::',32]])privateRanges.addSubnet(address,prefix,'ipv6');
function networkSelf(req){
 const peer=(req.socket.remoteAddress||'').replace(/^::ffff:/i,'');
 const proxy=peer==='127.0.0.1'||peer==='::1';
 const ip=(proxy&&isIP(req.headers['x-real-ip']||'')?req.headers['x-real-ip']:peer).replace(/^::ffff:/i,'');
 const version=isIP(ip);
 return {ip:version?ip:null,public:Boolean(version)&&!privateRanges.check(ip,version===6?'ipv6':'ipv4')};
}
function contentPolicy(pathname,preview=false){
  let policy="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'";
  if(pathname.startsWith('/workstation/'))policy="default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'";
  if(pathname==='/workstation/tools/images-pdf.html'||pathname==='/workstation/tools/contact-sheet.html')
    policy=policy.replace("img-src 'self' data:", "img-src 'self' data: blob:");
  if(pathname==='/workstation/tools/media-worker.js')policy="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
  if(pathname==='/workstation/tools/network.html')policy="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://ipwho.is https://api.iplocation.net; object-src 'none'; base-uri 'self'; frame-ancestors 'self'";

  return preview?policy.replace(/base-uri '[^']+'/, "base-uri 'self'"):policy;
}
function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); }
async function requestJson(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Expected application/json');
  if (Number(req.headers['content-length']) > 2 * 1024 * 1024) throw new HttpError(413, 'Content exceeds 2 MiB');
  let size = 0; const chunks = [];
  for await (const chunk of req) { size += chunk.length; if (size > 2 * 1024 * 1024) throw new HttpError(413, 'Content exceeds 2 MiB'); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
}
function checkSignature(bytes, ext) {
  if (ext === '.png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (ext === '.jpg' || ext === '.jpeg') return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (ext === '.gif') return ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString());
  if (ext === '.webp') return bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
  if (ext === '.webm') return bytes.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]));
  if (ext === '.mp4' || ext === '.mov') return bytes.length >= 12 && bytes.subarray(4, 8).toString() === 'ftyp';
  return false;
}
async function upload(req, dir) {
  let original;
  try { original = decodeURIComponent(req.headers['x-filename'] || ''); } catch { throw new HttpError(400, 'Invalid filename encoding'); }
  const ext = path.extname(original).toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.webm', '.mov'].includes(ext)) throw new HttpError(400, 'Supported: JPG, PNG, WebP, GIF, MP4, WebM, MOV');
  if (Number(req.headers['content-length']) > MAX_UPLOAD) throw new HttpError(413, 'Upload exceeds 250 MiB');
  const id = randomUUID(); const file = `${id}${ext}`; const temp = path.join(dir, `${id}.tmp`);
  const handle = await open(temp, 'wx'); let size = 0; let signature = Buffer.alloc(0);
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_UPLOAD) throw new HttpError(413, 'Upload exceeds 250 MiB');
      if (signature.length < 32) signature = Buffer.concat([signature, chunk.subarray(0, 32 - signature.length)]);
      await handle.writeFile(chunk);
    }
    if (!checkSignature(signature, ext)) throw new HttpError(400, 'File contents do not match the supported media format');
    await handle.close(); await rename(temp, path.join(dir, file));
  } catch (error) { await handle.close().catch(() => {}); await unlink(temp).catch(() => {}); throw error; }
  const title = path.basename(original, ext).slice(0, 200);
  return { id, type: ['.mp4', '.webm', '.mov'].includes(ext) ? 'video' : 'image', url: `/media/${file}`, title: { zh: title, en: title }, chapters: [] };
}
async function sendFile(req, res, file, media = false) {
  let info;
  try { info = await stat(file); } catch (error) { if (error.code === 'ENOENT') throw new HttpError(404, 'File not found'); throw error; }
  if (!info.isFile()) throw new HttpError(404, 'File not found');
  const headers = { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': info.size, 'Cache-Control': media ? 'private, no-store' : 'no-cache' };
  if(!media && path.basename(path.dirname(file))==='vendor'){
    const tag='W/"'+info.size.toString(16)+'-'+Math.trunc(info.mtimeMs).toString(16)+'"';
    headers.ETag=tag;
    if(req.headers['if-none-match']?.split(',').some(value=>value.trim()===tag)){
      res.writeHead(304,{'ETag':tag,'Cache-Control':'no-cache'});res.end();return;
    }
  }
  let start = 0; let end = info.size - 1; let status = 200;
  if (media) headers['Accept-Ranges'] = 'bytes';
  if (media && req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    let invalid = !match || (!match[1] && !match[2]) || info.size === 0;
    if (!invalid) {
      if (!match[1]) { const suffix = Number(match[2]); invalid = !Number.isSafeInteger(suffix) || suffix < 1; start = Math.max(0, info.size - suffix); }
      else { start = Number(match[1]); end = match[2] ? Math.min(Number(match[2]), info.size - 1) : info.size - 1; }
      invalid ||= !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= info.size;
    }
    if (invalid) { res.writeHead(416, { 'Content-Range': `bytes */${info.size}` }); res.end(); return; }
    status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`; headers['Content-Length'] = end - start + 1;
  }
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || info.size === 0) { res.end(); return; }
  const stream = createReadStream(file, { start, end }); stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); stream.pipe(res);
}

// The browser already has the complete workstation registry. Other tool pages
// contribute destinations, while only the requested template renders CMS blocks.
function workstationConfig(site,currentId) {
  function header(source) {
    const {visible,autoHide,brand,logo,workstationLinks}=source;
    return {visible,autoHide,brand,logo,workstationLinks};
  }
  const pages=[];
  for(const page of site.pages) {
    if(!page.legacy || workstationRoutes.get(page.legacy)!==page.id) {
      // The homepage has a separate projects button. Navigation links, including
      // deep links into other pages, were already checked by publishedSite.
      if(page.id==='projects')pages.push({id:'projects'});
      continue;
    }
    const {id,name,parent,legacy}=page;
    const item={id,name,parent,legacy};
    if(id===currentId) {
      item.blocks=page.blocks;
      if(page.header)item.header=header(page.header);
    }
    if(id==='ws-studio') {
      if(page.hiddenTools)item.hiddenTools=page.hiddenTools;
      if(id!==currentId) {
        item.blocks=page.blocks.filter(b=>b.id.startsWith('button-')).map(({id,href,buttonHidden,buttonLabel})=>
          ({id,href,buttonHidden,buttonLabel}));
      }
    }
    pages.push(item);
  }
  return {site:{publicView:true,header:header(site.header),pages}};
}

export async function createApp({ root = projectRoot, dataDir = path.join(root, 'local-data'), sync = syncGithub, workstationRoot=path.resolve(process.env.WORKSTATION_ROOT||path.join(projectRoot,'../Personal-Workstation/project')) } = {}) {
  const uploads = path.join(dataDir, 'uploads'); const backups = path.join(dataDir, 'backups'); const runtime = path.join(dataDir, 'portfolio.json');
  await Promise.all([mkdir(uploads, { recursive: true }), mkdir(backups, { recursive: true })]);
  const token = randomBytes(32).toString('hex'); let queue = Promise.resolve(); let syncInProgress = false; const visits=new Map();
  const seed=await readJson(path.join(root,'data','portfolio.seed.json'));
  const workstationStory=seed.projects.find(p=>p.id==='personal-workstation');
  const current = async () => {
    let value;try { value=await readJson(runtime); } catch(error){if(error.code!=='ENOENT')throw error;value=structuredClone(seed);}
    // Only hydrate absent configuration; never erase an explicitly saved contact/media choice.
    value.site??={header:{visible:true,autoHide:true,brand:'KUZ',links:[]},pages:[{id:'home',name:'个人品宣',parent:'',blocks:['home','manifest','numbers','expertise','work','about'].map(id=>({id,title:'',text:'',image:'',hidden:false}))}]};
    if(!value.site.contact){value.site.contact=structuredClone(CONTACT_DEFAULTS);try{await access(path.join(uploads,CONTACT_DEFAULTS.qr.slice(7)));}catch(error){if(error.code!=='ENOENT')throw error;value.site.contact.qr='';}}
    updateWorkstationStory(value.projects,workstationStory);
    value.site=organizeSite(value.site,value.projects);
    return value;
  };
  const inventory=async()=>{
    try{return await readJson(path.join(dataDir,'repositories.json'));}
    catch(error){if(error.code!=='ENOENT')throw error;try{return await readJson(path.join(root,'data','repositories.json'));}
      catch(seedError){if(seedError.code!=='ENOENT')throw seedError;return {repositories:[]};}}
  };
  const publicSite=async()=>{
    const full=await current();
    return publishedSite(full.site,full.projects);
  };
  const published=async()=>{
    const [full,repos]=await Promise.all([current(),inventory()]);
    return publishedPortfolio(full,repos);
  };
  const serialize = fn => { const operation = queue.then(fn); queue = operation.catch(() => {}); return operation; };
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Content-Security-Policy',contentPolicy('/'));
    try {
      const port = server.address()?.port;
      const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
      if (!allowedHosts.has(req.headers.host)) throw new HttpError(403, 'Unexpected Host');
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) throw new HttpError(403, 'Cross-origin requests are not allowed');
      if (req.headers['sec-fetch-site'] === 'cross-site' && !(req.method === 'GET' && req.headers['sec-fetch-mode'] === 'navigate' && !new URL(req.url, 'http://localhost').pathname.startsWith('/api/'))) throw new HttpError(403, 'Cross-site requests are not allowed');
      const url = new URL(req.url, `http://${req.headers.host}`); let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { throw new HttpError(400, 'Invalid URL encoding'); }
      if (!['GET','HEAD'].includes(req.method) || pathname.startsWith('/api/editor/') || pathname==='/api/analytics') {
        const supplied = Buffer.from(req.headers['x-csrf-token'] || ''); const expected = Buffer.from(token);
        if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw new HttpError(403, 'A local editor session is required');
      }
      res.setHeader('Content-Security-Policy',contentPolicy(pathname));
      if(req.method==='GET' && pathname==='/api/network-self')return json(res,200,networkSelf(req));
      if (req.method === 'GET' && pathname === '/api/health') return json(res, 200, { ok: true, app: 'kuz-pscv' });
      if (req.method === 'GET' && pathname === '/api/analytics') return json(res,200,await readJson(path.join(dataDir,'analytics.json')).catch(e=>{if(e.code==='ENOENT')return {startedAt:new Date().toISOString(),counts:{}};throw e;}));
      if (req.method === 'GET' && pathname === '/api/visit') {
        const page=url.searchParams.get('page')||'home';
        if(!/^[a-zA-Z0-9_-]{1,100}$/.test(page))throw new HttpError(400,'Invalid page');
        if(!(await publicSite()).pages.some(p=>p.id===page))throw new HttpError(404,'Page not found');
        const stage=url.searchParams.get('stage'),topic=url.searchParams.get('topic');
        if((stage!==null||topic!==null) && (!['view','demo','case','contact'].includes(stage)||!JOURNEY_TOPICS.includes(topic)))throw new HttpError(400,'Unknown interaction');
        const visitor=String(req.headers['x-real-ip']||req.socket.remoteAddress),visitKey=[visitor,page,stage,topic].join('|'),now=Date.now();
        if((visits.get(visitKey)||0)>now-30000)return json(res,200,{ok:true});
        if(visits.size>10000)for(const[k,v]of visits)if(v<now-30000)visits.delete(k);
        visits.set(visitKey,now);
        await serialize(async()=>{const f=path.join(dataDir,'analytics.json');const a=await readJson(f).catch(e=>{if(e.code==='ENOENT')return {startedAt:new Date().toISOString(),counts:{}};throw e;});const hour=new Date(Date.now()+8*3600000).toISOString().slice(0,13);const k=hour+'|'+page;if(stage){const event=[hour,page,topic,stage].join('|');a.events??={};a.events[event]=(a.events[event]||0)+1;}else{a.counts[k]=(a.counts[k]||0)+1;}await atomicJson(f,a);});
        return json(res,200,{ok:true});
      }
      if (req.method === 'GET' && pathname === '/api/session') return json(res, 200, { token });
      if(req.method==='GET'&&pathname==='/api/editor/preview'){
        const full=await current();
        const editable=publishedSite(full.site,full.projects,{includeHidden:true});
        const page=editable.pages.find(p=>p.id===url.searchParams.get('page'));
        if(!page)throw new HttpError(404,'Page not found');
        const filename=page.legacy?path.join(workstationRoot,page.legacy.slice('/workstation/'.length)):path.join(root,'frontend/index.html');
        let html=await readFile(filename,'utf8');
        if(!page.legacy)html=html.replace(/(href|src)="\/(?!\/)/g,'$1="/kuzpscv/');
        const directory=page.legacy?path.posix.dirname(page.legacy)+'/':'/kuzpscv/';
        html=html.replace(/<head>/i,'<head><base href="'+directory+'">');
        res.setHeader('Content-Security-Policy',contentPolicy(page.legacy||'/',true));
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex'});
        res.end(html);return;
      }
      if (req.method==='GET' && pathname==='/api/editor/portfolio')return json(res,200,await current());
      if (req.method==='GET' && pathname==='/api/editor/repositories')return json(res,200,await inventory());
      if(req.method==='GET' && pathname==='/api/portfolio') {
        if(url.searchParams.get('scope')==='workstation') {
          return json(res,200,workstationConfig(await publicSite(),url.searchParams.get('page') || 'ws-index'));
        }
        return json(res,200,await published());
      }
      if (req.method==='GET' && pathname==='/api/repositories') {
        const all=await inventory();
        const repositories=all.repositories.filter(r=>r.visibility?.toLowerCase()==='public').map(({name,url})=>({name,url,visibility:'public'}));
        return json(res,200,{fetchedAt:all.fetchedAt,total:all.repositories.length,repositories});
      }
      if (req.method === 'PUT' && pathname === '/api/portfolio') {
        const body = validatePortfolio(await requestJson(req));
        if(body.site?.publicView)throw new HttpError(400,'Load the complete editor document before saving');
        const saved = await serialize(async () => {
          const previous = await current(); if (body.revision !== previous.revision) throw new HttpError(409, 'Content changed in another editor. Reload before saving.');
          for (const project of body.projects) for (const media of project.media) {
            try { await access(path.join(uploads, media.url.slice(7))); } catch { throw new HttpError(400, `Media file missing: ${media.id}`); }
          }
          if(body.site){const files=[body.site.contact?.qr,body.site.header?.logo,...body.site.pages.flatMap(p=>[p.header?.logo,...p.blocks.flatMap(b=>[b.image,b.businessImage])])].filter(Boolean);for(const url of files){try{await access(path.join(uploads,url.slice(7)));}catch{throw new HttpError(400,'Site image file missing');}}}
          await atomicJson(path.join(backups, `portfolio-r${previous.revision}-${Date.now()}-${randomUUID()}.json`), previous);
          const next = { ...body, revision: previous.revision + 1 }; await atomicJson(runtime, next); return next;
        });
        return json(res, 200, saved);
      }
      if (req.method === 'POST' && pathname === '/api/upload') return json(res, 201, await upload(req, uploads));
      if (req.method === 'POST' && pathname === '/api/github/sync') {
        if (syncInProgress) throw new HttpError(409, 'GitHub sync is already running');
        syncInProgress = true;
        try { return json(res, 200, await sync({ root,runtimeDir:dataDir })); } finally { syncInProgress = false; }
      }
      if (['GET','HEAD'].includes(req.method) && (pathname.startsWith('/media/') || pathname.startsWith('/api/editor/media/'))) {
        const name=pathname.slice(pathname.lastIndexOf('/')+1);
        const privateRead=pathname==='/api/editor/media/'+name;
        if(!mediaNamePattern.test(name)||(!privateRead&&(pathname!=='/media/'+name||!referencesMedia(await published(),pathname))))throw new HttpError(404,'Media not found');
        return await sendFile(req,res,path.join(uploads,name),true);
      }
      if (['GET','HEAD'].includes(req.method) && pathname==='/robots.txt') {
        const rules=await readFile(path.join(root,'frontend','robots.txt'));
        res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-cache'});
        return res.end(req.method==='GET'?rules:undefined);
      }
      if (['GET','HEAD'].includes(req.method) && ['/', '/index.html'].includes(pathname)) {
        const data=await published();
        const id=url.searchParams.get('page')||'home';
        const page=data.site.pages.find(p=>p.id===(id==='workstation'?'ws-index':id));
        if(page?.legacy && url.searchParams.get('format')!=='text') {
          const query=new URLSearchParams();
          if(url.searchParams.get('lang')==='en')query.set('lang','en');
          if(url.searchParams.has('preview'))query.set('preview','1');
          res.writeHead(302,{Location:page.legacy+(query.size?'?'+query:'')});return res.end();
        }
        const template=await readFile(path.join(root,'frontend','index.html'),'utf8');
        const preview=url.searchParams.has('preview');
        const {html,plain,status}=publicDocument(template,data,page?.id||id,{lang:url.searchParams.get('lang')==='en'?'en':'zh',base:process.env.KUZ_PUBLIC_URL||'./'});
        if(preview||status===404)res.setHeader('X-Robots-Tag','noindex');
        const text=url.searchParams.get('format')==='text';
        const body=text?plain:html;
        res.writeHead(status,{'Content-Type':(text?'text/plain':'text/html')+'; charset=utf-8','Content-Length':Buffer.byteLength(body),'Cache-Control':'no-cache'});
        return res.end(req.method==='GET'?body:undefined);
      }

      if (['GET', 'HEAD'].includes(req.method) && !pathname.startsWith('/api/')) {
        if(pathname==='/workstation'){
          res.writeHead(308,{Location:'/workstation/'+url.search});return res.end();
        }
        if(pathname==='/workstation/')pathname='/workstation/index.html';
        const isWorkstation=pathname.startsWith('/workstation/');
        if(isWorkstation) {
          const route=workstationRoutes.get(pathname);
          if(route){
            const site=await publicSite();
            const page=site.pages.find(p=>p.id===route);
            if(!page)throw new HttpError(404,'Page not found');
            const file=path.join(workstationRoot,pathname.slice('/workstation/'.length));
            let source;
            try{source=await readFile(file,'utf8');}catch(error){if(error.code==='ENOENT')throw new HttpError(404,'File not found');throw error;}
            const body=workstationDocument(source,site,page);
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':Buffer.byteLength(body),'Cache-Control':'no-cache'});
            res.end(req.method==='HEAD'?undefined:body);return;
          }
          if(!isWorkstationAsset(pathname))throw new HttpError(404,'File not found');
        } else if(!isPortfolioAsset(pathname))throw new HttpError(404,'File not found');
        const frontend=isWorkstation?workstationRoot:path.join(root,'frontend');
        const file=path.join(frontend,pathname.slice(isWorkstation?'/workstation/'.length:1));
        if (!file.startsWith(`${frontend}${path.sep}`)) throw new HttpError(404, 'Not found');
        return await sendFile(req, res, file);
      }
      throw new HttpError(404, 'Route not found');
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      const status = error.status || 500;
      if (status === 500) console.error('Request failed:', error.message);
      json(res, status, { error: status === 500 ? 'Local server error. Check the terminal log.' : error.message });
    }
  });
  server.requestTimeout = 10 * 60 * 1000; server.headersTimeout = 30000;
  return server;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4318);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be 1..65535');
  const server = await createApp();
  server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Open http://127.0.0.1:${port} or choose PORT.` : error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`Kuz PSCV: http://127.0.0.1:${port}\nEditor: http://127.0.0.1:${port}/admin\nLocal files: ${path.join(projectRoot, 'local-data')}\nPress Ctrl+C to stop.`));
}
