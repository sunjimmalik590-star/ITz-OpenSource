import { allowedChat } from "./security.js";
import { isChatAdmin } from "./telegram.js";
import { parseReviewArgs } from "./policy.js";

export async function reviewInPrivate(message, command, env, telegram) {
  if (message.chat.type !== "private" || !Number.isSafeInteger(message.from?.id) || message.from.id <= 0 || message.chat.id !== message.from.id || message.from.is_bot || message.sender_chat) return;
  const reply = text => telegram("sendMessage",{chat_id:message.chat.id,text});
  const args = parseReviewArgs(command.argument);
  if (!args || !allowedChat({type:"supergroup",id:args.chatId},env.ALLOWED_CHAT_IDS)) return reply("Review unavailable. Use /review <authorized group ID> <report ID>.");
  if (!(await isChatAdmin(telegram,String(args.chatId),String(message.from.id)))) return reply("Review unavailable. Current administrator authorization is required.");
  const row = await env.DB.prepare("SELECT report_id,reported_message_id,category,closed_at FROM reports WHERE chat_id=? AND report_id=?").bind(String(args.chatId),args.reportId).first();
  if (!row) return reply("No matching report in the authorized group.");
  // Never send reporter identity, original text, links, or attachments, even to administrators.
  return reply("Report #"+row.report_id+" • "+row.category+" • "+(row.closed_at===null?"pending":"resolved")+
    "\nMessage reference: "+row.reported_message_id+
    "\nUse Telegram's built-in reporting controls for harmful or prohibited content. Do not download or redistribute such material.");
}
