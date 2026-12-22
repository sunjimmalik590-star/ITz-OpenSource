import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdirSync,readFileSync } from "node:fs";
import { reportStatusRoute,reportStatus,safetyBacklog } from "../src/report-status.js";
import { SAFETY_LANGUAGES,safetyGuide } from "../src/safety-guide.js";
import { callbackAction,handlePrivateAdmin } from "../src/admin.js";
import { createWorker } from "../src/index.js";

const SECRET="test-only-report-status-secret";
const config={ALLOWED_CHAT_IDS:"-123,-456",WEBHOOK_SECRET:SECRET};
const msg=(text="/reportstatus -123 1",actor=42)=>({
  message_id:12,chat:{id:actor,type:"private"},from:{id:actor},text,
  entities:[{type:"bot_command",offset:0,length:text.split(" ")[0].length}]
});
const command={name:"reportstatus",argument:"-123 1"};
function fixture(t){
  const local=new DatabaseSync(":memory:");
  t.after(()=>local.close());
  for(const file of readdirSync(new URL("../migrations/",import.meta.url)).sort()){
    local.exec(readFileSync(new URL("../migrations/"+file,import.meta.url),"utf8"));
  }
  local.exec("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(10,'-123',87654321,'42','unsafe',1),(11,'-456',98765432,'42','spam',2),(12,'-123',12345678,'99','spam',3),(13,'-123',77777777,'42','other',4)");
  const DB={prepare(sql){return{bind(...args){const stmt=local.prepare(sql);return{
    async first(){return stmt.get(...args)??null},
    async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}
  }}}}};
  const calls=[];
  const tg=async(method,body)=>{calls.push({method,body});if(method==="getChatMember")return{status:"administrator"};return{};};
  return {local,DB,calls,tg};
}
test("status route is private, self-owned and explicitly scoped",()=>{
  assert.deepEqual(reportStatusRoute(msg(),command,config),{chatId:-123,reportId:1,userId:42});
  for(const m of [{...msg(),chat:{id:-123,type:"supergroup"}},{...msg(),chat:{id:99,type:"private"}},{...msg(),from:{id:42,is_bot:true}},{...msg(),sender_chat:{id:-123}}])
    assert.equal(reportStatusRoute(m,command,config),null);
  for(const argument of ["-999 1","-123 -1","-123 0","-123 1 extra","-123 99999999999999999999"])
    assert.equal(reportStatusRoute(msg(),{...command,argument},config),null);
});
test("reporter can check own pending and resolved report without content references",async t=>{
  const {local,DB,calls,tg}=fixture(t);
  await reportStatus({chatId:-123,reportId:1,userId:42},{...config,DB},tg);
  assert.match(calls.at(-1).body.text,/pending review/);
  assert.doesNotMatch(calls.at(-1).body.text,/87654321|unsafe|-123/);
  assert.equal(calls.at(-1).body.chat_id,42);
  local.exec("UPDATE reports SET closed_at=100,closed_by='99' WHERE report_id=4");
  await reportStatus({chatId:-123,reportId:4,userId:42},{...config,DB},tg);
  assert.match(calls.at(-1).body.text,/resolved/);
});
test("other reporters and mismatched chats are indistinguishable from missing reports",async t=>{
  const {DB,calls,tg}=fixture(t);
  for(const route of [{chatId:-123,reportId:1,userId:99},{chatId:-123,reportId:2,userId:42},{chatId:-123,reportId:999,userId:42}])
    await reportStatus(route,{...config,DB},tg);
  assert.ok(calls.every(c=>c.body.text==="No matching report available for this account."));
  await reportStatus({chatId:-999,reportId:1,userId:42},{...config,DB:{prepare(){throw Error("denied")}}},tg);
  assert.equal(calls.length,3);
});
test("status webhook deduplicates and never sends to a group",async t=>{
  const {DB,calls,tg}=fixture(t);
  const worker=createWorker(()=>tg);
  const req=(update)=>new Request("https://example.test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":SECRET},body:JSON.stringify(update)});
  const env={...config,DB};
  await worker.fetch(req({update_id:100,message:msg()}),env);
  await worker.fetch(req({update_id:100,message:msg()}),env);
  await worker.fetch(req({update_id:101,message:{...msg(),chat:{id:-123,type:"supergroup"}}}),env);
  assert.equal(calls.length,1);
  assert.equal(calls[0].body.chat_id,42);
});
test("safety backlog counts only current group, includes held and aged pending reports",async t=>{
  const {DB,local}=fixture(t);
  assert.deepEqual(await safetyBacklog(DB,"-123",86400003),{pending:3,held:1,older:2});
  assert.deepEqual(await safetyBacklog(DB,"-456",86400003),{pending:1,held:0,older:1});
  local.exec("UPDATE reports SET closed_at=10,closed_by='42' WHERE report_id=3");
  assert.deepEqual(await safetyBacklog(DB,"-123",86400003),{pending:2,held:1,older:1});
});
test("new admin backlog button checks authorization and reveals only aggregate data",async t=>{
  const {DB,calls,tg}=fixture(t);
  const q={id:"test",data:"itz:a:backlog:-123",from:{id:42},message:{chat:{type:"private",id:42},from:{is_bot:true}}};
  const route=callbackAction(q,config);
  await handlePrivateAdmin(route,{...config,DB},tg);
  assert.match(calls.at(-1).body.text,/Independent safety review hold: 1/);
  assert.doesNotMatch(calls.at(-1).body.text,/87654321|98765432|12345678/);
  await handlePrivateAdmin(route,{...config,DB:{prepare(){throw Error("must not query")}}},async(method,body)=>{if(method==="getChatMember")return{status:"member"};assert.equal(method,"answerCallbackQuery");assert.equal(body.show_alert,true);});
  assert.equal(callbackAction({...q,data:"itz:a:backlog:-999"},config),null);
});
test("safety guide supports 15 static localized texts and safe language fallback",()=>{
  assert.equal(SAFETY_LANGUAGES.length,15);
  assert.equal(new Set(SAFETY_LANGUAGES.map(safetyGuide)).size,15);
  assert.match(safetyGuide("bn-BD"),/সম্মতি/);
  for(const lang of SAFETY_LANGUAGES)assert.match(safetyGuide(lang),/\/report unsafe/);
  for(const lang of ["__proto__","constructor","<script>",null])assert.equal(safetyGuide(lang),safetyGuide("en"));
});
test("safety guide command uses locale and does not read report data",async t=>{
  const {DB,calls,tg}=fixture(t);
  const worker=createWorker(()=>tg);
  const message=msg("/safety ur");
  await worker.fetch(new Request("https://example.test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":SECRET},body:JSON.stringify({update_id:110,message})}),{...config,DB,PUBLIC_HELP_ENABLED:"true"});
  assert.equal(calls.at(-1).body.text,safetyGuide("ur"));
});
test("sixth migration rejects pre-closed inserts and inconsistent closure metadata",t=>{
  const {local}=fixture(t);
  assert.throws(()=>local.exec("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at,closed_at,closed_by) VALUES(100,'-123',4,'42','unsafe',1,2,'42')"),/must be pending/);
  for(const update of ["closed_at=20","closed_by='42'","closed_at=20,closed_by='invalid'","closed_at=0,closed_by='42'"])
    assert.throws(()=>local.exec("UPDATE reports SET "+update+" WHERE report_id=3"),/invalid closure/);
  local.exec("UPDATE reports SET closed_at=20,closed_by='42' WHERE report_id=3");
  assert.throws(()=>local.exec("UPDATE reports SET closed_at=NULL,closed_by=NULL WHERE report_id=3"),/immutable/);
  assert.throws(()=>local.exec("UPDATE reports SET closed_by='99' WHERE report_id=3"),/immutable/);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE event='report_resolved'").get().n,1);
});
