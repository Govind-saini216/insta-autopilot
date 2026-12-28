import { chromium } from "playwright-core"; import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const ROOT=process.cwd(); const [,, sid, ...ts]=process.argv;
const srv=http.createServer((q,r)=>{const p=path.join(ROOT,decodeURIComponent(new URL(q.url,"http://x").pathname)); if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end();} r.writeHead(200,{"content-type":p.endsWith(".js")?"text/javascript":p.endsWith(".html")?"text/html":"application/octet-stream"}); fs.createReadStream(p).pipe(r);}).listen(8811);
const b=await chromium.launch({executablePath:"/usr/bin/google-chrome",args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--no-sandbox"]});
const pg=await b.newPage({viewport:{width:1080,height:1920}}); pg.on("pageerror",e=>console.log("ERR",e.message)); pg.on("console",m=>m.type()==="error"&&console.log("CONSOLE",m.text()));
await pg.goto(`http://127.0.0.1:8811/story/index.html?s=/out/t/${sid}.json&t=/out/t/${sid.split("_")[0]}/timing.json`);
await pg.waitForFunction("window.__ready===true",null,{timeout:60000});
for(const t of ts){await pg.evaluate(`window.__frame(${t})`); await pg.screenshot({path:`out/t/${sid}_${t}.jpg`,type:"jpeg",quality:80});}
await b.close(); srv.close();
