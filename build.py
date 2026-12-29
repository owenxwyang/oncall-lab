"""Build offline HTML from local UTF-8 input. No packages, network or shell."""
from pathlib import Path
import sys, re
base=Path(__file__).resolve().parent
src=base/'src'
def scripts(model=False):
    files=sorted(src.glob('[0-9][0-9]-*.js'))
    return '\n'.join(p.read_text(encoding='utf-8') for p in files if not model or int(p.name[:2])<20)
def build(dest):
    js=scripts()
    css=(src/'style.css').read_text(encoding='utf-8')
    assert '</script' not in js.lower() and '</style' not in css.lower()
    page=(src/'shell.html').read_text(encoding='utf-8').replace('/*STYLES*/',css).replace('/*APP*/',js)
    assert '/*APP*/' not in page and '/*STYLES*/' not in page
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(page,encoding='utf-8')
    print(f'{dest.name}  {dest.stat().st_size:,} bytes')
if __name__=='__main__':
    if len(sys.argv)>1 and sys.argv[1]=='model':
        # Node loads this file as a plain module, with the same sources as the game.
        exports='cases,game,byId,simulate,mark,execute,advance,hint,choose,verifyRecovery,requirements,grade,finish,decode,validateGame,traceAt,point,seriesInfo,facts,pinData,pinRole,panelOf,panelKeys,sampleWindow,parseQuery,queries,logKey,traceKey,labels,costOf,clockStr,timeOf,solution,reviewSample,scopes,levels,panels,FIRST,TICK,ONSET,SAVE_VERSION'
        path=base/'checks/model.cjs'
        path.parent.mkdir(exist_ok=True)
        path.write_text(scripts(True)+'\nmodule.exports={'+exports+'};\n',encoding='utf-8')
    else:
        build(Path(sys.argv[1]) if len(sys.argv)>1 else base/'dist/index.html')
