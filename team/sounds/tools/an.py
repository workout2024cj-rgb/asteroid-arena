import numpy as np,json
SR=44100
def an(x):
    x=np.asarray(x,float); pk=abs(x).max()
    w=int(.005*SR); e=np.sqrt(np.convolve(x*x,np.ones(w)/w,'same')); m=e.max()
    st=np.argmax(e>m*.05); at=(np.argmax(e>m*.7)-st)/SR*1000; end=len(e)-np.argmax(e[::-1]>m*.1)
    n=max(len(x),8192); X=abs(np.fft.rfft(x,n))**2; f=np.fft.rfftfreq(n,1/SR); T=X.sum()+1e-12
    lo=X[f<300].sum()/T; c=(X*f)[f>300].sum()/(X[f>300].sum()+1e-12)
    F=np.fft.rfft(x); ff=np.fft.rfftfreq(len(x),1/SR); y=np.fft.irfft(F*(ff>300),len(x)); w=int(.05*SR); p=np.sqrt(np.convolve(y*y,np.ones(w)/w,'same').max())
    return f"pk {pk:.2f} ph50 {20*np.log10(p+1e-9):6.1f}dB att {at:4.0f}ms len {(end-st)/SR*1000:5.0f}ms lo {lo*100:3.0f}% cen {c:5.0f}Hz"
if __name__=='__main__':
    s=np.fromfile('sprite.f32','f4'); M=json.load(open('map.json'))
    for k,(a,d) in M.items(): print(f"{k:10}",an(s[int(a*SR):int((a+d)*SR)]))
    m=np.fromfile('music.f32','f4'); print('music',an(m[SR*30:SR*40]),'rms',20*np.log10(np.sqrt((m*m).mean())))
