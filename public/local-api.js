import {defaults,validateProfile,validateCheckin,makePlan,focusPlan,fitCalendar,weeklySummary,demoReply,categories,minutes} from './planner.js';
import {deviceStatuses} from './integrations.js';
import {practices,practiceSeconds} from './practices.js';

const key='cadence-browser-v1';
const fresh=()=>({profile:{...defaults},checkins:{},plans:{},reminders:[],conversations:[],insights:{},practiceSessions:[],calendar:null});
function load() {
  let raw;
  try {raw=localStorage.getItem(key);} catch {throw Error('Browser storage is unavailable. Enable site storage to save your workspace.');}
  if(!raw) return fresh();
  try {const d=JSON.parse(raw);if(!d.profile || !d.checkins || !d.plans) throw Error();return {...fresh(),...d};}
  catch {throw Error('Saved browser data could not be read. Export or clear site data before starting again.');}
}
function save(d) {
  try {localStorage.setItem(key,JSON.stringify(d));}
  catch {throw Error('Browser storage is full or unavailable. Export your data and check browser storage settings.');}
}
const add=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const monday=date=>{const d=new Date(date+'T12:00:00Z');return add(date,-((d.getUTCDay()+6)%7));};
function week(d,date) {
  const start=monday(date),end=add(start,6),inWeek=x=>x.date>=start && x.date<=end;
  const checkins=Object.values(d.checkins).filter(inWeek).sort((a,b)=>a.date.localeCompare(b.date));
  const plans=Object.values(d.plans).filter(inWeek);
  const reminders=d.reminders.filter(inWeek),sessions=d.practiceSessions.filter(inWeek);
  const practice=Object.fromEntries(['workout','meditation'].map(type=>{
    const entries=sessions.filter(s=>s.type===type);
    return [type,{count:entries.length,seconds:entries.reduce((n,s)=>n+s.seconds,0)}];
  }));
  return {start,end,checkins,plans,summary:weeklySummary(checkins,plans,reminders),practice,observation:d.insights[start]||null};
}
let aiInfo={status:'unconfigured',detail:'Live AI is not configured on this deployment.'};
let checkedConfig;
async function aiCall(type,data={}) {
  try {
    const r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,data}),signal:AbortSignal.timeout(25000)});
    const result=await r.json();
    if(!r.ok || !result.ok) throw Error();
    aiInfo={status:'available',detail:null};
    return result.result;
  } catch {aiInfo={status:'unavailable',detail:'Live AI is unavailable. Standard guidance is still available.'};throw Error(aiInfo.detail);}
}
async function config() {
  if(!checkedConfig) checkedConfig=(async()=>{
    try {const r=await fetch('/api/ai',{signal:AbortSignal.timeout(5000)});const j=await r.json();if(j.configured) aiInfo={status:'unchecked',detail:'Live AI is configured and has not been checked yet.'};}
    catch {}
  })();
  await checkedConfig;
}
const canAI=d=>d.profile.aiConsent && ['unchecked','available'].includes(aiInfo.status);
function context(d,date) {
  const p=d.profile;
  return {profile:{workType:p.workType,workStart:p.workStart,workEnd:p.workEnd,sleepTime:p.sleepTime,wakeTime:p.wakeTime,breakMinutes:p.breakMinutes,goals:p.goals},
    checkin:d.checkins[date]||{},recentCheckins:Object.values(d.checkins).filter(c=>c.date<date).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,7),weekly:week(d,date).summary};
}
function invalidate(d,date){delete d.insights[monday(date)];}
export async function localRequest(path,date,body) {
  const d=load(); await config();
  const p=d.profile,c=d.checkins[date]||{},w=week(d,date);
  const cal=d.calendar ? {from:d.calendar.from,through:d.calendar.through,skipped:d.calendar.skipped,blocks:d.calendar.days[date]||[]} : null;
  if(path==='/api/state') return {profile:p,checkin:d.checkins[date]||null,plan:d.plans[date]||null,week:w,
    reminders:d.reminders.slice(-50).reverse(),practiceSessions:d.practiceSessions.slice(-100).reverse(),
    messages:d.conversations.slice(-60),aiAvailable:aiInfo.status==='available',aiStatus:aiInfo,
    hostedDemo:false,desktopAvailable:false,desktopFailed:false,devices:deviceStatuses(),calendar:cal};
  if(path==='/api/export') return {profile:p,checkins:Object.values(d.checkins),plans:Object.values(d.plans),
    reminders:d.reminders,conversations:d.conversations,insights:Object.values(d.insights),practiceSessions:d.practiceSessions,calendar:d.calendar};
  const b=body||{};
  if(path==='/api/ai/check') {
    if(aiInfo.status==='unconfigured') return aiInfo;
    try {await aiCall('check');} catch {}
    return aiInfo;
  }
  if(path==='/api/profile') d.profile=validateProfile(b);
  else if(path==='/api/checkin') {d.checkins[date]={date,...validateCheckin(b)};invalidate(d,date);}
  else if(path==='/api/plan/generate') {
    if(!p.onboarded) throw Error('Complete your profile first.');
    const recent=Object.values(d.plans).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,7).flatMap(x=>x.items);
    const history=context(d,date).recentCheckins;
    let items=makePlan(p,c,recent,history),source='demo',fallback=false;
    if(canAI(d)) {
      try {
        const result=await aiCall('plan',{...context(d,date),suggested:items,feedback:recent.filter(i=>i.status!=='pending').map(({category,status})=>({category,status}))});
        if(!Array.isArray(result.items)||result.items.length!==6||new Set(result.items.map(i=>i.category)).size!==6||
          result.items.some(i=>!categories.includes(i.category)||!Number.isFinite(minutes(i.time))||!['High','Medium','Low'].includes(i.priority)||
          typeof i.title!=='string'||typeof i.reason!=='string'||!i.title.trim()||!i.reason.trim()||
          (i.category!=='sleep'&&(minutes(i.time)<minutes(p.workStart)||minutes(i.time)>minutes(p.workEnd))))) throw Error();
        items=result.items.map((i,n)=>({category:i.category,title:i.title.slice(0,80),time:i.time,reason:i.reason.slice(0,220),priority:i.priority,id:String(n+1),status:'pending'})).sort((a,b)=>a.time.localeCompare(b.time));
        source='ai';
      } catch {fallback=true;aiInfo={status:'unavailable',detail:'Live AI is unavailable. Standard guidance is still available.'};}
    }
    const blocks=cal?.blocks||[];if(blocks.length) items=fitCalendar(items,blocks,p);
    d.plans[date]={date,items:focusPlan(items,c,p),source,fallback,calendarAdjusted:blocks.length>0};invalidate(d,date);
  } else if(path==='/api/plan/item') {
    const plan=d.plans[date],item=plan?.items.find(i=>i.id===b.id);
    if(!item) throw Error('Activity not found.');
    if(b.status!=null) {if(!['pending','completed','skipped'].includes(b.status)) throw Error('Invalid status.');item.status=b.status;}
    if(b.time!=null) {if(!Number.isFinite(minutes(b.time))) throw Error('Enter a valid time.');item.time=b.time;item.status='pending';}
    plan.items=focusPlan(plan.items.sort((a,b)=>a.time.localeCompare(b.time)),c,p);invalidate(d,date);
  } else if(path==='/api/chat') {
    if(typeof b.message!=='string'||!b.message.trim()||b.message.length>1000) throw Error('Enter a message up to 1,000 characters.');
    if(b.requestId && d.conversations.some(m=>m.requestId===b.requestId)) return {ok:true};
    let reply=demoReply(b.message,p,c,d.plans[date],w.summary),source='demo',fallback=false;
    if(canAI(d)) {
      try {const r=await aiCall('chat',{...context(d,date),plan:d.plans[date]?.items,history:d.conversations.slice(-8).map(({role,content})=>({role,content})),message:b.message});
        if(typeof r.reply!=='string'||!r.reply.trim()) throw Error();reply=r.reply.slice(0,1800);source='ai';}
      catch {fallback=true;}
    }
    const timestamp=new Date().toISOString();
    d.conversations.push({role:'user',content:b.message.trim(),requestId:b.requestId,timestamp},{role:'assistant',content:reply,source,fallback,requestId:b.requestId,timestamp});
    d.conversations=d.conversations.slice(-200);
  } else if(path==='/api/insights') {
    let observations=w.summary.observations,source='demo',fallback=false;
    if(canAI(d)&&observations.length) {
      try {const r=await aiCall('insights',{summary:w.summary,checkins:w.checkins});
        if(!Array.isArray(r.observations)||r.observations.some(x=>typeof x!=='string')) throw Error();
        observations=r.observations.slice(0,4).map(x=>x.slice(0,250));source='ai';}
      catch {fallback=true;}
    }
    d.insights[w.start]={week:w.start,observations,source,fallback};
  } else if(path==='/api/reminder') {
    if(!['completed','dismissed','snoozed'].includes(b.status)||!['break','movement'].includes(b.type)) throw Error('Invalid reminder.');
    d.reminders.push({date,type:b.type,status:b.status,at:new Date().toISOString()});invalidate(d,date);
  } else if(path==='/api/practice') {
    const r=practices.find(x=>x.id===b.routineId);
    if(!r||!Number.isInteger(b.seconds)||b.seconds<1||b.seconds>practiceSeconds(r)||typeof b.finished!=='boolean') throw Error('Enter a valid practice session.');
    d.practiceSessions.push({date,routineId:r.id,type:r.type,seconds:b.seconds,finished:b.finished,at:new Date().toISOString()});invalidate(d,date);
  } else if(path==='/api/calendar/import') {
    if(!b.days||typeof b.days!=='object'||Array.isArray(b.days)) throw Error('Invalid calendar import.');
    let count=0;
    for(const [day,blocks] of Object.entries(b.days)) {
      if(day<date||day>add(date,30)||!Array.isArray(blocks)) throw Error('Import must cover the next 31 days.');
      for(const x of blocks) {if(!Number.isInteger(x.start)||!Number.isInteger(x.end)||x.start<0||x.end>1440||x.start>=x.end) throw Error('Invalid busy time.');count++;}
    }
    if(count>1000) throw Error('Calendar contains too many busy periods.');
    d.calendar={from:date,through:add(date,30),days:b.days,skipped:Number(b.skipped||0),importedAt:new Date().toISOString()};
  } else if(path==='/api/calendar/clear') d.calendar=null;
  else if(path==='/api/delete') {try {localStorage.removeItem(key);} catch {throw Error('Could not delete browser data.');}return {ok:true};}
  else throw Error('Unknown action.');
  save(d);return {ok:true};
}