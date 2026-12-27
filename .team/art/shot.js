const fs=require('fs'),{chromium}=require('playwright');(async()=>{const d=__dirname+'/',f=fs.readFileSync(d+'../../src/client/fonts.css','utf8');
const h=fs.readFileSync(d+'mock.html','utf8').replace('/*FONTS*/',()=>f).replace('/*ART*/',()=>fs.readFileSync(d+'art.js','utf8'));fs.writeFileSync(d+'built.html',h);
const b=await chromium.launch(),p=await(await b.newContext({viewport:{width:844,height:390},deviceScaleFactor:2})).newPage();p.on('pageerror',e=>console.log(String(e.stack)));
for(const s of ['menu','shop']){await p.goto('about:blank');await p.goto('file://'+d+'built.html#'+s);await p.waitForFunction(()=>document.title==='ready',{timeout:8000}).catch(()=>console.log('not ready'));await p.screenshot({path:d+s+'.png'});}await b.close()})();
