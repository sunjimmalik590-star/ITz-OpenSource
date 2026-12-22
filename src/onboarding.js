import { safetyGuide } from "./safety-guide.js";
import { createHmac } from "node:crypto";
import { isChatAdmin } from "./telegram.js";
import { parseChatId } from "./admin.js";
import { allowedChat } from "./security.js";

const help=Object.freeze({
  en:"IT’z community safety assistant. Members can use /rules and /report in an authorized group. Administrators can use /admin GROUP_ID in this private chat. /setup explains the reviewed test-group request process.",
  bn:"IT’z কমিউনিটি সেফটি সহকারী। অনুমোদিত গ্রুপে /rules এবং /report ব্যবহার করুন। অ্যাডমিনরা ব্যক্তিগত চ্যাটে /admin GROUP_ID ব্যবহার করতে পারেন। /setup দিয়ে পরীক্ষামূলক নিবন্ধন প্রক্রিয়া দেখুন।",
  ar:"مساعد أمان المجتمع IT’z. استخدم /rules و /report في المجموعة المصرح بها. يمكن للمشرف استخدام /admin GROUP_ID في الخاص. يوضح /setup طلب التسجيل التجريبي."
});
const commands=new Set(["start","help","setup","requestchat","requeststatus","safety"]);

export function onboardingRoute(message,command,env) {
  if(env.PUBLIC_HELP_ENABLED!=="true"||message?.chat?.type!=="private"||!Number.isSafeInteger(message.from?.id)||message.from.id<=0||message.chat.id!==message.from.id||message.from.is_bot||message.sender_chat||!commands.has(command?.name))return null;
  return {userId:message.from.id,language:String(message.from.language_code||"en").split("-")[0],name:command.name,argument:command.argument};
}
function shownHelp(language) { return Object.hasOwn(help,language)?help[language]:help.en; }
async function budget(env,actor,now) {
  if(typeof env.WEBHOOK_SECRET!=="string"||env.WEBHOOK_SECRET.length<24)return false;
  const day=new Date(now).toISOString().slice(0,10);
  // Daily rotating opaque key prevents storing the raw requester ID in registration data.
  const key=createHmac("sha256",env.WEBHOOK_SECRET).update(day+":"+actor).digest("hex");
  const row=await env.DB.prepare("INSERT INTO registration_attempts(utc_day,actor_key,used) SELECT ?,?,1 WHERE (SELECT COALESCE(SUM(used),0) FROM registration_attempts WHERE utc_day=?)<30 ON CONFLICT(utc_day,actor_key) DO UPDATE SET used=used+1 WHERE used<3 AND (SELECT COALESCE(SUM(used),0) FROM registration_attempts WHERE utc_day=?)<30")
    .bind(day,key,day,day).run();
  return row.meta.changes===1;
}
async function verifiedTestGroup(telegram,chatId,actorId) {
  try{
    const chat=await telegram("getChat",{chat_id:String(chatId)});
    if(chat?.id!==chatId||!["group","supergroup"].includes(chat.type))return false;
    const me=await telegram("getMe",{});
    if(!Number.isSafeInteger(me?.id)) return false;
    if(!(await isChatAdmin(telegram,String(chatId),me.id)))return false;
    return await isChatAdmin(telegram,String(chatId),actorId);
  }catch{return false;}
}
export async function handleOnboarding(route,env,telegram,now=Date.now()) {
  const reply=(text)=>telegram("sendMessage",{chat_id:route.userId,text});
  if(route.name==="safety")return reply(safetyGuide(route.argument||route.language));
  if(route.name==="start"||route.name==="help")return reply(shownHelp(route.language));
  if(route.name==="setup")return reply(env.REGISTRATION_ENABLED==="true"?
    "For an independently reviewed, lawful private test group only: the requesting administrator and test bot must already hold administrator roles. Request intake: /requestchat GROUP_ID confirm. This does not activate management. An independent safety review and explicit configuration are required.": "New test-group registration is disabled. Existing authorized group administrators may use /admin GROUP_ID.");
  if(env.REGISTRATION_ENABLED!=="true")return reply("Test-group request intake is disabled.");
  let id=null;
  if(route.name==="requestchat"){
    const match=/^(-\d+)\s+confirm$/.exec(route.argument);
    if(match)id=parseChatId(match[1]);
  }else if(route.name==="requeststatus")id=parseChatId(route.argument);
  if(id===null)return reply("Invalid request. Use /setup for the reviewed test-group process.");
  if(!(await budget(env,route.userId,now)))return reply("Registration request limit reached. Try another day.");
  if(!(await verifiedTestGroup(telegram,id,route.userId)))return reply("Request unavailable: administrator and test-bot membership must be verified.");
  if(allowedChat({type:"supergroup",id},env.ALLOWED_CHAT_IDS))return reply("This group is explicitly configured. Use /admin GROUP_ID.");
  if(route.name==="requeststatus"){
    const row=await env.DB.prepare("SELECT state FROM registration_requests WHERE chat_id=?").bind(String(id)).first();
    return reply(row?"Request pending independent review. Management remains disabled.":"No pending request for this group.");
  }
  await env.DB.prepare("INSERT OR IGNORE INTO registration_requests(chat_id,created_at,state) VALUES(?,?,'pending_review')").bind(String(id),now).run();
  return reply("Request recorded for independent review. No group management, membership, or forwarding features have been activated.");
}
