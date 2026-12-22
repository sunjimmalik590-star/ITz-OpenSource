import { safetyBacklog } from "./report-status.js";
import { safetyGuide } from "./safety-guide.js";
import { allowedChat } from "./security.js";
import { isChatAdmin } from "./telegram.js";
import { getPolicy, reportStats } from "./policy.js";
import { assistReportReview } from "./ai.js";
import { queuePrivatePreview } from "./preview-timer.js";

const actions = new Set(["menu","stats","policy","audit","doctor","diagnostics","triage","retention","preview","ai","temp","verifydemo","verifyok","verifyretry","backlog","safety"]);
const privateCommands = new Map([["admin","menu"],["doctor","doctor"],["diagnostics","diagnostics"],["channelcheck","channelcheck"]]);

export function parseChatId(text) {
  if(typeof text !== "string" || !/^-\d+$/.test(text)) return null;
  const id=Number(text);
  return Number.isSafeInteger(id) && id<0 && String(id)===text?id:null;
}
export function authorizedTarget(action, id, env) {
  const allowlist = action === "channelcheck" ? env.ALLOWED_CHANNEL_IDS : env.ALLOWED_CHAT_IDS;
  return allowedChat({type:"supergroup",id},allowlist);
}
export function privateAction(message, command, env) {
  if (message?.chat?.type!=="private" || !Number.isSafeInteger(message.from?.id) || message.from.id <= 0 || message.chat.id!==message.from.id || message.from.is_bot || message.sender_chat) return null;
  const action=privateCommands.get(command?.name);
  const id=parseChatId(command?.argument);
  return action && id!==null && authorizedTarget(action,id,env)?{action,id,userId:message.from.id}:null;
}
export function callbackAction(query, env) {
  if (typeof query?.id!=="string" || query.id.length<1 || query.id.length>128 || query.message?.chat?.type!=="private" || !Number.isSafeInteger(query.from?.id) || query.from.id <= 0 || query.from.is_bot || query.message.chat.id!==query.from.id || query.message.from?.is_bot!==true) return null;
  if (typeof query.data!=="string" || query.data.length>64) return null;
  const match=/^itz:a:([a-z]+):(-\d+)$/.exec(query.data);
  if(!match || !actions.has(match[1])) return null;
  const id=parseChatId(match[2]);
  return id!==null && authorizedTarget(match[1],id,env)?{action:match[1],id,userId:query.from.id,callbackId:query.id}:null;
}
function keyboard(id) {
  const b=(text,action)=>({text,callback_data:"itz:a:"+action+":"+id});
  return {inline_keyboard:[
    [b("Report totals","stats"),b("Safety policy","policy")],
    [b("Audit summary","audit"),b("Permission check","doctor")],
    [b("Diagnostics","diagnostics"),b("Report guidance","triage")],
    [b("Data handling","retention"),b("Sample preview","preview")],
    [b("AI report guidance","ai"),b("Temporary test preview","temp")],
    [b("Consent verification demo","verifydemo")],
    [b("Safety backlog","backlog"),b("Safety guidance","safety")]
  ]};
}
export function renderPreview(language="en") {
  const samples={
    en:"<b>Welcome, Sample Member!</b>\nExample Community\n<i>Read the rules and respect other members.</i>",
    bn:"<b>স্বাগতম, নমুনা সদস্য!</b>\nনমুনা কমিউনিটি\n<i>নিয়ম মেনে চলুন এবং সবাইকে সম্মান করুন।</i>",
    ar:"<b>مرحباً، عضو تجريبي!</b>\nمجتمع تجريبي\n<i>اقرأ القواعد واحترم الآخرين.</i>"
  };
  return Object.hasOwn(samples,language)?samples[language]:samples.en;
}
export async function permissionSummary(telegram, id) {
  try {
    const me=await telegram("getMe",{});
    if(!Number.isSafeInteger(me?.id)) return "Bot identity unavailable.";
    const member=await telegram("getChatMember",{chat_id:String(id),user_id:me.id});
    if(!member || typeof member.status!=="string") return "Bot membership unavailable.";
    const admin=member.status==="administrator"||member.status==="creator";
    return "Bot membership: "+member.status+"\nAdministrator: "+(admin?"yes":"no")+"\nThis check is read-only. No permissions have been modified.";
  }catch{return "Permission check unavailable. Confirm authorization with Telegram and retry.";}
}
async function auditSummary(db,id){
  const row=await db.prepare("SELECT COUNT(*) AS n FROM admin_audit WHERE chat_id=?").bind(String(id)).first();
  return "Audit events for this group: "+Number(row?.n||0)+". No actor identities are exposed.";
}
async function triageSummary(db,id) {
  const {results}=await db.prepare("SELECT category,COUNT(*) AS n FROM reports WHERE chat_id=? AND closed_at IS NULL GROUP BY category ORDER BY category").bind(String(id)).all();
  const totals=results.map(row=>row.category+": "+row.n).join(" • ")||"No pending reports.";
  return "Pending categories: "+totals+"\nReview safety concerns promptly. Use Telegram's built-in reporting controls for harmful or prohibited content; do not download, redistribute, or conceal it. This is rule-based guidance, not an AI verdict.";
}
export async function handlePrivateAdmin(route,env,telegram){
  // Never rely on client callback data for authorization.
  if (!authorizedTarget(route.action,route.id,env)) return;
  const reply=(text,extra={})=>telegram("sendMessage",{chat_id:route.userId,text,...extra});
  const allowed=await isChatAdmin(telegram,String(route.id),String(route.userId));
  if(route.callbackId) await telegram("answerCallbackQuery",{callback_query_id:route.callbackId,text:allowed?"Opening":"Not authorized",show_alert:!allowed});
  if(!allowed) return route.callbackId?undefined:reply("Administrator authorization is required.");
  const id=String(route.id);
  if(route.action==="menu") return reply("IT’z • Private safety administration\nGroup "+id+"\nSafety review tools and optional private test previews are available here.",{reply_markup:keyboard(id)});
  if(route.action==="stats"){
    const s=await reportStats(env.DB,id);
    return reply("Reports: "+s.total+" • pending: "+s.pending+" • resolved: "+s.resolved);
  }
  if(route.action==="policy") return reply("Current safety policy: "+await getPolicy(env.DB,id)+". Mandatory safety baseline is always active.");
  if(route.action==="audit") return reply(await auditSummary(env.DB,id));
  if(route.action==="doctor"||route.action==="channelcheck") return reply(await permissionSummary(telegram,id));
  if(route.action==="diagnostics"){
    const s=await reportStats(env.DB,id);
    return reply("Database read: OK\nScoped pending reports: "+s.pending+"\n"+await permissionSummary(telegram,id)+"\nLive delivery and uptime are not established by this check.");
  }
  if(route.action==="backlog"){
    const s=await safetyBacklog(env.DB,id);
    return reply("Pending reports: "+s.pending+"\nIndependent safety review hold: "+s.held+"\nPending for 24 hours or more: "+s.older+"\nNo content or user identifiers are included.");
  }
  if(route.action==="safety")return reply(safetyGuide());
  if(route.action==="triage") return reply(await triageSummary(env.DB,id));
  if(route.action==="retention") return reply("Report and audit records are not automatically deleted. Follow a documented privacy retention policy, preserve required evidence, and never store original harmful material.");
  if(route.action==="preview") return reply(renderPreview(),{parse_mode:"HTML"});
  if(route.action==="ai") {
    const result=await assistReportReview(env,id);
    return reply("Report review • "+result.mode+" • "+result.priority+"\n"+result.text+"\nHuman review is required. No original content or personal identifiers were submitted to AI.");
  }
  if(route.action==="temp") {
    const result=await queuePrivatePreview(env,telegram,route.userId);
    return reply(result.queued?"Synthetic private preview scheduled for cleanup after 10 minutes; actual timing depends on the scheduler.":"Temporary preview is disabled or could not be safely scheduled.");
  }
  if(route.action==="verifydemo") return reply("Consent verification demo (no group access changes). Which action respects a community? ",{reply_markup:{inline_keyboard:[[{text:"Respect rules and consent",callback_data:"itz:a:verifyok:"+id}],[{text:"Ignore consent",callback_data:"itz:a:verifyretry:"+id}]]}});
  if(route.action==="verifyok") return reply("Correct. Demo complete; no real membership or permissions changed.");
  if(route.action==="verifyretry")return reply("Try again: respecting consent and the community rules is required. No real membership changed.");
}
