import {ID,ARCHIVE,DRAFT,MAX_FILE,catalog,archive,encode,bytes,slug,folderPath,requireGM,safePath,sanitize,validateDraft,draftDocuments} from "./core.mjs";
let currentDialog=null;
const dom=document;
const el=(tag,txt,cls)=>{const x=dom.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x;};
const button=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;return b;};
function download(data,name,mime="application/json"){
  requireGM();
  const blob=data instanceof Blob?data:new Blob([data],{type:mime}), url=URL.createObjectURL(blob),a=el("a");
  a.href=url;a.download=name;dom.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function route(path){
  if(!safePath(path,{imageOnly:true}))throw new Error("Not a supported Foundry-relative raster image.");
  const encoded=path.split("/").map(p=>encodeURIComponent(decodeURIComponent(p))).join("/");
  const target=new URL(foundry.utils.getRoute(encoded),location.origin);
  if(target.origin!==location.origin) throw new Error("Cross-origin asset blocked.");
  return target.href;
}
async function downloadAsset(asset){
  requireGM();
  if(!asset.localImage)throw new Error("Not an eligible local image.");
  const response=await fetch(route(asset.path),{credentials:"same-origin",redirect:"error",cache:"no-store"});
  if(!response.ok) throw new Error("Image not available: HTTP "+response.status);
  if(!/^image\/(png|jpeg|webp|gif|avif|bmp)$/i.test(response.headers.get("content-type")?.split(";")[0]??""))throw new Error("Response was not a supported raster image.");
  if(Number(response.headers.get("content-length"))>MAX_FILE)throw new Error("Image exceeds 32 MiB.");
  if(!response.body)throw new Error("Streaming response unavailable.");
  const reader=response.body.getReader(),chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_FILE){await reader.cancel();throw new Error("Image exceeds 32 MiB.");}chunks.push(value);}
  download(new Blob(chunks,{type:response.headers.get("content-type")}),slug(asset.path.replace(/\.[^.]+$/,""))+"."+asset.path.split(".").pop().toLowerCase());
}
function checkRow(label,value,category,holder){
  const l=el("label",undefined,"aca-row"), cb=el("input");
  cb.type="checkbox";cb.value=value;cb.dataset.category=category;l.append(cb,el("span",label));holder.append(l);return cb;
}
function section(title,holder){
  const fs=el("fieldset"),leg=el("legend",title);fs.append(leg);holder.append(fs);return fs;
}
function selectValues(root,cat){return [...root.querySelectorAll('input[data-category="'+cat+'"]:checked')].map(x=>x.value);}
function printArchive(bundle,withImages){
  requireGM();
  const win=window.open("","_blank");if(!win)throw new Error("Allow pop-ups to open print preview.");
  win.opener=null;
  const d=win.document;d.title=bundle.world.title+" — GM archive";
  // Construct UI from explicit sanitized text only. No arbitrary iframes, external images or scripts.
  const style=d.createElement("style");
  style.textContent=`@page{size:letter;margin:0.8in 0.65in 0.75in 1in}body{font:11pt Georgia,serif;color:#292319;background:#f8f0dd;line-height:1.42}main{max-width:8in;margin:auto;padding:1rem}h1,h2,h3{color:#742c27}h1{border-bottom:2px solid #ad8849}h2,h3,h4{break-after:avoid}article{break-before:page}article:first-of-type{break-before:auto}figure,blockquote,aside,table{break-inside:avoid}img{max-width:100%;max-height:7in;object-fit:contain;display:block;margin:.4rem auto}table{border-collapse:collapse;width:100%}td,th{padding:4px;border-bottom:1px solid #a9a38b}tr:nth-child(even){background:#e1e7d6}.aca-gm-note,.secret{background:#e1e7d6;padding:.7rem}.aca-readaloud,.aca-lore{background:#eddfc7;padding:.7rem}nav{margin-bottom:2rem}a{color:#742c27}.notice{font:10pt sans-serif;background:#e3dbc8;padding:.5rem}button{padding:.5rem}@media print{button{display:none}body{background:white}main{padding:0}a{text-decoration:none;color:inherit}}`;
  d.head.append(style);
  const m=d.createElement("main"),h=d.createElement("h1");h.textContent=bundle.world.title+" — Journal Archive";m.append(h);
  const notice=d.createElement("p");notice.className="notice";notice.textContent="GM PRIVATE • Raw journal archive; review before sharing. Use browser Save as PDF. Not a professionally edited lore book.";m.append(notice);
  const print=d.createElement("button");print.textContent="Print / Save as PDF";print.onclick=()=>win.print();m.append(print);
  const nav=d.createElement("nav"),ol=d.createElement("ol");nav.append(ol);m.append(nav);
  bundle.journals.forEach((j,i)=>{
    const li=d.createElement("li"),a=d.createElement("a");a.textContent=j.name;a.href="#chapter-"+i;li.append(a);ol.append(li);
    const ar=d.createElement("article");ar.id="chapter-"+i;const hh=d.createElement("h1");hh.textContent=j.name;ar.append(hh);
    const meta=d.createElement("p");meta.textContent=[j.source.label,j.folderPath.join(" / "),j.visibility].filter(Boolean).join(" · ");meta.className="notice";ar.append(meta);
    for(const p of j.pages){
      const ph=d.createElement("h2");ph.textContent=p.name;ar.append(ph);
      if(p.type==="text"){
        const body=d.createElement("div"),t=d.createElement("template");
        t.innerHTML=sanitize(p.text.content,dom,{images:withImages});
        for(const im of t.content.querySelectorAll("img")){try{im.setAttribute("src",route(im.getAttribute("src")));}catch{im.remove();}}
        body.append(t.content);if(!p.text.content&&p.text.markdown)body.textContent=p.text.markdown;ar.append(body);
      }else if(p.type==="image"&&withImages&&safePath(p.src,{imageOnly:true})){
        const im=d.createElement("img");im.src=route(p.src);im.alt=p.name;ar.append(im);
      }else {const txt=d.createElement("p");txt.textContent="[Linked "+p.type+": "+(p.src??"no file")+"]";ar.append(txt);}
      if(p.image.caption){const cap=d.createElement("p");cap.textContent=p.image.caption;ar.append(cap);}
    }
    m.append(ar);
  });
  d.body.replaceChildren(m);
}
export function openAssistant(){
  requireGM();
  if(currentDialog?.open)return;
  const c=catalog(game),dlg=el("dialog",undefined,"aca-dialog");currentDialog=dlg;dom.body.append(dlg);
  const top=el("header"), title=el("h2","AI Campaign Assistant"), close=button("Close",()=>dlg.close());top.append(title,close);dlg.append(top);
  dlg.addEventListener("close",()=>{dlg.remove();if(currentDialog===dlg)currentDialog=null;});
  const note=el("p","GM PRIVATE · Nothing is uploaded automatically. Select only the campaign material you want to archive. All drafts remain private.","aca-notice");dlg.append(note);
  const tabs=el("div",undefined,"aca-tabs"),exportPane=el("section"),importPane=el("section");importPane.hidden=true;
  const t1=button("World Archivist",()=>{exportPane.hidden=false;importPane.hidden=true;t1.setAttribute("aria-pressed","true");t2.setAttribute("aria-pressed","false");});
  const t2=button("Journal Publisher",()=>{exportPane.hidden=true;importPane.hidden=false;t1.setAttribute("aria-pressed","false");t2.setAttribute("aria-pressed","true");});
  t1.setAttribute("aria-pressed","true");t2.setAttribute("aria-pressed","false");tabs.append(t1,t2);dlg.append(tabs,exportPane,importPane);
  const selector=el("div",undefined,"aca-selector");exportPane.append(selector);
  const f=section("World journal folders",selector),j=section("Individual world journals",selector),p=section("Journal compendiums",selector);
  for(const x of c.folders)checkRow(folderPath(x.id,c.folders).join(" / "),x.id,"folder",f);
  checkRow("Unfiled journals","yes","unfiled",f);
  const recursive=checkRow("Include descendants","yes","recursive",f);recursive.checked=true;
  for(const x of c.journals)checkRow([folderPath(x.folder,c.folders).join(" / "),x.name+" ("+x.count+" pages)"].filter(Boolean).join(" / "),x.id,"journal",j);
  for(const x of c.packs)checkRow(x.name+" ("+x.id+")",x.id,"pack",p);
  for(const pane of [f,j,p]){
    const q=el("input");q.type="search";q.placeholder="Filter this list";q.setAttribute("aria-label","Filter "+pane.querySelector("legend").textContent);
    pane.insertBefore(q,pane.children[1]??null);
    q.addEventListener("input",()=>{const needle=q.value.toLowerCase().trim();for(const row of pane.querySelectorAll(".aca-row")){const category=row.querySelector("input").dataset.category;row.hidden=!["unfiled","recursive"].includes(category)&&!row.textContent.toLowerCase().includes(needle);}});
  }
  const stat=el("p","Nothing selected.","aca-status"), report=el("div",undefined,"aca-report"), controls=el("div",undefined,"aca-buttons");exportPane.append(controls,stat,report);
  let bundle=null,encoded=null,busy=false;
  // Keep the URL alive through the reviewed export. A real link inside the
  // modal avoids synthetic clicks on the inert document behind showModal().
  let exportURL=null,exportBlob=null,exportName=null;
  const dl=el("a","Download reviewed JSON","aca-download");dl.hidden=true;
  const save=button("Save JSON as…",async()=>{
    if(!exportBlob||!exportName)return;
    requireGM();
    const blob=exportBlob,name=exportName;
    try{
      const handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:"Campaign archive JSON",accept:{"application/json":[".json"]}}]});
      const writable=await handle.createWritable();
      try{await writable.write(blob);await writable.close();}catch(error){try{await writable.abort();}catch{}throw error;}
      stat.textContent="Saved "+name+" locally. No data uploaded.";
    }catch(e){
      if(e.name!=="AbortError")stat.textContent="Save As unavailable: "+e.message+". Use Download reviewed JSON or right-click it and choose Save Link As.";
    }
  });save.hidden=true;
  const canSave=typeof window.showSaveFilePicker==="function";
  const releaseExport=()=>{
    dl.hidden=true;dl.removeAttribute("href");dl.removeAttribute("download");save.hidden=true;
    // Retain old URLs long enough for a browser download already in flight.
    if(exportURL){const old=exportURL;setTimeout(()=>URL.revokeObjectURL(old),600000);}
    exportURL=null;exportBlob=null;exportName=null;
  };
  dlg.addEventListener("close",releaseExport);
  dl.addEventListener("click",e=>{
    if(!exportURL||!game.user?.isGM){e.preventDefault();return;}
    stat.textContent="Download requested: "+exportName+". Check your browser downloads. If it fails, right-click the link and choose Save Link As"+(canSave?", or use Save JSON as…":"")+".";
  });
  const print=button("Print preview",()=>{try{if(bundle)printArchive(bundle,imageToggle.checked);}catch(e){stat.textContent=e.message;}});print.disabled=true;
  const imageToggle=checkRow("Load referenced local images in print preview","yes","printimages",exportPane);
  const preview=button("Prepare export preview",async()=>{
    if(busy)return;busy=true;preview.disabled=true;releaseExport();print.disabled=true;report.replaceChildren();stat.textContent="Reading only selected journals and packs…";
    const selected={folderIds:selectValues(selector,"folder"),journalIds:selectValues(selector,"journal"),packIds:selectValues(selector,"pack"),recursive:recursive.checked,unfiled:selectValues(selector,"unfiled").length>0};
    for(const x of selector.querySelectorAll("input"))x.disabled=true;
    try{
      bundle=await archive(game,selected);encoded=encode(bundle);const size=bytes(encoded);
      if(size>MAX_FILE)throw new Error("Archive exceeds 32 MiB; select fewer sources.");
      const count=bundle.journals.reduce((n,j)=>n+j.pages.length,0);
      stat.textContent=bundle.journals.length+" journals · "+count+" pages · "+bundle.assets.length+" referenced assets · "+(size/1024).toFixed(1)+" KiB JSON. Review before download.";
      const listBox=el("ul");for(const jr of bundle.journals){listBox.append(el("li",jr.name+" — "+jr.pages.length+" pages ("+(jr.source.label??"world")+")"));}report.append(listBox);
      if(bundle.assets.length){const details=el("details"),sum=el("summary","Optional referenced asset downloads");details.append(sum,el("p","Only individual raster image files you explicitly select are fetched. No automatic export."));for(const a of bundle.assets){
        const row=el("div",undefined,"aca-asset");row.append(el("span",a.path));
        if(a.localImage)row.append(button("Download",async(e)=>{const btn=e.currentTarget;btn.disabled=true;try{await downloadAsset(a);}catch(err){stat.textContent=err.message;}finally{btn.disabled=false;}}));details.append(row);
      }report.append(details);}
      exportName=slug(bundle.world.id)+"-aca-"+bundle.createdAt.slice(0,10)+".json";
      exportBlob=new Blob([encoded],{type:"application/json"});
      exportURL=URL.createObjectURL(exportBlob);
      dl.href=exportURL;dl.download=exportName;dl.hidden=false;save.hidden=!canSave;print.disabled=false;
    }catch(e){bundle=null;encoded=null;stat.textContent="Export halted: "+e.message;}
    finally{busy=false;preview.disabled=false;for(const x of selector.querySelectorAll("input"))x.disabled=false;}
  });
  selector.addEventListener("change",e=>{if(e.target.type!=="checkbox")return;bundle=null;encoded=null;report.replaceChildren();releaseExport();print.disabled=true;stat.textContent="Selection changed. Prepare a new preview.";});
  controls.append(preview,dl,save,print);
  // Publisher accepts only a restricted draft schema, never raw document exports.
  importPane.append(el("h3","Import reviewed campaign draft"),el("p","Bring back an aca.draft.v1 JSON from your assistant. All new entries and pages have default NONE ownership. Originals are not updated, and no draft is shared with players."));
  const inp=el("input");inp.type="file";inp.accept=".json,application/json";importPane.append(inp);
  const importStatus=el("p","Select a draft file.","aca-status"), draftPreview=el("div",undefined,"aca-report");importPane.append(importStatus,draftPreview);
  const showTitles=checkRow("Display Foundry page titles (optional; off by default)","yes","showtitles",importPane);
  const confirm=checkRow("I reviewed this draft and want to create NEW private journals.","yes","approve",importPane);confirm.disabled=true;
  let pending=null;
  const create=button("Create NEW private journals",async()=>{
    if(!pending||!confirm.checked||create.disabled)return;requireGM();create.disabled=true;confirm.disabled=true;inp.disabled=true;
    try{
      const F=CONFIG.Folder.documentClass,J=CONFIG.JournalEntry.documentClass;
      const folder=await F.create({name:"ACA Draft — "+pending.title+" — "+new Date().toISOString().slice(0,19).replace("T"," "),type:"JournalEntry"});
      if(!folder?.id)throw new Error("Draft folder not created.");
      const docs=await J.createDocuments(draftDocuments(pending,folder.id,{showTitles:showTitles.checked}));
      importStatus.textContent="Created "+docs.length+" new private journals in "+folder.name+". Review inside Foundry before sharing.";pending=null;confirm.checked=false;
    }catch(e){importStatus.textContent="Import stopped: "+e.message+". Check the draft folder for partial creations; no originals were changed.";pending=null;confirm.checked=false;}
    finally{inp.disabled=false;}
  });create.disabled=true;importPane.append(create);
  confirm.onchange=()=>{create.disabled=!pending||!confirm.checked;};
  // Selection epoch avoids accepting stale preview after a second file is picked.
  let epoch=0;inp.onchange=async()=>{
    const n=++epoch;pending=null;confirm.checked=false;confirm.disabled=true;create.disabled=true;draftPreview.replaceChildren();
    try{
      const file=inp.files[0];if(!file||file.size>MAX_FILE)throw new Error("Choose a JSON file up to 32 MiB.");
      const raw=JSON.parse(await file.text());const v=validateDraft(raw,dom);if(n!==epoch)return;pending=v;
      const info=el("p",v.journals.length+" new journals / "+v.pageCount+" pages. "+v.normalizedPages+" text pages normalized by the sanitizer. All private.");draftPreview.append(info);
      for(const jr of v.journals){draftPreview.append(el("h4",jr.name));for(const pg of jr.pages){const details=el("details");details.append(el("summary",pg.name+" · "+pg.audience));const content=el("pre",pg.type==="text"?pg.html:pg.src);details.append(content);draftPreview.append(details);}}
      importStatus.textContent="Draft validated. Review the exact sanitized content below.";confirm.disabled=false;
    }catch(e){if(n===epoch)importStatus.textContent="Draft rejected: "+e.message;}
  };
  dlg.showModal();
}
function addButton(_app,html){
  if(!game.user?.isGM)return;
  const root=html instanceof HTMLElement?html:html?.[0];if(!root||root.querySelector("[data-aca-launch]"))return;
  const b=button("AI Campaign Assistant",()=>{try{openAssistant();}catch(e){ui.notifications.error(e.message);}});b.dataset.acaLaunch="true";b.className="aca-launch";root.prepend(b);
}
Hooks.once("ready",()=>{
  if(!game.user?.isGM)return;
  const mod=game.modules.get(ID);if(mod)mod.api=Object.freeze({open:openAssistant});
  // Hook v13 journal directory, plus macro fallback if another module replaces the UI.
  Hooks.on("renderJournalDirectory",addButton);
  // Existing directory may already be rendered.
  const sidebar=ui.journal?.element; if(sidebar)addButton(ui.journal,sidebar);
});
