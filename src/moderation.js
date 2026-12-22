import { getCommand } from "./security.js";
import { isChatAdmin } from "./telegram.js";

const categories = new Set(["spam","harassment","unsafe","other"]);
const help = {
  en: "IT’z Safety • /rules • /report [spam|harassment|unsafe|other] (reply to a message) • /privacy • /preview. Admins: /reports, /resolve <report ID>.",
  bn: "IT’z Safety • /rules নিয়ম • /report (মেসেজে রিপ্লাই দিয়ে রিপোর্ট) • /privacy • /preview। অ্যাডমিন: /reports, /resolve <ID>।",
  ar: "IT’z Safety • /rules القواعد • /report أبلغ بالرد على الرسالة • /privacy • /preview. للمشرفين: /reports و /resolve <ID>."
};

export function rulesText() {
  return "Community rules: respect others; no harassment, exploitation, illegal material or spam. Report harmful messages using /report and Telegram's built-in report option when appropriate.";
}

export async function handleMessage(message, updateId, env, telegram) {
  const command = getCommand(message, env.BOT_USERNAME);
  if (!command || !Number.isSafeInteger(message.from?.id) || message.from.is_bot || message.sender_chat) return;
  const chatId = String(message.chat.id);
  const userId = String(message.from.id);
  const reply = text => telegram("sendMessage", {chat_id: chatId, text, reply_parameters:{message_id:message.message_id, allow_sending_without_reply:true}});
  switch (command.name) {
    case "help":
    case "start": {
      const language = String(message.from.language_code || "en").split("-")[0];
      return reply(help[language] || help.en);
    }
    case "rules": return reply(rulesText());
    case "privacy": return reply("Reports store reference IDs and a category, not message content. Only this chat's administrators can manage reports. This alpha has no automatic punishments.");
    case "preview": return reply("Welcome, Sample Member! • Example Community. Please read /rules. This is a fixed sample, not a live member record.");
    case "report": {
      const originalId = message.reply_to_message?.message_id;
      const category = command.argument.toLowerCase() || "other";
      if (!Number.isSafeInteger(originalId) || !categories.has(category)) return reply("Reply to a message with /report spam, harassment, unsafe or other.");
      const row = await env.DB.prepare("INSERT INTO reports(update_id,chat_id,reported_message_id,reporter_id,category,created_at) VALUES(?,?,?,?,?,?) RETURNING report_id")
        .bind(updateId, chatId, originalId, userId, category, Date.now()).first();
      return reply("Report #" + row.report_id + " recorded for administrator review. For urgent harmful content use Telegram's report function too.");
    }
    case "reports":
    case "resolve": {
      if (!(await isChatAdmin(telegram, chatId, userId))) return reply("This action requires current administrator permissions.");
      if (command.name === "reports") {
        const row = await env.DB.prepare("SELECT COUNT(*) AS pending FROM reports WHERE chat_id=? AND closed_at IS NULL").bind(chatId).first();
        // Keep public chat responses aggregate-only; no identities or report details.
        const count = Number(row?.pending || 0);
        return reply("Pending reports: " + count + ". Review original messages before resolving.");
      }
      const id = Number(command.argument);
      if (!/^\d+$/.test(command.argument) || !Number.isSafeInteger(id) || id < 1) return reply("Usage: /resolve <report ID>");
      const result = await env.DB.prepare("UPDATE reports SET closed_at=?,closed_by=? WHERE chat_id=? AND report_id=? AND closed_at IS NULL")
        .bind(Date.now(), userId, chatId, id).run();
      return reply(result.meta.changes === 1 ? "Report resolved." : "No pending report with that ID in this chat.");
    }
    default: return;
  }
}
