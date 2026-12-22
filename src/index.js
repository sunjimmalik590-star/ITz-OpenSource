import { allowedChat, validSecret, boundedJson, getCommand } from "./security.js";
import { createTelegram } from "./telegram.js";
import { handleMessage } from "./moderation.js";
import { COMMANDS, parseReviewArgs } from "./policy.js";
import { reviewInPrivate } from "./review.js";

export function createWorker(telegramFactory = createTelegram) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/health") return Response.json({status:"ok",version:"0.2.0",mode:"alpha"});
      if (url.pathname !== "/telegram" || request.method !== "POST") return new Response("Not found", {status:404});
      if (!validSecret(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), env.WEBHOOK_SECRET)) return new Response("Unauthorized", {status:401});
      let update;
      try { update = await boundedJson(request); } catch (error) { return new Response("Invalid request", {status: error instanceof RangeError ? 413 : 400}); }
      if (!Number.isSafeInteger(update?.update_id) || !update?.message?.chat) return new Response("OK");
      const command = getCommand(update.message, env.BOT_USERNAME);
      if (!command || !COMMANDS.includes(command.name)) return new Response("OK");
      const privateReview = command.name === "review" && update.message.chat.type === "private" && update.message.chat.id === update.message.from?.id;
      if (privateReview) {
        const args = parseReviewArgs(command.argument);
        if (!args || !allowedChat({type:"supergroup",id:args.chatId},env.ALLOWED_CHAT_IDS)) return new Response("OK");
      }
      if (!privateReview && (!allowedChat(update.message.chat, env.ALLOWED_CHAT_IDS) || command.name === "review")) return new Response("OK");
      if (!Number.isSafeInteger(update.message.from?.id) || update.message.from.is_bot || update.message.sender_chat) return new Response("OK");
      let claimed = false;
      try {
        const claim = await env.DB.prepare("INSERT OR IGNORE INTO processed_updates(update_id,claimed_at,state) VALUES(?,?,'claimed')").bind(update.update_id, Date.now()).run();
        claimed = claim.meta.changes === 1;
        if (!claimed) return new Response("OK");
        const telegram = telegramFactory(env.BOT_TOKEN);
        if (privateReview) await reviewInPrivate(update.message, command, env, telegram);
        else await handleMessage(update.message, update.update_id, env, telegram);
        await env.DB.prepare("UPDATE processed_updates SET state='done' WHERE update_id=?").bind(update.update_id).run();
        return new Response("OK");
      } catch {
        console.error(JSON.stringify({event:"update_failed",claimed}));
        if (claimed) {
          // A send may already have completed. Never blindly repeat it.
          try { await env.DB.prepare("UPDATE processed_updates SET state='failed' WHERE update_id=?").bind(update.update_id).run(); }
          catch { console.error(JSON.stringify({event:"failed_state_write"})); }
          return new Response("OK");
        }
        // No known claim: Telegram may retry.
        return new Response("Temporary failure", {status:503});
      }
    }
  };
}
export default createWorker();
