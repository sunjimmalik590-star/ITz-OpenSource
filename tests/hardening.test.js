import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { createWorker } from "../src/index.js";
import staging from "../src/staging.js";
import { allowedChat, getCommand } from "../src/security.js";
import { handleMessage } from "../src/moderation.js";
const SECRET="test-only-secret-for-hardening";
const msg=(text="/help")=>({message_id:9,chat:{id:-123,type:"supergroup"},from:{id:42},text,entities:[{type:"bot_command",offset:0,length:text.split(" ")[0].length}]});
const req=(payload)=>new Request("https://example.test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":SECRET},body:JSON.stringify(payload)});
const trap=new Proxy({}, {get(){throw Error("staging must not read bindings")}});
test("staging health exposes only version and disabled integration",async()=>{
  const res=await staging.fetch(new Request("https://example.test/health"),trap);
  assert.deepEqual(await res.json(),{status:"ok",version:"0.7.0",mode:"staging",telegram:"disabled"});
  assert.equal(res.headers.get("cache-control"),"no-store");
});
test("staging blocks even apparently authenticated Telegram requests",async()=>{
  assert.equal((await staging.fetch(req({update_id:1,message:msg()}),trap)).status,503);
});
test("staging rejects unrelated routes without reading bindings",async()=>{
  assert.equal((await staging.fetch(new Request("https://example.test/admin"),trap)).status,404);
  await staging.scheduled({},trap);
});
test("allowlist refuses invalid positive group IDs",()=>assert.equal(allowedChat({type:"group",id:123},"123,-123"),false));
test("malformed entities and incorrect command span fail closed",()=>{
  for(const entities of [{},[null],[{type:"bot_command",offset:0,length:2}],[{type:"bot_command",offset:1,length:5}]])
    assert.equal(getCommand({...msg(),entities},"testbot"),null);
  assert.equal(getCommand({...msg(),text:" /help"},"testbot"),null);
});
test("invalid actor, negative update and message IDs never claim DB or call Telegram",async()=>{
  let touches=0;
  const worker=createWorker(()=>{touches++;throw Error("unexpected")});
  const env={DB:{prepare(){touches++;throw Error("unexpected")}},WEBHOOK_SECRET:SECRET,ALLOWED_CHAT_IDS:"-123"};
  const bad=[{update_id:-1,message:msg()},{update_id:2,message:{...msg(),message_id:0}},
    {update_id:3,message:{...msg(),from:{id:-1}}},{update_id:4,message:msg(),callback_query:{}},
    {update_id:5,message:{...msg(),entities:{}}}];
  for(const u of bad)assert.equal((await worker.fetch(req(u),env)).status,200);
  assert.equal(touches,0);
});
function fixture(){
  const local=new DatabaseSync(":memory:");
  for(const name of readdirSync(new URL("../migrations/",import.meta.url)).sort())
    local.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
  const db={prepare(sql){return{bind(...args){return{async first(){return local.prepare(sql).get(...args)},async run(){return{meta:{changes:local.prepare(sql).run(...args).changes}}}}}}}};
  local.exec("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(10,'-123',7,'42','unsafe',100),(11,'-123',8,'42','spam',101)");
  return {local,db};
}
test("fifth migration protects references and blocks routine unsafe closure",()=>{
  const {local}=fixture();
  assert.throws(()=>local.exec("UPDATE reports SET category='other' WHERE report_id=1"),/immutable/);
  assert.throws(()=>local.exec("UPDATE reports SET reported_message_id=99 WHERE report_id=1"),/immutable/);
  assert.throws(()=>local.exec("UPDATE reports SET closed_at=200,closed_by='42' WHERE report_id=1"),/independent safety review/);
  assert.equal(local.prepare("SELECT closed_at FROM reports WHERE report_id=1").get().closed_at,null);
  local.close();
});
test("unsafe report cannot be routinely closed by an administrator; normal closure still audits",async()=>{
  const {local,db}=fixture();let last;
  const tg=async(method,body)=>{if(method==="getChatMember")return{status:"administrator"};last=body.text;return{};};
  await handleMessage(msg("/resolve 1"),1,{DB:db},tg);
  assert.match(last,/independent review/);
  assert.equal(local.prepare("SELECT closed_at FROM reports WHERE report_id=1").get().closed_at,null);
  await handleMessage(msg("/resolve 2"),2,{DB:db},tg);
  assert.match(last,/Report resolved/);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE event='report_resolved'").get().n,1);
  local.close();
});
test("malformed report reference cannot write storage",async()=>{
  let last;
  await handleMessage({...msg("/report unsafe"),reply_to_message:{message_id:-7}},1,{DB:{prepare(){throw Error("bad reference")}}},async(method,body)=>{last=body.text;});
  assert.match(last,/Reply to a message/);
});
test("prototype language names fall back to normal help text",async()=>{
  let last;
  await handleMessage({...msg(),from:{id:42,language_code:"constructor"}},1,{},async(method,body)=>{last=body.text;});
  assert.equal(typeof last,"string");assert.match(last,/IT’z Safety/);
});
test("synthetic concurrent staging and rejected webhook requests make no external calls",async()=>{
  const requests=Array.from({length:1000},(_,i)=>i%2?new Request("https://example.test/health"):req({update_id:i,message:msg()}));
  const responses=await Promise.all(requests.map(r=>staging.fetch(r,trap)));
  assert.equal(responses.filter(r=>r.status===200).length,500);
  assert.equal(responses.filter(r=>r.status===503).length,500);
});
