import {test} from "node:test";
import assert from "node:assert/strict";
import {archive,selectWorld,catalog,folderPath,safePath,isUUID,bytes,draftDocuments,requireGM} from "../scripts/core.mjs";
const folders=[{id:"a",name:"Campaign",parent:null},{id:"b",name:"Chapter",parent:"a"},{id:"c",name:"Other",parent:null}];
const make=(id,folder,name=id)=>({id,uuid:"JournalEntry."+id,name,folder,sort:0,pages:[{id:"p"+id,uuid:"JournalEntry."+id+".JournalEntryPage.p"+id,name:"Page",type:"image",sort:0,toObject:()=>({src:"resources/maps/"+id+".png",ownership:{default:0},image:{caption:"Map "+id}})}],toObject:()=>({ownership:{default:0},sort:0})});
const journal=[make("a1",{id:"a"}),make("b1",{id:"b"}),make("c1",{id:"c"}),make("root",null)];
test("recursive, individual and unfiled selection; no duplicates",()=>{
  assert.deepEqual(selectWorld(journal,folders,{folderIds:["a"],journalIds:["b1"],recursive:true}).map(x=>x.id),["a1","b1"]);
  assert.deepEqual(selectWorld(journal,folders,{folderIds:["a"],recursive:false,unfiled:true}).map(x=>x.id),["a1","root"]);
  assert.deepEqual(selectWorld(journal,folders,{}),[]);
  assert.deepEqual(folderPath("b",folders),["Campaign","Chapter"]);
});
let calls=[];
const pack=(id,docName="JournalEntry")=>({collection:id,title:id,documentName:docName,folders:[],getDocuments:async()=>{calls.push(id);return [make("pack1",null)];}});
const g={user:{isGM:true},journal,folders:folders.map(f=>({id:f.id,name:f.name,folder:f.parent,type:"JournalEntry"})),packs:new Map([["world.selected",pack("world.selected")],["world.other",pack("world.other")],["world.actor",pack("world.actor","Actor")]]),world:{id:"test",title:"Test"},system:{id:"dnd5e"},version:"13.351"};
test("only selected compendium fetched; exact image and UUID; no files copied",async()=>{
  calls=[];const a=await archive(g,{folderIds:["a"],packIds:["world.selected"]},null);
  assert.deepEqual(calls,["world.selected"]);
  assert.equal(a.journals.length,3);
  assert.equal(a.assets.length,3);assert.ok(a.assets.some(x=>x.path==="resources/maps/b1.png"));
  assert.equal(a.journals.find(x=>x.id==="b1").pages[0].uuid,"JournalEntry.b1.JournalEntryPage.pb1");
  assert.equal(a.journals.find(x=>x.id==="b1").pages[0].visibility,"GM/restricted or unknown");
  assert.equal(a.folders.length,2);assert.ok(a.classification.startsWith("GM PRIVATE"));
  assert.equal(bytes("é"),2);
});
test("GM-only and pack allowlist",async()=>{
  assert.throws(()=>catalog({...g,user:{isGM:false}}),/GM|Game Master/);
  await assert.rejects(archive({...g,user:{isGM:false}},{packIds:["world.selected"]},null),/Game Master/);
  await assert.rejects(archive(g,{packIds:["world.actor"]},null),/non-journal/);
  await assert.rejects(archive(g,{},null),/Select/);
});
test("local raster paths only, no traversal, URL, query or SVG",()=>{
  for(const p of ["resources/a.png","resources/Map Name.jpg","resources/Map%20Name.webp"])assert.ok(safePath(p,{imageOnly:true}),p);
  for(const p of ["https://x/y.png","//x/y.png","/resources/a.png","resources/../x.png","resources/%2e%2e/x.png","resources/%252e%252e/x.png","resources/a.svg","resources/a.png?x=1","resources/a.png#x","resources\\a.png","data:image/png;base64,test"])assert.ok(!safePath(p,{imageOnly:true}),p);
  assert.equal(isUUID("Actor.abc123"),true);assert.equal(isUUID("Compendium.world.lore.JournalEntry.abc.JournalEntryPage.xyz"),true);assert.equal(isUUID("Macro.abc"),false);
});
test("draft payload always new private document and pages; no imported ids/flags",()=>{
  const out=draftDocuments({journals:[{name:"Chapter",_id:"old",pages:[{name:"Test",type:"text",html:"<p>New</p>",audience:"player-draft",_id:"old"}]}]},"fresh");
  assert.equal(out[0].folder,"fresh");assert.deepEqual(out[0].ownership,{default:0});assert.deepEqual(out[0].pages[0].ownership,{default:0});assert.ok(!("_id" in out[0]));assert.ok(!("_id" in out[0].pages[0]));
});

test("native page title display is off by default, with explicit opt-in",()=>{
  const v={journals:[{name:"Chapter",pages:[{name:"A page",type:"text",html:"<h1>Heading</h1>"},{name:"Art",type:"image",src:"resources/image.png",caption:"Art"}]}]};
  assert.ok(draftDocuments(v,"folder")[0].pages.every(p=>p.title.show===false));
  assert.ok(draftDocuments(v,"folder",{showTitles:true})[0].pages.every(p=>p.title.show===true));
});
