import test from 'node:test';
import assert from 'node:assert/strict';

const memory=new Map();
globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
const profile={name:'Example',workType:'Remote',workStart:'09:00',workEnd:'17:00',sleepTime:'23:00',wakeTime:'07:00',breakMinutes:45,goals:['Sleep']};
const date='2026-12-23';

test('browser-only workflow persists, exports and deletes without a database',async()=>{
  memory.clear();
  globalThis.fetch=async()=>({json:async()=>({configured:false})});
  const {localRequest:call}=await import('../public/local-api.js?demo');
  assert.equal((await call('/api/state',date)).profile.onboarded,false);
  await call('/api/profile',date,profile);
  await call('/api/checkin',date,{sleepHours:5,stress:4});
  await call('/api/plan/generate',date,{});
  let state=await call('/api/state',date);
  assert.equal(state.plan.items.length,6);
  assert.equal(state.plan.items.find(i=>i.top).category,'sleep');
  assert.equal(state.plan.source,'demo');
  await call('/api/plan/item',date,{id:state.plan.items[0].id,status:'completed'});
  await call('/api/chat',date,{message:'How can I organise breaks?'});
  await call('/api/reminder',date,{type:'break',status:'completed'});
  await call('/api/practice',date,{routineId:'desk-mobility',seconds:90,finished:false});
  await call('/api/insights',date,{});
  state=await call('/api/state',date);
  assert.equal(state.week.summary.completed,1);
  assert.equal(state.week.summary.sleep,5);
  assert.equal(state.messages.length,2);
  assert.equal(state.week.practice.workout.seconds,90);
  assert.equal((await call('/api/export',date)).checkins.length,1);
  const {localRequest:reopened}=await import('../public/local-api.js?reopened');
  assert.equal((await reopened('/api/state',date)).profile.name,'Example');
  await reopened('/api/delete',date,{});
  assert.equal((await reopened('/api/state',date)).profile.onboarded,false);
});

test('optional AI only receives routine data after consent and falls back on failure',async()=>{
  memory.clear();const requests=[];
  globalThis.fetch=async(url,options)=>{
    if(!options?.method || options.method==='GET') return {json:async()=>({configured:true})};
    const body=JSON.parse(options.body);requests.push(body);
    if(body.type==='plan') return {ok:true,json:async()=>({ok:true,result:{items:body.data.suggested}})};
    if(body.type==='chat') return {ok:true,json:async()=>({ok:true,result:{reply:'A brief pause may fit your routine.'}})};
    throw Error('Unavailable');
  };
  const {localRequest:call}=await import('../public/local-api.js?ai');
  await call('/api/profile',date,profile);
  await call('/api/plan/generate',date,{});
  assert.equal(requests.length,0);
  await call('/api/profile',date,{...profile,aiConsent:true});
  await call('/api/checkin',date,{sleepHours:7});
  await call('/api/plan/generate',date,{});
  assert.equal((await call('/api/state',date)).plan.source,'ai');
  await call('/api/chat',date,{message:'How should I plan breaks?'});
  assert.equal((await call('/api/state',date)).messages.at(-1).source,'ai');
  await call('/api/insights',date,{});
  assert.equal((await call('/api/state',date)).week.observation.fallback,true);
});