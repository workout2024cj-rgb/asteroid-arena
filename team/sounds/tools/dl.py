# download CC0 previews only: opens the sound's own page and checks the license there first
import re,sys,json,os,html,time
from fs import get
import subprocess
idx=json.load(open('src/index.json')) if os.path.exists('src/index.json') else {}
for a in sys.argv[1:]:
    i,u=a.split(':')
    if i in idx: continue
    t=get(f'https://freesound.org/people/{u}/sounds/{i}/')
    lic=re.findall(r'creativecommons\.org/[^"\']*',t); ok=any('publicdomain/zero/1.0' in l for l in lic) and not any('/licenses/' in l for l in lic)
    m=re.search(r'data-mp3="([^"]*)"',t.split(f'data-sound-id="{i}"',1)[-1]); ti=re.search(r'data-title="([^"]*)"',t.split(f'data-sound-id="{i}"',1)[-1])
    if not ok or not m: print('SKIP',a,set(lic)); continue
    f=f'src/{i}.mp3'; url=m[1].replace('-lq','-hq')
    r=subprocess.run(['curl','-sSLf','-m','60','-o',f,url])
    if r.returncode: print('DLFAIL',a); continue
    subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-ac','1','-ar','44100','-f','f32le',f'src/{i}.f32'])
    idx[i]={'title':html.unescape(ti[1]),'author':u,'url':f'https://freesound.org/people/{u}/sounds/{i}/','license':'CC0 1.0'}
    time.sleep(1)
json.dump(idx,open('src/index.json','w'),indent=1); print(len(idx),'files')
