import puppeteer from 'puppeteer-core'; import http from 'http'; import fs from 'fs'; import path from 'path';
const R='C:/Users/ereny/Desktop/PROJELER/Fit', D=R+'/dist', OUT=R+'/store';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.json':'application/json'};
const FRAME=`<!doctype html><html><head><meta charset=utf-8><style>
html,body{margin:0;width:440px;height:956px;overflow:hidden;background:#0b0d10;font-family:'Barlow Condensed',system-ui}
body{background:radial-gradient(120% 60% at 50% 0%,#3a120d 0%,#0b0d10 60%)}
h1{margin:0;padding:54px 30px 0;color:#fff;font:700 40px/1.02 'Barlow Condensed',system-ui;letter-spacing:-.5px;text-transform:none}
h1 em{color:#ff4d3b;font-style:normal}
.ph{position:absolute;left:30px;top:200px;width:380px;height:820px;border-radius:44px;overflow:hidden;border:6px solid #1c1f25;box-shadow:0 30px 80px rgba(0,0,0,.6)}
iframe{border:0;width:390px;height:842px;transform:scale(.9744);transform-origin:0 0}
</style><link rel=stylesheet href="/assets/__fonts.css"></head><body><h1 id=t></h1><div class=ph><iframe id=f></iframe></div></body></html>`;
const ROOT=path.resolve(D);
const srv=http.createServer((q,r)=>{let u;try{u=decodeURIComponent(q.url.split('?')[0])}catch{r.writeHead(400);return r.end()}if(u==='/__frame.html'){r.writeHead(200,{'content-type':'text/html'});return r.end(FRAME)}
 let f=path.resolve(ROOT,'.'+u);if(f!==ROOT&&!f.startsWith(ROOT+path.sep)){r.writeHead(403);return r.end()}if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=D+'/index.html';r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(4181,'127.0.0.1');
const B='http://localhost:4181', sl=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const p=await b.newPage(); await p.setViewport({width:440,height:956,deviceScaleFactor:3});
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto(B+'/',{waitUntil:'networkidle2'}); await p.evaluate(fs.readFileSync(R+'/tools/store-seed.js','utf8'));
await p.evaluate(()=>{localStorage.setItem('fit-theme-mode','dark');localStorage.setItem('fit-lang-v1','tr')});
const SHOTS=[
 ['01','Bugün ne yapacağını <em>rakamlarıyla söyler</em>','today',null],
 ['02','Her seti <em>saniyeler içinde</em> kaydet','training','start'],
 ['03','Türk mutfağı, <em>barkod</em> ve makrolar','nutrition',null],
 ['04','Neden ilerlemiyorum? <em>Cevabı kayıtlarında</em>','coach','Haftalık Rapor'],
 ['05','Evde ya da salonda, <em>sana göre program</em>','training','Hazır Programlar'],
 ['06','Kilonu ve ölçülerini <em>grafikte gör</em>','coach','Ölçüm & Değişim']];
for(const [n,title,hash,act] of SHOTS){
 await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('fit-active-session')).forEach(k=>localStorage.removeItem(k)));
 await p.goto(B+'/__frame.html',{waitUntil:'load'}); await p.evaluate(t=>document.getElementById('t').innerHTML=t,title);
 await p.evaluate(h=>document.getElementById('f').src='/?s='+Math.random()+'#'+h,hash);
 await sl(400); const fr=p.frames().find(f=>f.url().includes('/?s=')); await fr.waitForSelector('.fx-modernAppShell'); await sl(1500);
 if(act==='start'){await fr.evaluate(()=>[...document.querySelectorAll('button')].find(x=>/^(Antrenmana başla|Başla)$/.test(x.textContent.trim()))?.click()); await sl(1200);
   await fr.evaluate(()=>document.querySelector('[aria-label="1. seti tamamla"]')?.click()); await sl(900);}
 else if(act){await fr.evaluate(a=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()===a)?.click(),act); await sl(1200);}
 await fr.evaluate(()=>{document.querySelectorAll('.dz-toast,[role=status]').forEach(e=>e.style.display='none')});
 await p.screenshot({path:`${OUT}/ios/${n}.png`});
 await p.screenshot({path:`${OUT}/android/${n}.png`,clip:{x:0,y:0,width:440,height:880}});
}
// Play tanıtım görseli 1024x500
await p.setViewport({width:1024,height:500,deviceScaleFactor:1});
await p.setContent(`<html><body style="margin:0;width:1024px;height:500px;background:radial-gradient(80% 120% at 80% 50%,#3a120d,#0b0d10 70%);font-family:system-ui;display:flex;align-items:flex-start;justify-content:space-between;padding:0 70px;box-sizing:border-box;overflow:hidden">
<div style="align-self:center"><div style="color:#fff;font:800 110px/1 system-ui;letter-spacing:-4px">FIT<span style="color:#ff4d3b">.</span></div>
<div style="color:#fff;font:600 34px/1.2 system-ui;margin-top:18px;max-width:520px">Bugün ne yapacağını<br>rakamlarıyla söyler</div>
<div style="color:#9aa3ad;font:500 22px system-ui;margin-top:14px">Ücretsiz · Türkçe · Hesapsız başla</div></div>
<div style="width:360px;height:470px;margin-top:60px;overflow:hidden;border-radius:36px 36px 0 0;box-shadow:0 30px 80px rgba(0,0,0,.6)"><img src="data:image/png;base64,${fs.readFileSync(OUT+'/ios/01.png').toString('base64')}" style="width:417px;margin:-170px 0 0 -28px"></div></body></html>`);
await p.screenshot({path:`${OUT}/android/feature-graphic.png`});
console.log('hatalar:',errs.length?errs:'yok'); await b.close(); srv.close();
