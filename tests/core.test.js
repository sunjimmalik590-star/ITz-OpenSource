import test from "node:test";
import assert from "node:assert/strict";
import { validSecret, allowedChat, getCommand, boundedJson } from "../src/security.js";
import { createWorker } from "../src/index.js";
import { isChatAdmin, createTelegram } from "../src/telegram.js";
import { handleMessage } from "../src/moderation.js";

const secret = "sample-secret-for-tests-only";
const msg = (text="/help") => ({message_id:17,chat:{id:-123,type:"supergroup"},from:{id:5,language_code:"en"},text,entities:[{type:"bot_command",offset:0,length:text.split(" ")[0].length}]});
test("secret is required, length checked, comparison correct",()=> {
  assert.equal(validSecret(secret,secret),true);
  assert.equal(validSecret(secret,""),false);
  assert.equal(validSecret("wrong",secret),false);
  assert.equal(validSecret("short","short"),false);
});
test("allowlist is deny-by-default and exact chat-scoped",()=> {
  assert.equal(allowedChat(msg().chat,""),false);
  assert.equal(allowedChat(msg().chat,"-1234"),false);
  assert.equal(allowedChat(msg().chat,"-123"),true);
  assert.equal(allowedChat({id:-123,type:"private"},"-123"),false);
});
test("ignore unaddressed and forwarded command-like texts",()=> {
  assert.equal(getCommand({...msg(),entities:[]},"testbot"),null);
  assert.equal(getCommand({...msg(),forward_origin:{type:"user"}},"testbot"),null);
  assert.equal(getCommand(msg("/help@OtherBot"),"testbot"),null);
  assert.equal(getCommand(msg("/help@TestBot"),"testbot").name,"help");
  assert.deepEqual(getCommand(msg("/report spam"),"testbot"),{name:"report",argument:"spam"});
});
test("bounded JSON accepts and rejects as appropriate", async()=> {
  assert.deepEqual(await boundedJson(new Request("https://test",{method:"POST",body:'{"x":1}'})),{x:1});
  await assert.rejects(boundedJson(new Request("https://test",{method:"POST",body:"x".repeat(10)}),5),RangeError);
  await assert.rejects(boundedJson(new Request("https://test",{method:"POST",body:"{"})),SyntaxError);
});
test("permission lookup fails closed",async()=> {
  assert.equal(await isChatAdmin(async()=>({status:"administrator"}),"-123","5"),true);
  assert.equal(await isChatAdmin(async()=>({status:"member"}),"-123","5"),false);
  assert.equal(await isChatAdmin(async()=>{throw Error("offline")},"-123","5"),false);
});
test("Telegram client blocks unsupported API methods",async()=> {
  const api=createTelegram("1:test-token",async()=>{throw Error("must not call")});
  await assert.rejects(api("forwardMessage",{}),/Unsupported/);
});
test("worker rejects unauthorized traffic without invoking Telegram",async()=> {
  const worker=createWorker(()=>{throw Error("must not call")});
  const res=await worker.fetch(new Request("https://test/telegram",{method:"POST",body:"{}"}),{WEBHOOK_SECRET:secret});
  assert.equal(res.status,401);
});
test("worker ignores non-opted-in groups",async()=> {
  const worker=createWorker(()=>{throw Error("must not call")});
  const req=new Request("https://test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":secret},body:JSON.stringify({update_id:9,message:msg()})});
  assert.equal((await worker.fetch(req,{WEBHOOK_SECRET:secret,ALLOWED_CHAT_IDS:""})).status,200);
});
test("workers claim the update before processing and suppress duplicates",async()=> {
  const claimed=new Set(), calls=[];
  const DB={prepare(sql){return {bind(...args){return {async run(){
    if(sql.startsWith("INSERT OR IGNORE")){let changes=claimed.has(args[0])?0:1;claimed.add(args[0]);return{meta:{changes}}}
    return {meta:{changes:1}}
  }}}}}};
  const worker=createWorker(()=>async(method,body)=>{calls.push({method,body});return{}});
  const env={DB,WEBHOOK_SECRET:secret,ALLOWED_CHAT_IDS:"-123",BOT_USERNAME:"testbot"};
  const request=()=>new Request("https://test/telegram",{method:"POST",headers:{"X-Telegram-Bot-Api-Secret-Token":secret},body:JSON.stringify({update_id:9,message:msg()})});
  await worker.fetch(request(),env); await worker.fetch(request(),env);
  assert.equal(calls.length,1);
  assert.equal(calls[0].method,"sendMessage");
});
test("non-admin resolve does not access report database",async()=> {
  const sends=[];
  await handleMessage(msg("/resolve 7"),1,{BOT_USERNAME:"testbot",DB:{prepare(){throw Error("unauthorized")}}},async(method,body)=>{
    if(method==="getChatMember")return {status:"member"};
    sends.push(body.text);
  });
  assert.match(sends[0],/requires current administrator/);
});
test("resolve binds group ID and report ID; no cross-group update",async()=> {
  let bound;
  await handleMessage(msg("/resolve 7"),1,{BOT_USERNAME:"testbot",DB:{prepare(sql){assert.match(sql,/WHERE chat_id=\? AND report_id=\?/);return{bind(...args){bound=args;return{async run(){return{meta:{changes:0}}}}}}}}},async(method)=>method==="getChatMember"?{status:"creator"}:{});
  assert.equal(bound[2],"-123");
  assert.equal(bound[3],7);
});
test("health checks do not expose secrets",async()=> {
  const res=await createWorker().fetch(new Request("https://test/health"),{BOT_TOKEN:"private",WEBHOOK_SECRET:secret});
  assert.equal(res.status,200);
  assert.equal((await res.text()).includes("private"),false);
});
