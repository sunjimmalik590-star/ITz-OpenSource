import { safetyGuide } from "./safety-guide.js";
import { getCommand } from "./security.js";
import { isChatAdmin } from "./telegram.js";
import { renderPreview } from "./admin.js";
import { BASE_RULES, getPolicy, formatRules, validPreset, setPolicy, reportStats } from "./policy.js";

const categories = new Set(["spam","harassment","unsafe","other"]);
const help = {
  en: "IT’z Safety • /rules • /report [spam|harassment|unsafe|other] (reply to a message) • /privacy • /preview. Admins: /reports, /stats, /policy, /resolve <report ID>. Private chat: /admin <group ID>, /doctor <group ID>, /review <group ID> <report ID>.",
  bn: "IT’z Safety • /rules নিয়ম • /report (মেসেজে রিপ্লাই দিয়ে রিপোর্ট) • /privacy • /preview। অ্যাডমিন: /reports, /stats, /policy, /resolve <ID>। ব্যক্তিগত চ্যাট: /admin <group ID>, /doctor <group ID>, /review <group ID> <report ID>।",
  ar: "IT’z Safety • /rules القواعد • /report أبلغ بالرد على الرسالة • /privacy • /preview. للمشرفين: /reports و /stats و /policy و /resolve <ID>. خاص: /admin <group ID> و /review <group ID> <report ID>."
};

export function rulesText() {
  return BASE_RULES;
}

export async function handleMessage(message, updateId, env, telegram) {
  const command = getCommand(message, env.BOT_USERNAME);
  if (!command || !Number.isSafeInteger(message.from?.id) || message.from.id <= 0 || message.from.is_bot || message.sender_chat) return;
  const chatId = String(message.chat.id);
  const userId = String(message.from.id);
  const reply = text => telegram("sendMessage", {chat_id: chatId, text, reply_parameters:{message_id:message.message_id, allow_sending_without_reply:true}});
  switch (command.name) {
    case "help":
    case "start": {
      const language = String(message.from.language_code || "en").split("-")[0];
      return reply(Object.hasOwn(help,language) ? help[language] : help.en);
    }
    case "safety": return reply(safetyGuide(command.argument || message.from.language_code));
    case "rules": return reply(formatRules(await getPolicy(env.DB,chatId)));
    case "privacy": return reply("Reports store reference IDs and a category, not message content. Only this chat's administrators can manage reports. Current administrators may privately review minimal report metadata; reporter IDs are not disclosed by the bot. Policy changes and report closures are audited. This alpha has no automatic punishments.");
    case "preview": {
      const lang=String(message.from.language_code||"en").split("-")[0];
      return telegram("sendMessage",{chat_id:chatId,text:renderPreview(lang),parse_mode:"HTML",reply_parameters:{message_id:message.message_id,allow_sending_without_reply:true}});
    }
    case "report": {
      const originalId = message.reply_to_message?.message_id;
      const category = command.argument.toLowerCase() || "other";
      if (!Number.isSafeInteger(originalId) || originalId <= 0 || !categories.has(category)) return reply("Reply to a message with /report spam, harassment, unsafe or other.");
      const row = await env.DB.prepare("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(?,?,?,?,?,?) RETURNING report_id")
        .bind(updateId, chatId, originalId, userId, category, Date.now()).first();
      return reply("Report #" + row.report_id + " recorded for administrator review. Check your own status privately with /reportstatus GROUP_ID REPORT_ID. For urgent harmful content use Telegram's report function too.");
    }
    case "reports":
    case "stats":
    case "policy":
    case "resolve": {
      if (!(await isChatAdmin(telegram, chatId, userId))) return reply("This action requires current administrator permissions.");
      if (command.name === "policy") {
        const preset = command.argument.toLowerCase();
        if (!preset) return reply("Policy: "+(await getPolicy(env.DB,chatId))+". Options: /policy standard or /policy strict. Mandatory safety rules remain enabled.");
        if (!validPreset(preset)) return reply("Choose standard or strict. Custom policy text is not supported in this alpha.");
        const changed = await setPolicy(env.DB,chatId,userId,preset);
        return reply(changed?"Safety policy updated: "+preset:"Safety policy already configured: "+preset);
      }
      if (command.name === "stats") {
        const result = await reportStats(env.DB,chatId);
        return reply("Group report totals: "+result.total+" • pending: "+result.pending+" • resolved: "+result.resolved+". No individual activity tracking.");
      }
      if (command.name === "reports") {
        const row = await env.DB.prepare("SELECT COUNT(*) AS pending FROM reports WHERE chat_id=? AND closed_at IS NULL").bind(chatId).first();
        // Keep public chat responses aggregate-only; no identities or report details.
        const count = Number(row?.pending || 0);
        return reply("Pending reports: " + count + ". Review original messages before resolving.");
      }
      const id = Number(command.argument);
      if (!/^\d+$/.test(command.argument) || !Number.isSafeInteger(id) || id < 1) return reply("Usage: /resolve <report ID>");
      const result = await env.DB.prepare("UPDATE reports SET closed_at=?,closed_by=? WHERE chat_id=? AND report_id=? AND closed_at IS NULL AND category<>'unsafe'")
        .bind(Date.now(), userId, chatId, id).run();
      return reply(result.meta.changes === 1 ? "Report resolved." : "No eligible pending report with that ID in this chat. Safety reports require independent review.");
    }
    default: return;
  }
}
