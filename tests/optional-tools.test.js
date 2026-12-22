import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { assistReportReview, normalizeCounts } from "../src/ai.js";
import { queuePrivatePreview, runPreviewCleanup } from "../src/preview-timer.js";
import { createTelegram } from "../src/telegram.js";
import { createWorker } from "../src/index.js";
import { callbackAction, handlePrivateAdmin } from "../src/admin.js";

function fixture(){
  const local=new DatabaseSync(":memory:");
  for(const n of ["0001_init.sql","0002_policy_audit.sql","0003_optional_tools.sql"])local.exec(readFileSync(new URL("../migrations/"+n,import.meta.url),"utf8"));
  const DB={prepare(sql){return {bind(...args){const s=local.prepare(sql);return{async first(){return s.get(...args)??null},async run(){return{meta:{changes:Number(s.run(...args).changes)}}},async all(){return{results:s.all(...args)}}};}}}};
  local.prepare("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(?,?,?,?,?,?)").run(100,"-123",17,"987654321","unsafe",0);
  return {local,DB};
}
const now=Date.UTC(2026,11,22,10);
test("AI disabled by default and does not reserve budget",async()=>{
  const {DB,local}=fixture();
  const result=await assistReportReview({DB,AI:{run(){throw Error("must not invoke")}}},"-123",now);
  assert.equal(result.mode,"rule-based");
  assert.equal(result.priority,"URGENT");
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM ai_daily_budget").get().n,0);
});
test("AI gets anonymous aggregate counts only and cannot downgrade urgent reports",async()=>{
  const {DB}=fixture();
  const result=await assistReportReview({DB,AI_ENABLED:"true",AI:{async run(model,opts){
    assert.match(model,/llama/);
    assert.match(opts.prompt,/"unsafe":1/);
    assert.doesNotMatch(opts.prompt,/987654321|-123/);
    return {response:"STANDARD"};
  }}},"-123",now);
  assert.equal(result.mode,"AI-assisted aggregate review");
  assert.equal(result.priority,"URGENT");
});
test("AI output is allowlisted and invalid or failed responses use deterministic fallback",async()=>{
  const {DB}=fixture();
  for(const run of [async()=>({response:"arbitrary unsafe instructions"}), async()=>{throw Error("offline")}]) {
    const result=await assistReportReview({DB,AI_ENABLED:"true",AI:{run}},"-123",now);
    assert.match(result.mode,/rule-based/);
    assert.doesNotMatch(result.text,/arbitrary/);
  }
});
test("AI has one global hard daily cap across concurrent requests",async()=>{
  const {DB,local}=fixture();let calls=0;
  const env={DB,AI_ENABLED:"true",AI:{async run(){calls++;return{response:"URGENT"}}}};
  await Promise.all(Array.from({length:15},()=>assistReportReview(env,"-123",now)));
  assert.equal(calls,10);
  assert.equal(local.prepare("SELECT used FROM ai_daily_budget").get().used,10);
  const result=await assistReportReview(env,"-123",now);
  assert.equal(result.mode,"daily cap reached");
  await assistReportReview(env,"-123",now+86400000);
  assert.equal(calls,11);
});
test("AI counts are bounded and no pending reports do not trigger inference",async()=>{
  const {DB}=fixture();
  assert.deepEqual(normalizeCounts([{category:"unsafe",n:1000000},{category:"constructor",n:9},{category:"spam",n:-1}]),{unsafe:999,spam:0,harassment:0,other:0});
  const result=await assistReportReview({DB,AI_ENABLED:"true",AI:{run(){throw Error("must not invoke")}}},"-456",now);
  assert.equal(result.priority,"EMPTY");
});
test("temporary previews default off and cannot target a group",async()=>{
  const {DB}=fixture();
  const noCall=async()=>{throw Error("must not call")};
  assert.equal((await queuePrivatePreview({DB},noCall,42,now)).queued,false);
  assert.equal((await queuePrivatePreview({DB,PREVIEW_TIMER_ENABLED:"true"},noCall,-123,now)).queued,false);
});
test("only a verified outgoing private synthetic preview is queued",async()=>{
  const {DB,local}=fixture();
  const env={DB,PREVIEW_TIMER_ENABLED:"true"};
  const result=await queuePrivatePreview(env,async(method,body)=>{
    assert.equal(method,"sendMessage");assert.equal(body.chat_id,42);
    assert.match(body.text,/Synthetic sample only/);
    return {chat:{type:"private",id:42},from:{is_bot:true},message_id:77};
  },42,now);
  assert.equal(result.queued,true);
  assert.equal(local.prepare("SELECT due_at FROM private_preview_jobs").get().due_at,now+600000);
  for(const message of [
    {chat:{type:"supergroup",id:-123},from:{is_bot:true},message_id:99},
    {chat:{type:"private",id:43},from:{is_bot:true},message_id:99},
    {chat:{type:"private",id:42},from:{is_bot:false},message_id:99}
  ]) assert.equal((await queuePrivatePreview(env,async()=>message,42,now)).queued,false);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM private_preview_jobs").get().n,1);
});
test("cleanup schedules private test samples only and never replays a claimed deletion",async()=>{
  const {DB,local}=fixture();const env={DB,PREVIEW_TIMER_ENABLED:"true"};
  await queuePrivatePreview(env,async()=>({chat:{type:"private",id:42},from:{is_bot:true},message_id:77}),42,now);
  let calls=0;
  const tg=async(method,body)=>{calls++;assert.deepEqual(body,{chat_id:42,message_id:77});assert.equal(method,"deleteMessage");return true};
  await runPreviewCleanup(env,tg,now+599999);
  assert.equal(calls,0);
  await Promise.all([runPreviewCleanup(env,tg,now+600000),runPreviewCleanup(env,tg,now+600000)]);
  assert.equal(calls,1);
  assert.equal(local.prepare("SELECT state FROM private_preview_jobs").get().state,"deleted");
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM reports").get().n,1);
});
test("cleanup expires old messages and marks uncertainty without retry",async()=>{
  const {DB,local}=fixture();const env={DB,PREVIEW_TIMER_ENABLED:"true"};
  const preview=id=>async()=>({chat:{type:"private",id:42},from:{is_bot:true},message_id:id});
  await queuePrivatePreview(env,preview(71),42,now);
  await queuePrivatePreview(env,preview(72),42,now+47*3600000);
  const calls=[];const tg=async(method,body)=>{calls.push(body.message_id);throw Error("uncertain")};
  await runPreviewCleanup(env,tg,now+48*3600000);
  await runPreviewCleanup(env,tg,now+48*3600000+1000);
  assert.deepEqual(calls,[72]);
  assert.deepEqual(local.prepare("SELECT state FROM private_preview_jobs ORDER BY job_id").all().map(x=>x.state),["expired","failed"]);
});
test("deleteMessage API rejects all negative IDs and invalid targets",async()=>{
  const calls=[];
  const api=createTelegram("1:test-token",async(url,opts)=>{calls.push(JSON.parse(opts.body));return new Response(JSON.stringify({ok:true,result:true}),{status:200})});
  for(const body of [{chat_id:-123,message_id:1},{chat_id:42,message_id:0},{chat_id:"42",message_id:1}]) await assert.rejects(api("deleteMessage",body),/Unsupported/);
  assert.equal(calls.length,0);
  assert.equal(await api("deleteMessage",{chat_id:42,message_id:2}),true);
});
test("verification demo callbacks do not modify real membership",async()=>{
  const env={ALLOWED_CHAT_IDS:"-123"};
  const query={id:"q",from:{id:42},message:{chat:{type:"private",id:42},from:{is_bot:true}},data:"itz:a:verifydemo:-123"};
  const calls=[];
  const tg=async(method,body)=>{calls.push({method,body});return method==="getChatMember"?{status:"administrator"}:{}};
  await handlePrivateAdmin(callbackAction(query,env),env,tg);
  assert.deepEqual(calls.map(x=>x.method),["getChatMember","answerCallbackQuery","sendMessage"]);
  assert.match(calls.at(-1).body.text,/no group access changes/);
  await handlePrivateAdmin(callbackAction({...query,data:"itz:a:verifyok:-123"},env),env,tg);
  assert.match(calls.at(-1).body.text,/no real membership/);
});
test("scheduled handler skips optional tasks when disabled",async()=>{
  const worker=createWorker(()=>{throw Error("must not instantiate Telegram")});
  await worker.scheduled({scheduledTime:now},{DB:{prepare(){throw Error("must not query")}}});
});
