import { allowedChat } from "./security.js";
import { parseReviewArgs } from "./policy.js";

// The reporter can check their own report status privately. No original
// message reference, category, other reporter identity or chat data is returned.
export function reportStatusRoute(message, command, env) {
  if (command?.name !== "reportstatus" || message?.chat?.type !== "private" ||
      !Number.isSafeInteger(message.from?.id) || message.from.id <= 0 ||
      message.chat.id !== message.from.id || message.from.is_bot || message.sender_chat) return null;
  const args = parseReviewArgs(command.argument);
  if (!args || !allowedChat({type:"supergroup",id:args.chatId},env.ALLOWED_CHAT_IDS)) return null;
  return {...args,userId:message.from.id};
}

export async function reportStatus(route, env, telegram) {
  if (!Number.isSafeInteger(route?.userId) || route.userId <= 0 ||
      !Number.isSafeInteger(route.reportId) || route.reportId <= 0 ||
      !allowedChat({type:"supergroup",id:route.chatId},env.ALLOWED_CHAT_IDS)) return;
  const row = await env.DB.prepare(
    "SELECT report_id,closed_at FROM reports WHERE chat_id=? AND report_id=? AND reporter_id=?"
  ).bind(String(route.chatId),route.reportId,String(route.userId)).first();
  const text = row
    ? "Your report #"+row.report_id+": "+(row.closed_at===null?"pending review":"resolved")+". For urgent harm use Telegram's built-in reporting controls."
    : "No matching report available for this account.";
  return telegram("sendMessage",{chat_id:route.userId,text});
}

// Aggregate-only backlog, without revealing any reporter or message reference.
export async function safetyBacklog(db, chatId, now=Date.now()) {
  const row = await db.prepare(
    "SELECT COUNT(*) AS pending, COALESCE(SUM(CASE WHEN category='unsafe' THEN 1 ELSE 0 END),0) AS held, COALESCE(SUM(CASE WHEN created_at<=? THEN 1 ELSE 0 END),0) AS older FROM reports WHERE chat_id=? AND closed_at IS NULL"
  ).bind(now-86400000,String(chatId)).first();
  return {pending:Number(row?.pending||0),held:Number(row?.held||0),older:Number(row?.older||0)};
}
