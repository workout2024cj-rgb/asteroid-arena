import numpy as np,json,subprocess,sys
from an import an,SR
subprocess.check_call(['node','-e','''
const fs=require("fs");const s=fs.readFileSync("../../../src/client/assets.js","utf8");
const S=new Function(s+";return SYNTH")();const t0=process.hrtime.bigint();let L={};let all=[];let p=0;
for(const k in S){const b=S[k]();L[k]=[p,b.length];p+=b.length;all.push(Buffer.from(b.buffer,b.byteOffset,b.length*4))}
console.log("ms",Number(process.hrtime.bigint()-t0)/1e6);fs.writeFileSync("new.f32",Buffer.concat(all));fs.writeFileSync("new.json",JSON.stringify(L))'''])
d=np.fromfile('new.f32','f4');L=json.load(open('new.json'))
for k,(a,n) in L.items(): print(f"{k:10}",an(d[a:a+n]))
