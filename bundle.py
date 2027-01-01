"""Maintainer-only packaging utility. Includes only explicitly reviewed source paths."""
from pathlib import Path
import hashlib, json, re, zipfile
root = Path(__file__).resolve().parent
files = ['README.md','STUDIO.md','START-HERE.md','PRIVACY.md','Setup.cmd','package.json','package-lock.json','.gitignore','bundle.py',
         'skills/roohframe-flow/SKILL.md','skills/roohframe-flow/agents/openai.yaml',
         'test/studio.test.js','test/flow.test.js','test/public.test.js','extension/page.js','extension/worker.js',
         'examples/linked.json','examples/story.json','examples/continuity.json']
files += ['docs/media/'+s for s in ('setup-windows.mp4','setup-preview.gif','setup-en.srt','setup-hi.srt','social-preview.png')]
files += ['web/index.html','web/app.js','web/app.css','src/transcribe.py','test/v4.test.js','V4.md','Dashboard.cmd','fonts/Kalam-Bold.ttf','fonts/OFL.txt','requirements-asr.txt']
files += ['src/'+s+'.js' for s in 'watch handoff review adapter library captions asr-worker dashboard edit studio continuity background check cli core doctor existing flow install jobs link login native production run server setup'.split()]
for skill in 'flow-director flow-continuity flow-producer flow-editor flow-reviewer'.split():
    files.extend(['skills/'+skill+'/SKILL.md','skills/'+skill+'/agents/openai.yaml'])
name='Roohframe-Flow-MCP-v'+json.loads((root/'package.json').read_text())['version']
dist=root/'dist'
dist.mkdir(exist_ok=True)
target=dist/(name+'.zip')
items={}
for fn in files:
    src=root/fn
    if not src.is_file() or src.is_symlink() or not src.resolve().is_relative_to(root):
        raise SystemExit('Missing or linked file: '+fn)
    data=src.read_bytes()
    if re.search(rb'(?i)(?:[a-z]:[\\/]+users[\\/]|/Users/[\w.-]+/|/home/[\w.-]+/|@gmail\.com|AIza[\w-]{30,}|AQ\.[\w-]{30,}|sk-[\w-]{24,}|-----BEGIN [A-Z ]*PRIVATE KEY|https://flow\.google\.com/project/[\w-]{16,})',data):
        raise SystemExit('Review source before shipping: '+fn)
    items[name+'/'+fn]=data
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for fn,data in sorted(items.items()):
        info=zipfile.ZipInfo(fn,(2026,1,1,0,0,0))
        info.external_attr=0o100644<<16
        info.create_system=3
        z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(target) as z:
    assert not z.testzip() and set(z.namelist())==set(items)
checksum=hashlib.sha256(target.read_bytes()).hexdigest()
target.with_suffix('.sha256').write_text(checksum+'  '+target.name+'\n',encoding='ascii')
print(name,len(items),'files',target.stat().st_size,'bytes',checksum)

