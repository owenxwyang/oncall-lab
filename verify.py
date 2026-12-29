"""离线单进程验收。先运行 build.py，再选取模型或浏览器测试。"""
import argparse
from pathlib import Path
import subprocess, sys, os, json
from html.parser import HTMLParser
base=Path(__file__).resolve().parent

class LocalPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts=0
        self.events=[]
    def handle_starttag(self, tag, attrs):
        if tag=='script': self.scripts+=1
        for name, val in attrs:
            if name in ('src','href','srcset','action','poster','data') and val:
                assert val.startswith(('data:','#')), (tag,name,val)
            if name.startswith('on'): self.events.append(name)

def static(page):
    content=page.read_text(encoding='utf-8')
    parser=LocalPage()
    parser.feed(content)
    assert parser.scripts==1 and not parser.events
    assert 'connect-src \'none\'' in content
    assert 'default-src \'none\'' in content
    for token in ['eval(', 'new Function(', 'fetch(', 'XMLHttpRequest', 'WebSocket(', 'EventSource(', 'sendBeacon(', 'http://', 'https://', '/Users/','node:child_process','<iframe']:
        assert token not in content.replace("xmlns='http://www.w3.org/2000/svg'",''), token
    script=content.split('<script>')[1].split('</script>')[0]
    subprocess.run(['node','--check'],input=script,text=True,check=True,cwd=base)
    print('离线静态检查通过',page.name,flush=True)

def run(*cmd):
    print('运行', ' '.join(str(a) if not os.path.isabs(str(a)) else Path(a).name for a in cmd),flush=True)
    subprocess.run(cmd,cwd=base,check=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser(description='值班现场 · 离线验收')
    ap.add_argument('suite',choices=['static','quick','model','browser','all','interaction','layout','playthrough'],default='quick',nargs='?')
    ap.add_argument('page',nargs='?',type=Path,default=base/'dist/index.html')
    args=ap.parse_args()
    page=args.page.resolve()
    if not page.is_file():
        sys.exit('请先执行 python3 build.py')
    static(page)
    if args.suite!='static': run(sys.executable,'build.py','model')
    if args.suite in ['quick','model','all']:
        run('node','tests/model.cjs',*(['--batch'] if args.suite!='quick' else []))
    for name in ['interaction','layout','playthrough']:
        if args.suite in ['all','browser',name]: run('node','tests/'+name+'.mjs',str(page))
    print('所选验收已通过',flush=True)
