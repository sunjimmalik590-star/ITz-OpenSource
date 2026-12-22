import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { handleMessage } from "../src/moderation.js";
import { reviewInPrivate } from "../src/review.js";
import { getPolicy, formatRules, setPolicy, reportStats, parseReviewArgs } from "../src/policy.js";
import { createWorker } from "../src/index.js";

function fixture() {
  const local=new DatabaseSync(":memory:");
  for(const name of ["0001_init.sql","0002_policy_audit.sql"]) local.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
  const db={prepare(sql) {return {bind(...params){
    const statement=local.prepare(sql);
    return {
      async first(){return statement.get(...params)??null},
      async run(){return {meta:{changes:Number(statement.run(...params).changes)}}},
      async all(){return {results:statement.all(...params)}}
    };
  }}}};
  const calls=[];
  const tg=(role="administrator")=>async(method,body)=>{
    calls.push({method,body});
    if(method==="getChatMember")return {status:role};
    return {};
  };
  return {local,db,calls,tg};
}
const group=(text,id=-123)=>({message_id:50,chat:{type:"supergroup",id},from:{id:42,language_code:"en"},text,entities:[{type:"bot_command",offset:0,length:text.split(" ")[0].length}]});
const direct=(text)=>({...group(text),chat:{type:"private",id:42}});
function seed(local,chat="-123",id=100,category="unsafe"){
  local.prepare("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(?,?,?,?,?,?)").run(id,chat,1234,"987654321",category,1000);
}
test("migrations apply in order and strict policy preserves baseline",async()=>{
  const {db,local}=fixture();
  assert.equal(await getPolicy(db,"-123"),"standard");
  assert.match(formatRules("strict"),/no harassment, exploitation/);
  assert.match(formatRules("strict"),/no unsolicited contact/);
  assert.equal(await setPolicy(db,"-123","42","strict"),true);
  assert.equal(await getPolicy(db,"-123"),"strict");
  assert.equal(await getPolicy(db,"-456"),"standard");
  assert.equal(await setPolicy(db,"-123","42","strict"),false);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM admin_audit").get().n,1);
});
test("policy change denied for ordinary group member",async()=>{
  const {db,local,tg,calls}=fixture();
  await handleMessage(group("/policy strict"),1,{DB:db},tg("member"));
  assert.match(calls.at(-1).body.text,/requires current administrator/);
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM community_policy").get().n,0);
});
test("admin policies accept only fixed presets and produce an audit event atomically",async()=>{
  const {db,local,tg,calls}=fixture();
  await handleMessage(group("/policy anything else"),1,{DB:db},tg());
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM community_policy").get().n,0);
  await handleMessage(group("/policy strict"),2,{DB:db},tg());
  assert.match(calls.at(-1).body.text,/updated/);
  assert.equal(local.prepare("SELECT event FROM admin_audit").get().event,"policy_changed");
  await handleMessage(group("/policy standard"),3,{DB:db},tg());
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM admin_audit").get().n,2);
});
test("reports are scoped; closures are audited once; aggregate statistics have no identities",async()=>{
  const {db,local,tg,calls}=fixture();
  seed(local,"-123",100,"spam"); seed(local,"-456",101);
  assert.deepEqual(await reportStats(db,"-123"),{total:1,pending:1,resolved:0});
  await handleMessage(group("/resolve 2"),2,{DB:db},tg());
  assert.match(calls.at(-1).body.text,/No eligible pending report/);
  await handleMessage(group("/resolve 1"),3,{DB:db},tg());
  assert.match(calls.at(-1).body.text,/Report resolved/);
  await handleMessage(group("/resolve 1"),4,{DB:db},tg());
  assert.equal(local.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE event='report_resolved'").get().n,1);
  assert.deepEqual(await reportStats(db,"-123"),{total:1,pending:0,resolved:1});
  assert.deepEqual(await reportStats(db,"-456"),{total:1,pending:1,resolved:0});
  await handleMessage(group("/stats"),5,{DB:db},tg());
  assert.match(calls.at(-1).body.text,/pending: 0/);
  assert.doesNotMatch(calls.at(-1).body.text,/987654321/);
});
test("report insertion retains category and message reference, never original media or text",async()=>{
  const {db,local,tg}=fixture();
  const message={...group("/report spam"),reply_to_message:{message_id:70,text:"private content",document:{file_id:"private"}}};
  await handleMessage(message,100,{DB:db},tg("member"));
  const row=local.prepare("SELECT * FROM reports").get();
  assert.equal(row.reported_message_id,70);
  assert.equal(row.category,"spam");
  assert.doesNotMatch(JSON.stringify(row),/private content|file_id/);
});
test("private review blocks unauthorized users before report query",async()=>{
  const {tg,calls}=fixture();
  const DB={prepare(){throw new Error("must not query")}};
  const message=direct("/review -123 1");
  await reviewInPrivate(message,{argument:"-123 1"},{DB,ALLOWED_CHAT_IDS:"-123"},tg("member"));
  assert.match(calls.at(-1).body.text,/authorization/);
});
test("private review does not permit cross-chat query or expose reporter identity",async()=>{
  const {db,local,tg,calls}=fixture();
  seed(local,"-123",100); seed(local,"-456",101);
  const env={DB:db,ALLOWED_CHAT_IDS:"-123,-456"};
  await reviewInPrivate(direct("/review -123 2"),{argument:"-123 2"},env,tg());
  assert.match(calls.at(-1).body.text,/No matching report/);
  await reviewInPrivate(direct("/review -123 1"),{argument:"-123 1"},env,tg());
  assert.match(calls.at(-1).body.text,/Report #1/);
  assert.match(calls.at(-1).body.text,/Message reference: 1234/);
  assert.doesNotMatch(calls.at(-1).body.text,/987654321/);
  assert.equal(calls.at(-1).body.chat_id,42);
});
test("review rejects non-private or nonmatching actor chat",async()=>{
  const {db,tg,calls}=fixture();
  await reviewInPrivate(group("/review -123 1"),{argument:"-123 1"},{DB:db,ALLOWED_CHAT_IDS:"-123"},tg());
  await reviewInPrivate({...direct("/review -123 1"),chat:{type:"private",id:43}},{argument:"-123 1"},{DB:db,ALLOWED_CHAT_IDS:"-123"},tg());
  assert.equal(calls.length,0);
});
test("review argument validation is strict",()=>{
  assert.deepEqual(parseReviewArgs("-123 7"),{chatId:-123,reportId:7});
  for(const value of ["123 7","-123 0","-123 1 UNION SELECT", "-123 9999999999999999999999","-123"]) assert.equal(parseReviewArgs(value),null);
});
test("worker routes permitted private review and ignores other private requests",async()=>{
  const {db,local,tg,calls}=fixture();
  seed(local,"-123",100);
  const worker=createWorker(()=>tg());
  const env={DB:db,WEBHOOK_SECRET:"sample-secret-for-tests-only",ALLOWED_CHAT_IDS:"-123",BOT_USERNAME:"testbot"};
  const request=(id,message)=>new Request("https://example.test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":env.WEBHOOK_SECRET},body:JSON.stringify({update_id:id,message})});
  await worker.fetch(request(1,direct("/help")),env);
  await worker.fetch(request(2,direct("/review -456 1")),env);
  assert.equal(calls.length,0);
  await worker.fetch(request(3,direct("/review -123 1")),env);
  assert.equal(calls.length,2);
  assert.match(calls.at(-1).body.text,/Report #1/);
});
