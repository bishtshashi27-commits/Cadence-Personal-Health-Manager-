import { createAIService } from '../ai-service.mjs';

const instructions={
  plan:'Return {"items":[{"category":"break|sleep|movement|stress|nutrition|balance","title":"short activity","time":"HH:MM","reason":"short explanation","priority":"High|Medium|Low"}]}. Include exactly one of each category, six total. Schedule work activities within work hours.',
  chat:'Return {"reply":"brief helpful response"}. Use only supplied facts. Suggest changes in text only. Never claim to have changed a plan.',
  insights:'Return {"observations":["short observation"]}. Give at most four observations based only on supplied data. Note sparse data.',
  check:'Return {"reply":"hello"}.'
};
function send(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function readBody(req) {
  if(req.body!==undefined) {
    const value=typeof req.body==='string'?req.body:JSON.stringify(req.body);
    if(value.length>48000) throw Error();
    return JSON.parse(value);
  }
  let text='';
  for await(const chunk of req) {text+=chunk;if(text.length>48000) throw Error();}
  return JSON.parse(text);
}
export default async function handler(req,res) {
  const key=process.env.CADENCE_AI_ENABLED==='true' ? (process.env.OPENAI_API_KEY||'') : '';
  if(req.method==='GET') return send(res,200,{configured:!!key.trim()});
  if(req.method!=='POST') return send(res,405,{error:'Method not allowed.'});
  if(!key.trim()) return send(res,503,{ok:false,error:'Live AI is not configured.'});
  try {
    const {type,data}=await readBody(req);
    if(!Object.hasOwn(instructions,type) || !data || typeof data!=='object') return send(res,400,{ok:false,error:'Invalid request.'});
    const service=createAIService({key,model:process.env.OPENAI_MODEL||'gpt-4o-mini'});
    const result=await service.ask(instructions[type],type==='check'?{task:'connection check'}:data);
    return send(res,200,{ok:true,result});
  } catch {return send(res,503,{ok:false,error:'Live AI is unavailable.'});}
}