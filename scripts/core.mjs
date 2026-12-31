export const ID = "ai-campaign-assistant";
export const ARCHIVE = "aca.archive.v1", DRAFT = "aca.draft.v1";
export const MAX_FILE = 32 * 1024 * 1024;
export const list = c => Array.isArray(c) ? c : Array.from(c?.values?.() ?? []);
export function requireGM(g = globalThis.game) {
  if (!g?.user?.isGM) throw new Error("Game Master access required.");
}
export const fid = f => typeof f === "string" ? f : f?.id ?? f?._id ?? null;
const byName = (a,b) => a.name.localeCompare(b.name, undefined,{numeric:true});
export function folderPath(id, folders) {
  const map = new Map(folders.map(f=>[f.id,f])), path=[], seen=new Set();
  while(id && map.has(id) && !seen.has(id)) {
    seen.add(id); const f=map.get(id); path.unshift(f.name); id=f.parent;
  }
  return path;
}
export function selectWorld(journals, folders, selection) {
  const chosen = new Set(selection.folderIds ?? []), ids=new Set(selection.journalIds ?? []);
  if (selection.recursive !== false) {
    let again=true;
    while(again) { again=false; for(const f of folders) if(chosen.has(f.parent)&&!chosen.has(f.id)){chosen.add(f.id);again=true;} }
  }
  return journals.filter(j=>ids.has(j.id)||chosen.has(fid(j.folder))||(selection.unfiled && !fid(j.folder)));
}
export function catalog(g) {
  requireGM(g);
  const folders=list(g.folders).filter(f=>f.type==="JournalEntry").map(f=>({id:f.id,name:f.name,parent:fid(f.folder),sort:f.sort??0})).sort(byName);
  const journals=list(g.journal).map(j=>({id:j.id,name:j.name,folder:fid(j.folder),count:list(j.pages).length})).sort(byName);
  const packs=list(g.packs).filter(p=>p.documentName==="JournalEntry").map(p=>({id:p.collection,name:p.title??p.metadata?.label??p.collection})).sort(byName);
  return {folders,journals,packs};
}
// Only reference strings, never fetch/expand linked documents.
export function safePath(s, {imageOnly=false}={}) {
  if(typeof s!=="string"||s.length>2048||!s||/[\x00-\x1f\\?#]/.test(s)||s.startsWith("/")||s.includes(":")) return false;
  let decoded=s;
  try { decoded=decodeURIComponent(s); } catch {return false;}
  if(/[\x00-\x1f\\?#:]/.test(decoded)||decoded.startsWith("/")||decoded.split("/").some(x=>!x||x==="."||x==="..")||/%[0-9a-f]{2}/i.test(decoded)) return false;
  return !imageOnly || /\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(decoded);
}
export const isUUID = s => typeof s==="string" && /^(?:(?:JournalEntry|Actor|Item|Scene|RollTable)\.[A-Za-z0-9_-]+(?:\.JournalEntryPage\.[A-Za-z0-9_-]+)?|Compendium\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.(?:JournalEntry|Actor|Item|Scene|RollTable)\.[A-Za-z0-9_-]+(?:\.JournalEntryPage\.[A-Za-z0-9_-]+)?)$/.test(s);
export function references(text, src, dom=globalThis.document) {
  const assets=new Set(), uuids=new Set();
  if(typeof src==="string"&&src) assets.add(src);
  const markup=String(text??"");
  for(const m of markup.matchAll(/@UUID\[([^\]]+)\]/g)) uuids.add(m[1]);
  if(dom) {
    const t=dom.createElement("template"); t.innerHTML=markup;
    for(const e of t.content.querySelectorAll("img[src],video[src],audio[src],source[src],iframe[src],a[href], [data-uuid]")) {
      const a=e.getAttribute("src")||e.getAttribute("href");
      if(a && (e.tagName!=="A"||/\.(png|jpe?g|webp|gif|avif|pdf|mp4|ogg|mp3|webm)(?:$|[?#])/i.test(a))) assets.add(a);
      if(e.dataset.uuid) uuids.add(e.dataset.uuid);
    }
  }
  return {assets:[...assets],uuids:[...uuids]};
}
const textFields = t => ({content:typeof t?.content==="string"?t.content:"",markdown:typeof t?.markdown==="string"?t.markdown:"",format:t?.format??1});
const defaultOwnership = d => Number(d?.ownership?.default??-1);
// Conservative audience labels; entire export is always GM-private.
const visibility = (doc, parent=null, pack=false) => pack||defaultOwnership(doc)<2 && (defaultOwnership(doc)!==-1||!parent||defaultOwnership(parent)<2) ? "GM/restricted or unknown" : "potentially player-visible; review required";
function record(j, source, folders, dom) {
  const d=j.toObject(), pages=list(j.pages).sort((a,b)=>(a.sort??0)-(b.sort??0)).map(p=>{
    const q=p.toObject(), text=textFields(q.text), refs=references(text.content,q.src,dom);
    if(text.markdown) {
      const m=references(text.markdown,null,dom); refs.assets.push(...m.assets);refs.uuids.push(...m.uuids);
      for(const x of text.markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) refs.assets.push(x[1]);
    }
    return {id:p.id,uuid:p.uuid,name:p.name,type:p.type,sort:q.sort??0,title:q.title??{},src:q.src??null,
      text,image:q.image??{},video:q.video??{},pdf:q.pdf??{},defaultOwnership:defaultOwnership(q),
      visibility:visibility(q,d,source.kind==="compendium"),references:{assets:[...new Set(refs.assets)],uuids:[...new Set(refs.uuids)]}};
  });
  return {id:j.id,uuid:j.uuid,name:j.name,source,folderId:fid(j.folder),folderPath:folderPath(fid(j.folder),folders),sort:d.sort??0,
    defaultOwnership:defaultOwnership(d),visibility:visibility(d,null,source.kind==="compendium"),modifiedTime:d._stats?.modifiedTime??null,pages};
}
export async function archive(g,selection,dom=globalThis.document) {
  requireGM(g);
  const c=catalog(g), selected=selectWorld(list(g.journal),c.folders,selection), records=[];
  for(const j of selected) records.push(record(j,{kind:"world"},c.folders,dom));
  const allowed=new Map(c.packs.map(p=>[p.id,p]));
  for(const id of new Set(selection.packIds??[])) {
    requireGM(g); if(!allowed.has(id)) throw new Error("Unknown or non-journal compendium: "+id);
    const p=g.packs.get(id), docs=await p.getDocuments();
    const folders=list(p.folders).map(f=>({id:f.id,name:f.name,parent:fid(f.folder)}));
    for(const j of docs) records.push(record(j,{kind:"compendium",pack:id,label:allowed.get(id).name},folders,dom));
  }
  requireGM(g);
  if(!records.length) throw new Error("Select at least one non-empty journal or compendium.");
  records.sort((a,b)=>a.source.kind.localeCompare(b.source.kind)||a.folderPath.join("/").localeCompare(b.folderPath.join("/"))||a.sort-b.sort||byName(a,b));
  const assets=new Map(), links=new Map();
  for(const j of records) for(const p of j.pages) {
    for(const path of p.references.assets) {
      if(!assets.has(path)) assets.set(path,{path,localImage:safePath(path,{imageOnly:true}),pages:[]});
      assets.get(path).pages.push(p.uuid);
    }
    for(const uuid of p.references.uuids) {
      if(!links.has(uuid)) links.set(uuid,{uuid,pages:[]});links.get(uuid).pages.push(p.uuid);
    }
  }
  const folderIds=new Set(), byId=new Map(c.folders.map(f=>[f.id,f]));
  for(const j of records.filter(x=>x.source.kind==="world")){let id=j.folderId;while(id&&byId.has(id)&&!folderIds.has(id)){folderIds.add(id);id=byId.get(id).parent;}}
  const includedFolders=c.folders.filter(f=>folderIds.has(f.id));
  return {schema:ARCHIVE,classification:"GM PRIVATE — review before sharing",createdAt:new Date().toISOString(),world:{id:g.world?.id,title:g.world?.title,system:g.system?.id,core:g.version},selection:{...selection},folders:includedFolders,journals:records,assets:[...assets.values()],links:[...links.values()]};
}
export const encode = data => JSON.stringify(data,null,2);
export const bytes = s => new TextEncoder().encode(s).length;
export function slug(s) {return String(s).normalize("NFKD").replace(/[^A-Za-z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80)||"world";}
const allowedTags=new Set("p h1 h2 h3 h4 h5 h6 div section article aside blockquote strong b em i u s span br hr ul ol li dl dt dd table caption thead tbody tfoot tr th td figure figcaption img a pre code details summary".split(" "));
const drop=new Set("script style iframe object embed svg math form input button select textarea video audio source link meta base noscript template".split(" "));
const classes=new Set(["aca-readaloud","aca-gm-note","aca-lore","aca-encounter","aca-art","aca-table","secret"]);
export function sanitize(html,dom=globalThis.document,{images=true}={}) {
  if(!dom) throw new Error("Browser DOM required");
  const t=dom.createElement("template");t.innerHTML=String(html??"");
  // Native Foundry reveal/hide controls select section.secret[id]. Never trust imported IDs.
  const nonce=Array.from(globalThis.crypto.getRandomValues(new Uint8Array(8)), b=>b.toString(16).padStart(2,"0")).join("");
  let secretNumber=0;
  function clean(node,parent) {
    if(node.nodeType===3){parent.append(parent.ownerDocument.createTextNode(node.textContent));return;}
    if(node.nodeType!==1)return;
    const tag=node.localName.toLowerCase();
    if(drop.has(tag)||node.namespaceURI!=="http://www.w3.org/1999/xhtml")return;
    if(tag==="img" && (!images || !safePath(node.getAttribute("src"),{imageOnly:true}))) {
      parent.append(parent.ownerDocument.createTextNode("[Image: "+(node.getAttribute("alt")||node.getAttribute("src")||"omitted")+"]"));return;
    }
    if(!allowedTags.has(tag)){for(const c of node.childNodes) clean(c,parent);return;}
    // Use inert template content so imported imagery is not loaded on preview.
    const e=parent.ownerDocument.createElement(tag);
    const selected=(node.getAttribute("class")??"").split(/\s+/).filter(x=>classes.has(x));
    if(selected.length)e.className=selected.join(" ");
    if(tag==="section" && selected.includes("secret"))e.id="secret-"+nonce+"-"+(++secretNumber);
    if(tag==="img"){e.setAttribute("src",node.getAttribute("src"));e.alt=node.getAttribute("alt")||"";}
    if(tag==="td"||tag==="th")for(const a of ["colspan","rowspan"]){const v=Number(node.getAttribute(a));if(v>0&&v<=20&&Number.isInteger(v))e.setAttribute(a,String(v));}
    // Preserve only Foundry document UUID links; no executable link handlers or external URLs.
    if(tag==="a"){const u=node.getAttribute("data-uuid");if(isUUID(u)){parent.append(parent.ownerDocument.createTextNode("@UUID["+u+"]{"+node.textContent.replace(/[{}\[\]]/g,"")+"}"));return;}}
    for(const c of node.childNodes)clean(c,e);
    parent.append(e);
  }
  const out=dom.createElement("template");
  for(const c of t.content.childNodes)clean(c,out.content);
  // Block unsupported document enrichers for macros / embeds, including nested markup.
  return out.innerHTML.replace(/@UUID\[([^\]]+)\]/g,(m,u)=>isUUID(u)?m:m.replace("@","＠")).replace(/@(Macro|Embed|Compendium|Playlist|JournalEntry|Actor|Item|Scene|RollTable)\[/gi,"＠$1[").replace(/\[\[/g,"［[");
}
function name(v,label){if(typeof v!=="string"||!v.trim()||v.length>200)throw new Error("Invalid "+label);return v.trim();}
export function validateDraft(input,dom=globalThis.document) {
  if(input?.schema!==DRAFT||!Array.isArray(input.journals)||input.journals.length<1||input.journals.length>100)throw new Error("Expected aca.draft.v1 with 1–100 journals.");
  let pageCount=0,removed=0;
  const journals=input.journals.map(j=>{
    const n=name(j.name,"journal name");
    if(!Array.isArray(j.pages)||!j.pages.length)throw new Error("Journal must contain pages: "+n);
    const pages=j.pages.map(p=>{
      if(++pageCount>1000)throw new Error("Too many pages (maximum 1000).");
      const pn=name(p.name,"page name"), audience=p.audience==="player-draft"?"player-draft":"gm";
      if(p.type==="image"){
        if(!safePath(p.src,{imageOnly:true}))throw new Error("Invalid local image path in "+pn);
        return {name:pn,type:"image",src:p.src,audience,caption:String(p.caption??"").slice(0,1000)};
      }
      if(p.type!=="text"||typeof p.html!=="string"||p.html.length>500000)throw new Error("Invalid text page: "+pn);
      const html=sanitize(p.html,dom);if(html!==p.html)removed++;
      return {name:pn,type:"text",html,audience};
    });
    return {name:n,pages};
  });
  return {title:name(input.title??"Campaign Draft","draft title"),journals,pageCount,normalizedPages:removed};
}
export function draftDocuments(validated,folderId,{showTitles=false}={}) {
  return validated.journals.map(j=>({name:j.name,folder:folderId,ownership:{default:0},
    pages:j.pages.map((p,i)=>({name:p.name,type:p.type,sort:(i+1)*100000,title:{show:showTitles===true,level:1},ownership:{default:0},...(p.type==="text"?{text:{format:1,content:p.html}}:{src:p.src,image:{caption:p.caption}})}))}));
}
