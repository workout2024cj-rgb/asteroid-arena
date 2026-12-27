# layers real recordings and runs every sound through ONE chain: rumble cut, warm drive, half sample rate held (crunch), 10 bit
import numpy as np,json
SR=44100
_c={}
def src(i):
    if i not in _c: _c[i]=np.fromfile(f'src/{i}.f32','f4').astype(float)
    return _c[i]
def lp(x,f,n=1):
    X=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X/np.sqrt(1+(q/f)**(4*n)),len(x))
def hp(x,f,n=1):
    X=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/SR); q[0]=1e-3; return np.fft.irfft(X/np.sqrt(1+(f/q)**(4*n)),len(x))
def clip(i,at,d,rate=1,h=200,fo=.03,fi=.001,l=0):
    x=src(i)[int(at*SR):int((at+d*rate)*SR)]
    x=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x)
    x=hp(np.concatenate([x,np.zeros(2000)]),h)[:len(x)]
    if l: x=lp(x,l)
    x=x/(abs(x).max()+1e-9); a=int(fi*SR)+1; b=min(len(x),int(fo*SR)+1); x[:a]*=np.linspace(0,1,a); x[-b:]*=np.linspace(1,0,b)**1.5
    return x
def chain(x,drive=1.6,peak=.8,top=8500):
    x=hp(x,170); x=np.tanh(drive*x/ (abs(x).max()+1e-9)*1.2)
    x=lp(x,top); x=np.repeat(x[::2],2)[:len(x)]            # held samples: a light crunch
    m=abs(x).max(); x=np.round(x/m*512)/512
    return x*peak
def lay(dur,*L,**k):
    o=np.zeros(int(dur*SR)); 
    for at,g,c in L:
        s=int(at*SR); n=min(len(c),len(o)-s); o[s:s+n]+=g*c[:n]
    f=int(.02*SR); o[-f:]*=np.linspace(1,0,f); return chain(o,**k)
def loop(i,at,d,over=.15,rate=1,h=300,flat=True):
    x=clip(i,at,d+over,rate,h,.0001,.0001); 
    if flat: # even out slow swells so the repeat isn't heard
        w=int(.08*SR); e=np.sqrt(np.convolve(x*x,np.ones(w)/w,'same')); x=x/(e+e.mean()*.2)*e.mean()
    x=chain(x,1.0); n=int(over*SR); k=np.linspace(0,1,n); m=len(x)-n
    x[:n]=x[:n]*np.sqrt(k)+x[m:m+n]*np.sqrt(1-k); return x[:m]
NAIL,HAM,SLAM,DOOR,HOOD,IMP,IRON,SWORD,PFF,VALVE,TORCH,LIGHT,ENG,CAR,SWITCH,LATCH,PING,POP,PLOP,CORK,BULB,GLASS,BEER,MUG=map(str,(131304,138038,48980,406197,329516,475221,371353,326868,131302,185515,347447,676470,32416,819555,278205,330828,745014,202230,447910,335358,558969,171998,416288,174502))
def A():
    return {
    # a nail gun; the big one is the same nail gun into a hangar door
    'sniper':[lay(.24,(0,1,clip(NAIL,.256,.13,1.15)),(.017,.45,clip(IRON,t,.1,r))) for t,r in((.565,1.1),(1.192,1),(1.812,.9))],
    'bigshot':[lay(.95,(0,1,clip(NAIL,.256,.13,.85)),(.009,.9,clip(SLAM,.583,.3,1.1,220,.1)),(.031,.5,clip(HOOD,.207,.5,r,250,.2)),(.024,.75,clip(DOOR,.305,.85,1.15,300,.4)),(.052,.25,clip(IRON,t,.1,.6)),drive=2.6) for t,r in((1.812,1.2),(.565,1))],
    # a lighter, then a blowtorch
    'boost':[lay(.42,(0,.55,clip(LIGHT,.04,.09,r)),(.034+j,1,clip(TORCH,0,.38,1.35*r,250,.2,.004)),(.03,.35,clip(PFF,.35,.2,.8,300,.15)),drive=2.2) for r,j in((1,0),(.93,.013))],
    'thrust':[loop(TORCH,1.6,.9,.2,1.35,300)],
    'boostDry':[lay(.66,(0,1,clip(ENG,s,.6,1,300,.1)),(.58,.5,clip(SWITCH,.03,.05,.7)),drive=2) for ENG,s in((ENG,9.02),(CAR,.13))],
    'boostReady':[lay(.16,(0,.8,clip(SWITCH,.025,.06,1)),(.061,1,clip(LATCH,.895,.09,1.3,500))) ],
    # a struck glass over a finger-in-the-cheek pop
    'bubblePop':[lay(.5,(.034,.9,clip(POP,.185,.12,r)),(.05,1,clip(PING,0,.4,.8*r,300,.25)),(.088,.4,clip(BEER,b,.1,1.4)),(.103,.3,clip(GLASS,.285,.12,1,300)),drive=1.3) for r,b in((1,.25),(1.12,.42),(.93,.42))],
    }
def B():
    return {
    # hammer on steel; the big one is a car hood and a sheet of iron, with air blowing off after
    'sniper':[lay(.26,(0,1,clip(HAM,.005,.22,r,350,.12)),(.026,.3,clip(PFF,1.56,.05,1,500))) for r in(1.5,1.35,1.68)],
    'bigshot':[lay(1.0,(0,.8,clip(IRON,.005,.12,1)),(.006,1,clip(HOOD,.207,.5,1.25,220,.2)),(.021,.8,clip(IMP,0,.6,1.3*r,250,.3)),(.085,.4,clip(PFF,.35,.42,.75,300,.3)),(.13,.25,clip(SWORD,0,.5,.7,300,.3)),drive=2.6) for r in(1,.9)],
    # an air compressor valve and a hose blowing
    'boost':[lay(.45,(0,1,clip(VALVE,0,.15,r)),(.028,.8,clip(PFF,.35,.4,.62*r,250,.22)),(.0,.4,clip(LATCH,.82,.06,1.1,400)),drive=1.8) for r in(1,.9)],
    'thrust':[loop(PFF,.40,.3,.08,.55,300)],
    'boostDry':[lay(.62,(0,1,clip(PFF,.35,.13,.6,250,.05)),(.17+j,.8,clip(PFF,.4,.1,.5,250,.05)),(.36,.6,clip(PFF,.45,.07,.42,250,.04)),(.49,.6,clip(LATCH,.82,.08,.8,300)),drive=1.6) for j in(0,.025)],
    'boostReady':[lay(.17,(0,.7,clip(MUG,2.345,.05,.9)),(.07,1,clip(MUG,6.275,.06,.8)))],
    # a light bulb and a cork
    'bubblePop':[lay(.5,(.04,1,clip(CORK,0,.2,1.2*r,250,.1)),(.051,.9,clip(BULB,0,.36,1.25*r,500,.2)),(.17,.35,clip(BULB,.4,.1,r,500)),drive=1.5) for r in(1,1.13,.92)],
    }
if __name__=='__main__':
    from an import an
    for n,V in(('A',A()),('B',B())):
        for k,t in V.items():
            for x in t: print(n,f'{k:10}',an(x))

        o={k:[a.tolist() for a in t] for k,t in V.items()}
    import struct
    from PIL import Image
    rows=[]
    for V in (A(),B()):
        for k in V:
            x=np.concatenate([V[k][0],np.zeros(SR)])[:SR]; F=np.array([np.abs(np.fft.rfft(x[i:i+1024]*np.hanning(1024)))[:230] for i in range(0,SR-1024,110)]).T[::-1]
            D=np.clip(20*np.log10(F/F.max()+1e-9)+60,0,60)/60*255; rows.append(np.vstack([D,np.full((4,D.shape[1]),255)]))
    n=len(rows)//2; im=np.hstack([np.vstack(rows[:n]),np.full((n*234,6),255),np.vstack(rows[n:])]); Image.fromarray(im.astype('u1')).save('spec.png')
