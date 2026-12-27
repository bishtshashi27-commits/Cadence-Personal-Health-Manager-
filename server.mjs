import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {existsSync} from 'node:fs';
import ai from './api/ai.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
if(existsSync(path.join(root,'.env'))) process.loadEnvFile(path.join(root,'.env'));
const files=new Set(['index.html','app.js','local-api.js','planner.js','integrations.js','practices.js','calendar-import.js','styles.css','mark.svg']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api/ai') return await ai(req,res);
    const name=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(!files.has(name)) {res.writeHead(404);return res.end('Not found');}
    res.writeHead(200,{'Content-Type':types[path.extname(name)]});
    res.end(await readFile(path.join(root,'public',name)));
  } catch {if(!res.headersSent) res.writeHead(500);res.end('Unable to complete request.');}
}).listen(Number(process.env.PORT||3001),'127.0.0.1',()=>console.log('Cadence browser edition is running on http://localhost:'+(process.env.PORT||3001)));