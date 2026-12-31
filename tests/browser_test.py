import os, json, tempfile, threading, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(root),**kwargs)
 def log_message(self,*args): pass
server=ThreadingHTTPServer(("127.0.0.1",0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/tests/mock.html"
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox"])
 page=browser.new_page(accept_downloads=True,viewport={"width":1100,"height":850});errors=[];network=[]
 page.on("pageerror",lambda err:errors.append(str(err)))
 page.on("request",lambda req:network.append(req.url))
 page.goto(url);page.wait_for_function("window.ready")
 page.get_by_role("button",name="AI Campaign Assistant").click()
 assert page.get_by_text("Nothing selected.").is_visible()
 assert not page.get_by_role("link",name="Download reviewed JSON").is_visible()
 page.get_by_label("Campaign",exact=True).check()
 page.get_by_label("Selected pack (world.selected)",exact=True).check()
 page.get_by_role("button",name="Prepare export preview").click()
 page.get_by_text("3 journals · 3 pages",exact=False).wait_for()
 assert page.evaluate("calls")==["selected"]
 assert not any("/resources/portrait.png" in x for x in network), network
 with page.expect_download() as info: page.get_by_role("link",name="Download reviewed JSON").click()
 archive=json.loads(pathlib.Path(info.value.path()).read_text())
 assert {x["name"] for x in archive["journals"]}=={"The first chapter","Second chapter","Pack journal"}
 assert archive["assets"][0]["path"]=="resources/portrait.png"
 assert archive["links"][0]["uuid"]=="Actor.foo"
 page.screenshot(path=str(root/"tests"/"mock-preview.png"))
 with page.expect_popup() as pop: page.get_by_role("button",name="Print preview").click()
 book=pop.value;book.wait_for_load_state();assert book.get_by_text("GM PRIVATE",exact=False).first.is_visible();assert book.get_by_role("heading",name="The first chapter").is_visible();book.close()
 assert not any("/resources/portrait.png" in x for x in network), network
 page.get_by_text("Optional referenced asset downloads").click()
 with page.expect_download() as asset: page.get_by_role("button",name="Download",exact=True).click()
 assert pathlib.Path(asset.value.path()).read_bytes().startswith(b"\x89PNG")
 assert any("/resources/portrait.png" in x for x in network)
 network.clear()
 page.get_by_role("button",name="Journal Publisher").click()
 draft={"schema":"aca.draft.v1","title":"Review","journals":[{"name":"A new chapter","_id":"original","ownership":{"default":3},"pages":[{"name":"Opening","type":"text","audience":"player-draft","html":'<article class="aca-lore"><h2>Opening</h2><p>Read aloud</p><section class="secret" id="bad ID"><p>Private first note</p></section><section class="secret" id="bad ID"><p>Private second note</p></section></article><script>window.hacked=1</script><img src="resources/portrait.png" onerror="window.hacked=1"><img src="https://evil.invalid/pixel.png"><a href="javascript:alert(1)">bad link</a>@UUID[Macro.bad]{bad} @UUID[Actor.foo]{ally}'}]}]}
 page.locator("input[type=file]").set_input_files({"name":"draft.json","mimeType":"application/json","buffer":json.dumps(draft).encode()})
 page.get_by_text("Draft validated.",exact=False).wait_for()
 assert page.get_by_role("button",name="Create NEW private journals").is_disabled()
 assert not any("evil.invalid" in x or "/resources/portrait.png" in x for x in network), network
 page.get_by_label("I reviewed this draft",exact=False).check()
 page.get_by_role("button",name="Create NEW private journals").click()
 page.get_by_text("Created 1 new private journals",exact=False).wait_for()
 result=page.evaluate("created[0]")
 assert result["ownership"]=={"default":0} and result["pages"][0]["ownership"]=={"default":0}
 assert result["pages"][0]["title"]["show"] is False
 assert "_id" not in result and result["folder"]=="freshfolder"
 html=result["pages"][0]["text"]["content"]
 assert "onerror" not in html and "<script" not in html and 'src="https:' not in html and "javascript:" not in html and "@UUID[Macro" not in html
 assert "@UUID[Actor.foo]" in html and 'src="resources/portrait.png"' in html
 assert not page.evaluate("window.hacked")
 import re
 ids=re.findall(r'<section class="secret" id="(secret-[a-f0-9]{16}-[0-9]+)">',html)
 assert len(ids)==2 and len(set(ids))==2 and "bad ID" not in html
 assert '<article class="aca-lore">' in html
 # Test real shipped CSS on a Codex page, side by side with an ordinary journal.
 page.evaluate("""() => {const d=document.createElement('div');d.id='style-check';d.innerHTML='<div id="ordinary"><h1>Ordinary</h1><p>Text</p></div><article class="aca-lore"><h1>Codex</h1><p>Text</p></article><article class="aca-lore aca-art"><h1>Cover</h1></article>';document.body.append(d)}""")
 page.evaluate("document.fonts.ready")
 style=page.evaluate("""() => ({normal:getComputedStyle(document.querySelector('#ordinary')).fontFamily, codex:getComputedStyle(document.querySelector('#style-check article')).fontFamily, cover:getComputedStyle(document.querySelector('#style-check .aca-art'),'::before').backgroundImage, color:getComputedStyle(document.querySelector('#style-check article h1')).color})""")
 assert "Codex Lora" in style["codex"] and "Codex Lora" not in style["normal"]
 assert "lorenda-goldleif.webp" in style["cover"] and style["color"]=="rgb(119, 43, 36)"
 assert not any("evil.invalid" in x for x in network)
 page.locator('#style-check').evaluate("node=>node.remove()")
 assert not errors, errors
 page.close()
 # Simulate a real-sized export: 1674 pages and approximately 19 MiB of text.
 large=browser.new_page(accept_downloads=True)
 large.goto(url+"?large=1");large.wait_for_function("window.ready")
 large.get_by_role("button",name="AI Campaign Assistant").click()
 large.get_by_label("Campaign",exact=True).check()
 large.get_by_role("button",name="Prepare export preview").click()
 large.get_by_text("1674 journals · 1674 pages",exact=False).wait_for()
 link=large.get_by_role("link",name="Download reviewed JSON")
 assert link.get_attribute("href").startswith("blob:")
 with large.expect_download() as result: link.click()
 data=pathlib.Path(result.value.path()).read_bytes()
 parsed=json.loads(data)
 assert len(parsed["journals"])==1674 and 18*1024*1024<len(data)<32*1024*1024,len(data)
 # New Save As path uses a file picker, not a URL, and writes exactly the same bytes.
 large.evaluate("""() => { window.savedBytes=0; window.showSaveFilePicker=async()=>({createWritable:async()=>({write:async b=>{window.savedBytes=b.size},close:async()=>{}})}); }""")
 if large.get_by_role("button",name="Save JSON as…").is_visible():
  large.get_by_role("button",name="Save JSON as…").click()
  large.get_by_text("Saved test-aca-",exact=False).wait_for()
  assert large.evaluate("savedBytes")==len(data)
 large.close()
 p=browser.new_page();p.goto(url+"?player=1");p.wait_for_function("window.ready")
 assert p.get_by_role("button",name="AI Campaign Assistant").count()==0
 assert not p.evaluate("Boolean(game.modules.get('ai-campaign-assistant').api)")
 browser.close()
 print("PASS: GM launch, selected folders/pack, local download, exact references, print, no premature asset fetch, sanitized new private drafts, no player launch, no JS errors.")
server.shutdown()
