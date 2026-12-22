import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { parseChatId, privateAction, callbackAction, handlePrivateAdmin, renderPreview, permissionSummary } from "../src/admin.js";
import { runMaintenance } from "../src/maintenance.js";
import { createWorker } from "../src/index.js";
import { createTelegram } from "../src/telegram.js";

const env={ALLOWED_CHAT_IDS:"-123,-456",ALLOWED_CHANNEL_IDS:"-789",WEBHOOK_SECRET:"sample-secret-for-tests-only"};
const privateMessage=(text,id=42)=>({message_id:4,chat:{type:"private",id},from:{id:42},text,entities:[{type:"bot_command",offset:0,length:text.split(" ")[0].length}]});
const query=(data,id=42)=>({id:"callback-test",from:{id:42},message:{chat:{type:"private",id},from:{id:123,is_bot:true}},data});
function fixture(){
  const local=new DatabaseSync(":memory:");
  for(const name of ["0001_init.sql","0002_policy_audit.sql"])local.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
  const DB={prepare(sql){return {bind(...args){const s=local.prepare(sql);return {async first(){return s.get(...args)??null},async run(){return {meta:{changes:Number(s.run(...args).changes)}}},async all(){return {results:s.all(...args)}}};}}}};
  local.prepare("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(?,?,?,?,?,?)").run(100,"-123",17,"987654321","unsafe",0);
  local.prepare("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(?,?,?,?,?,?)").run(101,"-456",18,"555555555","spam",0);
  const calls=[];
  const tg=(role="administrator")=>async (method,body)=>{
    calls.push({method,body});
    if(method==="getChatMember")return {status:role};
    if(method==="getMe")return {id:123};
    return {};
  };
  return {local,DB,calls,tg};
}
test("private admin accepts only exact negative authorized IDs",()=>{
  assert.equal(parseChatId("-123"),-123);
  for(const value of ["123","-001","-0","-123.0","-123 4","-999999999999999999999999999"])assert.equal(parseChatId(value),null);
  assert.deepEqual(privateAction(privateMessage("/admin -123"),{name:"admin",argument:"-123"},env),{action:"menu",id:-123,userId:42});
  assert.equal(privateAction(privateMessage("/admin -123",43),{name:"admin",argument:"-123"},env),null);
  assert.equal(privateAction(privateMessage("/admin -999"),{name:"admin",argument:"-999"},env),null);
  assert.equal(privateAction({chat:{type:"private"}},{name:"admin",argument:"-123"},env),null);
});
test("channel checks require a separate allowlist",()=>{
  assert.equal(privateAction(privateMessage("/channelcheck -123"),{name:"channelcheck",argument:"-123"},env),null);
  assert.equal(privateAction(privateMessage("/admin -789"),{name:"admin",argument:"-789"},env),null);
  assert.deepEqual(privateAction(privateMessage("/channelcheck -789"),{name:"channelcheck",argument:"-789"},env),{action:"channelcheck",id:-789,userId:42});
});
test("callbacks reject forged, foreign, disallowed and group-context actions",()=>{
  const valid=callbackAction(query("itz:a:stats:-123"),env);
  assert.deepEqual(valid,{action:"stats",id:-123,userId:42,callbackId:"callback-test"});
  for(const data of ["itz:a:delete:-123","itz:a:stats:-999","itz:a:stats:-123:extra","itz:a:stats:-789","a".repeat(65)])assert.equal(callbackAction(query(data),env),null);
  assert.equal(callbackAction(query("itz:a:stats:-123",43),env),null);
  assert.equal(callbackAction({...query("itz:a:stats:-123"),message:{chat:{type:"supergroup",id:-123},from:{is_bot:true}}},env),null);
  assert.equal(callbackAction({...query("itz:a:stats:-123"),message:{chat:{type:"private",id:42},from:{is_bot:false}}},env),null);
});
test("admin menu role is checked before any DB access and all buttons are scoped",async()=>{
  const {tg,calls}=fixture();
  const route=privateAction(privateMessage("/admin -123"),{name:"admin",argument:"-123"},env);
  const DB={prepare(){throw Error("must not query")}};
  await handlePrivateAdmin(route,{...env,DB},tg("member"));
  assert.match(calls.at(-1).body.text,/authorization/);
  await handlePrivateAdmin(route,{...env,DB},tg());
  const keyboard=calls.at(-1).body.reply_markup.inline_keyboard.flat();
  assert.equal(keyboard.length,11);
  assert.ok(keyboard.every(b=>b.callback_data.endsWith(":-123")&&b.callback_data.length<=64));
  assert.equal(calls.at(-1).body.chat_id,42);
});
test("callback rechecks role at click time and refuses unauthorized users",async()=>{
  const {tg,calls}=fixture();
  const DB={prepare(){throw Error("must not query")}};
  await handlePrivateAdmin(callbackAction(query("itz:a:stats:-123"),env),{...env,DB},tg("member"));
  assert.equal(calls.at(-1).method,"answerCallbackQuery");
  assert.equal(calls.at(-1).body.show_alert,true);
  assert.equal(calls.length,2);
});
test("private stats and triage remain group-scoped and disclose no reporter IDs",async()=>{
  const {tg,calls,DB}=fixture();
  await handlePrivateAdmin(callbackAction(query("itz:a:triage:-123"),env),{...env,DB},tg());
  assert.match(calls.at(-1).body.text,/unsafe: 1/);
  assert.doesNotMatch(calls.at(-1).body.text,/spam:|987654321|555555555/);
  assert.match(calls.at(-1).body.text,/not an AI verdict/);
  await handlePrivateAdmin(callbackAction(query("itz:a:stats:-123"),env),{...env,DB},tg());
  assert.equal(calls.at(-1).body.text,"Reports: 1 • pending: 1 • resolved: 0");
});
test("permission doctor is read-only and fails safely",async()=>{
  const {tg,calls}=fixture();
  assert.match(await permissionSummary(tg(),"-123"),/Administrator: yes/);
  assert.deepEqual(calls.map(c=>c.method),["getMe","getChatMember"]);
  assert.match(await permissionSummary(async()=>{throw Error("offline")},"-123"),/unavailable/);
});
test("channel check only invokes read methods plus private response",async()=>{
  const {tg,calls}=fixture();
  await handlePrivateAdmin(privateAction(privateMessage("/channelcheck -789"),{name:"channelcheck",argument:"-789"},env),env,tg());
  assert.deepEqual(calls.map(c=>c.method),["getChatMember","getMe","getChatMember","sendMessage"]);
  assert.equal(calls.at(-1).body.chat_id,42);
});
test("previews are static safe samples, with no arbitrary inserted text",()=>{
  assert.match(renderPreview("bn"),/স্বাগতম/);
  assert.match(renderPreview("ar"),/مرحباً/);
  assert.equal(renderPreview("<script>"),renderPreview("en"));
  assert.equal(renderPreview("constructor"),renderPreview("en"));
});
test("scheduled diagnostics default disabled and never purge records",async()=>{
  const {DB,local}=fixture();
  const logs=[];
  assert.deepEqual(await runMaintenance({DB:{prepare(){throw Error("disabled")}}},{log:s=>logs.push(s)}),{enabled:false});
  const result=await runMaintenance({DB,MAINTENANCE_ENABLED:"true"},{log:s=>logs.push(s)});
  assert.equal(result.pendingReports,2);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM reports").get().n,2);
  assert.equal(logs.length,1);
  assert.doesNotMatch(logs[0],/987654321|-123/);
});
test("webhook routes permitted private admin callback and denies unlisted callback without DB access",async()=>{
  const {tg,calls,DB}=fixture();
  const worker=createWorker(()=>tg());
  const request=(id,callback)=>new Request("https://example.test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":env.WEBHOOK_SECRET},body:JSON.stringify({update_id:id,callback_query:callback})});
  await worker.fetch(request(1,query("itz:a:stats:-999")),{...env,DB:{prepare(){throw Error("must not read")}}});
  assert.equal(calls.length,0);
  await worker.fetch(request(2,query("itz:a:stats:-123")),{...env,DB});
  await worker.fetch(request(2,query("itz:a:stats:-123")),{...env,DB});
  assert.equal(calls.filter(c=>c.method==="sendMessage").length,1);
  assert.equal(calls.at(-1).body.text,"Reports: 1 • pending: 1 • resolved: 0");
});
test("Telegram client excludes redistribution, automatic admission and unverified deletion",async()=>{
  const t=createTelegram("1:test-token",async()=>{throw Error("must not call")});
  for(const method of ["forwardMessage","copyMessage","approveChatJoinRequest","deleteMessage","banChatMember"])await assert.rejects(t(method,{}),/Unsupported/);
});

test("command manifest includes only routed command names and valid Telegram command lengths",async()=>{
  const {COMMANDS}=await import("../src/policy.js");
  const manifest=JSON.parse(readFileSync(new URL("../config/command-manifest.json",import.meta.url),"utf8"));
  for(const entry of [...manifest.group,...manifest.privateAdmin,...manifest.privateUser]){
    assert.ok(COMMANDS.includes(entry.command));
    assert.match(entry.command,/^[a-z0-9_]{1,32}$/);
    assert.ok(entry.description.length>=1&&entry.description.length<=256);
  }
});
