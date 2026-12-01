# Implementation contract

Node >=22 service with zero runtime dependencies and native browser ES modules. The backend listens on loopback. In production the existing reverse proxy serves visitor pages under /kuzpscv/ and /workstation/. Home owns authenticated editing and forwards private requests over loopback.

## Data
`data/portfolio.seed.json` is versioned curated seed. `local-data/portfolio.json` is ignored persistent runtime override. `data/repositories.json` is metadata inventory. `local-data/uploads/` and `local-data/backups/` ignored. Never overwrite runtime edits on launch or GitHub sync.

Portfolio object: `{schemaVersion:1, revision:0, profile:{name:string, role:{zh,en}, headline:{zh,en}, intro:{zh,en}, availability:{zh,en}, github:string}, copy:{[key]:{zh,en}}, projects:Project[]}`. Additional keys allowed. All display text strings rendered as text, no HTML interpolation.

Project: `{id:slug, name:{zh,en}, tagline:{zh,en}, summary:{zh,en}, role:{zh,en}, problem:{zh,en}, solution:{zh,en}, outcome:{zh,en}, status:{zh,en}, categories:string[], tech:string[], github:string, featured:boolean, visible:boolean, delivered:boolean, evidence:{zh,en}, media:Media[]}`. Categories allowed: `ai, agent, rag, enterprise, management, software, algorithm`. Verified tags only; delivered only with evidence. Null/unverified numbers must not become achievements. Source inventory count separate from showcased projects and delivered count. Media: `{id:string,type:'image'|'video',url:'/media/<uuid>.<ext>',title:{zh,en},chapters:[{time:number,title:{zh,en}}]}`. Chapters nonnegative finite seconds, sorted in UI.

## HTTP
- GET /api/portfolio returns a published projection. A hidden ancestor closes its descendants. Source URLs require a public match in the GitHub inventory. The projection excludes historical workstation records, hidden copy, unregistered workstations and editor metadata.
- GET /api/portfolio?scope=workstation&page=ws-index returns `{site:{publicView:true,header,pages}}` after the same publication checks. With no page argument the current page is `ws-index`. Each published workstation route has its ID, name, parent and path. Only the requested public workstation page carries its complete block list and optional page-specific header. Other pages receive the directory’s published button IDs, URLs, labels, and button visibility for links between tools, plus the directory’s configured card exclusions. A published `projects` page contributes its ID for the homepage link. Headers include their validated workstation links. An unknown or unpublished page receives no blocks of its own. This response is a read-only visitor view. Existing portfolio readers and authenticated Home previews keep their original contracts.
- GET /api/repositories returns the inventory timestamp, aggregate total, and confirmed public repository names and URLs.
- Authenticated Home uses GET /api/editor/portfolio and /api/editor/repositories for full editable records. GET /api/editor/preview?page=ID returns a registered template with a base for its assets, including eligible hidden pages. GET/HEAD /api/editor/media/<file> reads unpublished draft files and supports ranges. These routes and /api/analytics require the local X-CSRF-Token and stay outside the public proxy allowlist.
- GET /api/session -> `{token:string}` (local session capability). All mutations require `X-CSRF-Token` and same-origin check; reject foreign Origin and unexpected Host.
- PUT /api/portfolio -> whole editor draft including current revision; rejects a published projection, validates schema, optimistic revision conflict 409; atomic write with previous backup; returns updated portfolio.
- POST /api/upload with raw body, X-Filename URL-encoded original filename, Content-Type; stream max 250 MiB, whitelist jpg/png/webp/gif/mp4/webm/mov and magic validation; returns `{id,type,url,title:{zh,en},chapters:[]}`. Uploaded files not added to project until portfolio save.
- GET/HEAD /media/<file> -> published media referenced by an eligible profile, block or project with HTTP single Range support. Unreferenced and hidden-only media return 404.
- POST /api/github/sync -> reads through gh CLI (existing auth) or public GitHub API; updates metadata inventory and README generated markers only, no fabricated case studies or runtime data overwrite; returns inventory. GitHub read only (no push from backend).
- GET /api/health -> `{ok:true,app:'kuz-pscv'}`.
- GET/HEAD / and /index.html serve public HTML from the same published content. Use ?page=ID, ?lang=en or ?format=text. Public ?preview never grants private access.
- Workstation HTML must be in the current 35-page registry and published. Supporting static files use an explicit allowlist. Retired personal pages, runtime data files and debugging pages return 404.

The shared public projection lives in frontend/published-view.js. The CMS uses publishedSite(site, projects, {includeHidden:true}) for eligible editable IDs and publishedPortfolio(draft, inventory) for preview content. The public frontend never receives the original inventory or saved historical records.

README repository table markers `<!-- REPOSITORIES:START -->` and `<!-- REPOSITORIES:END -->`. Sync lists all repos and visibility; private links need viewer permission. Public repository contains only curated summaries/metadata, never private source or customer data.

Validation source is frontend/schema.js shared by the browser editor and backend/schema.mjs re-export. Initial delivered=true means a documented deployment, not customer acceptance; use the accurate label in UI.
