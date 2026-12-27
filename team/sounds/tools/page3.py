import numpy as np,json,subprocess,base64,re
from mix import A,C as ARC,SR,src
def lvl(x,db):  # same loudness (loudest 50 ms above 300 Hz) for all three versions, so the louder one doesn't win
    F=np.fft.rfft(x);F[np.fft.rfftfreq(len(x),1/SR)<300]=0;y=np.fft.irfft(F,len(x));w=2205
    p=np.sqrt(np.convolve(y*y,np.ones(w)/w,'same').max()); return x*10**(db/20)/p
def run(V,i,dry):
    p=lambda k,n=0:V[k][n%len(V[k])]
    T=1.6 if dry else .55; o=np.zeros(int((T+(2.6 if dry else .5))*SR))
    def add(at,x): s=int(at*SR);n=min(len(x),len(o)-s);o[s:s+n]+=x[:n]
    lp=lvl(p('thrust'),-27); n=int(T*SR); x=np.tile(lp,int(np.ceil((n*1.2)/len(lp)))+1)
    r=np.cumsum(np.linspace(1.12,.85,n)); x=np.interp(r,np.arange(len(x)),x); f=1500; x[:f]*=np.linspace(0,1,f); x[-f:]*=np.linspace(1,0,f); add(.05,x)
    add(0,lvl(p('boost',i),-19))
    if dry: add(T,lvl(p('boostDry',i),-19)); add(T+1.5,lvl(p('boostReady',i),-23))
    return o
def cards(V):
    if 'aimed' in V:
        a=lvl(V['aimed'][0],-17); at=[]; t=0
        while t<1.4: at.append(t); t+=.52-.28*t/1.4
        o=np.zeros(int(1.9*SR))
        for n,t in enumerate(at): s=int(t*SR); o[s:s+len(a)]+=a*(.75+.25*t/1.4)
    x={'small':[lvl(x,-18) for x in V['sniper']],'full':[lvl(x,-11) for x in V['bigshot']],'quick':[run(V,i,0) for i in range(len(V['boost']))],'empty':[run(V,i,1) for i in range(max(len(V['boost']),len(V['boostDry'])))],'pop':[lvl(x,-15) for x in V['bubblePop']]}
    if 'aimed' in V: x['aimed']=[o]; x['up']=[lvl(y,-17) for y in V['bubbleUp']]
    return x
data={}
for n,V in(('C',ARC()),('A',A())):
    for k,t in cards(V).items():
        t=[np.concatenate([x,np.zeros(1500)]) for x in t]; print(n,k,len(t),'takes, peak %.2f'%max(abs(x).max() for x in t))
        data[k+n]=[base64.b64encode(subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','44100','-ac','1','-i','-','-map_metadata','-1','-b:a','64k','-f','mp3','-'],input=(np.clip(x*1.6,-.98,.98)).astype('f4').tobytes(),capture_output=True).stdout).decode() for x in t]
C=[('full','Sniper: full charge shot','C: a big falling zap and an arcade explosion, with a nail gun and a steel door underneath.'),('small','Sniper: small shot','C: a quick arcade zap with a nail gun click.'),
('quick','Boost: quick press','C: a rising whoop on an air valve.'),('empty','Boost until empty','C: start, held, the power falls away over a car that won\'t start, then a short blip when it works again.'),
('pop','Bubble pops','C: a finger pop, a tiny burst and struck glass.'),('up','You get a bubble','C: coin blips with a glass ring. New, there is no A.'),('aimed','Someone aims at you','C: an alarm that gets faster while they charge. New, there is no A.')]
old=open('../soundpage/index.html').read(); css=re.search(r'<style>[\s\S]*?</style>',old)[0].replace('button.o{flex:1','button{min-width:0}button.o{flex:1')
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Asteroid Arena: arcade sounds</title><meta name="claude:search" content="A listening page of arcade style sound effects for a space game: sniper, boost and bubble. C is the arcade version, A is the earlier one made from real tools.">{css}</head><body><main><h1>Arcade sounds</h1>
<p><b>C</b> is new: like a loud old arcade cabinet, with a bit of real metal underneath. <b>A</b> is the one from last time, to compare. Tap a button again to hear another take. Listen on your phone speaker.</p>
<p>Tell Claude which ones are right, and what is off about the others (too long, too harsh, too soft).</p>
'''+''.join(f'<div class="c"><b>{t}</b><p>{x}</p><div class="r"><button data-k="{k}C">C: ARCADE</button>'+(f'<button class="o" data-k="{k}A">A</button>' if k+'A' in data else '')+f'</div></div>\n' for k,t,x in C)+'''</main><script>
const DATA = '''+json.dumps(data)+''';
const AC = window.AudioContext || window.webkitAudioContext, turn = {}, bufs = {};
let ac = null, src = null, on = null, press = 0;
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
function load(id, b64) {
  if (!bufs[id]) bufs[id] = new Promise((ok, bad) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); ac.decodeAudioData(u.buffer, ok, bad); });
  return bufs[id];
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (!ac) ac = new AC(); ac.resume();
  const k = b.dataset.k, n = turn[k] = ((turn[k] === undefined ? -1 : turn[k]) + 1) % DATA[k].length, my = ++press;
  const buf = await load(k + n, DATA[k][n]); if (my !== press) return;
  if (src) { src.onended = null; src.stop(); } if (on) on.classList.remove('on');
  src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); on = b; b.classList.add('on'); src.onended = () => b.classList.remove('on'); src.start();
});
</script></body></html>'''
open('../../../team/sounds/index.html','w').write(html); print(len(html)//1024,'KB')
idx=json.load(open('src/index.json')); used=set(re.findall(r"'(\d+)'",'')) or [i for i in idx]
from mix import _c
u=[i for i in idx if i in _c]
open('../../../team/sounds/SOURCES.md','w').write('# Where the recordings come from\n\nAll from freesound.org, all Creative Commons 0 (public domain, no credit needed; the license was checked on each sound\'s own page). These are used on the listening page (versions C and A); none are in the game yet.\n\n| Recording | By | License | Link |\n|---|---|---|---|\n'+''.join(f"| {idx[i]['title'].replace('|','/')} | {idx[i]['author']} | {idx[i]['license']} | {idx[i]['url']} |\n" for i in u)); print(len(u),'sources')
