import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onboardingRoute,handleOnboarding } from "../src/onboarding.js";
import { createWorker } from "../src/index.js";
import { createTelegram } from "../src/telegram.js";
const now=Date.UTC(2026,11,22);
const settings={PUBLIC_HELP_ENABLED:"true",REGISTRATION_ENABLED:"true",WEBHOOK_SECRET:"sample-secret-for-tests-only",ALLOWED_CHAT_IDS:"-123"};
function fixture(){
  const local=new DatabaseSync(":memory:");
  for(const n of ["0001_init.sql","0002_policy_audit.sql","0003_optional_tools.sql","0004_registration.sql"])local.exec(readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8"));
  const DB={prepare(sql){return {bind(...args){const s=local.prepare(sql);return {async first(){return s.get(...args)??null},async run(){return {meta:{changes:Number(s.run(...args).changes)}}},async all(){return {results:s.all(...args)}}};}}}};
  const calls=[];
  const tg=(role="administrator",type="supergroup")=>async(method,body)=>{
    calls.push({method,body});if(method==="getChat")return{type,id:Number(body.chat_id)};
    if(method==="getMe")return{id:555};
    if(method==="getChatMember")return {status:body.user_id===555||body.user_id==="555"?"administrator":role};
    return {};
  };
  return {local,DB,calls,tg};
}
const message=(text,user=42)=>({message_id:9,chat:{type:"private",id:user},from:{id:user,language_code:"bn"},text,entities:[{type:"bot_command",offset:0,length:text.split(" ")[0].length}]});
const cmd=(name,argument="")=>({name,argument});
const route=(name,argument="",user=42)=>onboardingRoute(message("/"+name,user),cmd(name,argument),settings);
test("private help responds without reading private records",async()=>{
  const {tg,calls}=fixture();
  await handleOnboarding(route("start"),{...settings,DB:{prepare(){throw Error("must not query")}}},tg());
  assert.match(calls.at(-1).body.text,/কমিউনিটি/);
  assert.equal(calls.at(-1).body.chat_id,42);
});
test("intake rejects mismatched actor, private bot, group commands and flag off",()=>{
  const m=message("/start");
  assert.equal(onboardingRoute(m,cmd("start"),{}),null);
  assert.equal(onboardingRoute({...m,chat:{type:"private",id:43}},cmd("start"),settings),null);
  assert.equal(onboardingRoute({...m,chat:{type:"supergroup",id:-123}},cmd("start"),settings),null);
  assert.equal(onboardingRoute({...m,from:{id:42,is_bot:true}},cmd("start"),settings),null);
});
test("registration disabled by default; malformed requests are rejected before DB/API calls",async()=>{
  const {tg,calls}=fixture();const DB={prepare(){throw Error("must not query")}};
  await handleOnboarding(route("requestchat","-456 confirm"),{...settings,DB,REGISTRATION_ENABLED:"false"},tg());
  assert.match(calls.at(-1).body.text,/disabled/);
  await handleOnboarding(route("requestchat","-456"),{...settings,DB},tg());
  assert.match(calls.at(-1).body.text,/Invalid request/);
  assert.equal(calls.filter(c=>c.method==="getChat").length,0);
});
test("registration verifies group type and both administrator roles",async()=>{
  const {DB,local,tg,calls}=fixture();
  await handleOnboarding(route("requestchat","-456 confirm"),{...settings,DB},tg("member"),now);
  await handleOnboarding(route("requestchat","-456 confirm",43),{...settings,DB},tg("administrator","channel"),now);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM registration_requests").get().n,0);
  assert.match(calls.at(-1).body.text,/membership must be verified/);
});
test("valid registration records a pending request only; never mutates allowlist",async()=>{
  const {DB,local,tg,calls}=fixture();const env={...settings,DB};
  await handleOnboarding(route("requestchat","-456 confirm"),env,tg(),now);
  const row=local.prepare("SELECT * FROM registration_requests").get();
  assert.deepEqual({...row},{chat_id:"-456",created_at:now,state:"pending_review"});
  assert.equal(env.ALLOWED_CHAT_IDS,"-123");
  assert.match(calls.at(-1).body.text,/No group management/);
  await handleOnboarding(route("requestchat","-456 confirm"),env,tg(),now);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM registration_requests").get().n,1);
  assert.ok(calls.every(c=>["getChat","getMe","getChatMember","sendMessage"].includes(c.method)));
});
test("pending status only for current administrator; no requester identity stored",async()=>{
  const {DB,local,tg,calls}=fixture();const env={...settings,DB};
  await handleOnboarding(route("requestchat","-456 confirm"),env,tg(),now);
  await handleOnboarding(route("requeststatus","-456",43),env,tg("member"),now);
  assert.match(calls.at(-1).body.text,/membership must be verified/);
  await handleOnboarding(route("requeststatus","-456",43),env,tg(),now);
  assert.match(calls.at(-1).body.text,/pending independent review/);
  assert.doesNotMatch(JSON.stringify(local.prepare("SELECT * FROM registration_attempts").all()),/"actor_key":"42"/);
});
test("per-requester and global registration caps enforce concurrent limits",async()=>{
  const {DB,local,tg,calls}=fixture();const env={...settings,DB};
  await Promise.all(Array.from({length:5},()=>handleOnboarding(route("requestchat","-456 confirm"),env,tg(),now)));
  assert.equal(local.prepare("SELECT SUM(used) AS n FROM registration_attempts").get().n,3);
  assert.equal(calls.filter(c=>c.method==="getChat").length,3);
  await Promise.all(Array.from({length:40},(_,i)=>handleOnboarding(route("requestchat","-456 confirm",100+i),env,tg(),now)));
  assert.equal(local.prepare("SELECT SUM(used) AS n FROM registration_attempts").get().n,30);
  assert.equal(calls.filter(c=>c.method==="getChat").length,30);
});
test("webhook routes private start, but a pending group remains ignored",async()=>{
  const {DB,tg,calls}=fixture();const env={...settings,DB};
  const worker=createWorker(()=>tg());
  const req=(id,message)=>new Request("https://example.test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":env.WEBHOOK_SECRET},body:JSON.stringify({update_id:id,message})});
  await worker.fetch(req(1,message("/start")),env);
  assert.match(calls.at(-1).body.text,/কমিউনিটি/);
  await worker.fetch(req(2,message("/requestchat -456 confirm")),env);
  assert.match(calls.at(-1).body.text,/pending|review/);
  const before=calls.length;
  await worker.fetch(req(3,{...message("/help"),chat:{type:"supergroup",id:-456}}),env);
  assert.equal(calls.length,before);
});
test("Telegram API allowlist includes read-only group metadata and still blocks distribution",async()=>{
  const api=createTelegram("1:test-token",async()=>new Response(JSON.stringify({ok:true,result:{type:"supergroup"}})));
  assert.deepEqual(await api("getChat",{chat_id:-123}),{type:"supergroup"});
  for(const method of ["forwardMessage","copyMessage","approveChatJoinRequest"])await assert.rejects(api(method,{}),/Unsupported/);
});
