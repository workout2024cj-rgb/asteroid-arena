import re,sys,urllib.parse,subprocess,time,html
def get(u):
    return subprocess.run(['curl','-sSL','-m','25',u],capture_output=True,text=True).stdout
def search(q,mx=8,n=9):
    u='https://freesound.org/search/?q='+urllib.parse.quote_plus(q)+'&f='+urllib.parse.quote('license:"Creative Commons 0" duration:[0 TO %s]'%mx)+'&s='+urllib.parse.quote('Downloads (most first)')
    t=get(u); out=[]
    for m in re.finditer(r'data-sound-id="(\d+)".*?data-username="([^"]*)".*?data-mp3="([^"]*)".*?data-title="([^"]*)".*?data-duration="([^"]*)".*?data-num-downloads="(\d+)"',t,re.S):
        out.append((m[1],m[2],html.unescape(m[4])[:60],float(m[5]),int(m[6])))
    return out[:n],len(t)
if __name__=='__main__':
    for a in sys.argv[1:]:
        q,_,mx=a.partition('|'); r,l=search(q,mx or 8); print('##',q,l)
        for x in r: print('  ',*x)
        time.sleep(1.2)
