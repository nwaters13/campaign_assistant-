"""Package installable root-level manifest and full source, no campaign exports."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib, json
root=Path(__file__).resolve().parent
version=json.loads((root/"module.json").read_text())["version"]
out=root/"dist";out.mkdir(exist_ok=True)
runtime=["module.json","scripts/core.mjs","scripts/main.mjs","styles/assistant.css","styles/codex.css","README.md","art/lorenda-goldleif.webp"]
runtime += [str(f.relative_to(root)) for f in sorted((root/"fonts").iterdir()) if f.is_file()]
source=runtime+["DESIGN.md","TESTING.md","examples/campaign-draft.json","package.json",".gitignore","build.py","tests/core.test.mjs","tests/mock.html","tests/browser_test.py","resources/portrait.png"]
files=[]
for suffix, paths in [("",runtime),("-source",source)]:
    dest=out/f"ai-campaign-assistant-{version}{suffix}.zip"
    with ZipFile(dest,"w",ZIP_DEFLATED) as z:
        for path in paths:z.write(root/path,path)
    with ZipFile(dest) as z:
        assert z.testzip() is None and "module.json" in z.namelist()
        assert all(not x.startswith("/") and ".." not in Path(x).parts for x in z.namelist())
    files.append(dest)
(out/"SHA256SUMS.txt").write_text("".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in files))
for p in files:print(p.name,p.stat().st_size)
