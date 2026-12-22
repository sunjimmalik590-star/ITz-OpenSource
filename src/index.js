import { allowedChat, validSecret, boundedJson, getCommand } from "./security.js";
import { createTelegram } from "./telegram.js";
import { handleMessage } from "./moderation.js";
import { COMMANDS, parseReviewArgs } from "./policy.js";
import { reviewInPrivate } from "./review.js";
import { callbackAction, privateAction, handlePrivateAdmin } from "./admin.js";
import { runMaintenance } from "./maintenance.js";
import { runPreviewCleanup } from "./preview-timer.js";
import { onboardingRoute, handleOnboarding } from "./onboarding.js";
import { reportStatusRoute, reportStatus } from "./report-status.js";
const privateOnly=new Set(["review","admin","doctor","diagnostics","channelcheck","setup","requestchat","requeststatus","reportstatus"]);

export function createWorker(telegramFactory = createTelegram) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (request.method === "GET" && url.pathname === "/health") return Response.json({status:"ok",version:"0.7.0",mode:"alpha"},{headers:{"cache-control":"no-store"}});
      if (url.pathname !== "/telegram" || request.method !== "POST") return new Response("Not found", {status:404});
      if (!validSecret(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), env.WEBHOOK_SECRET)) return new Response("Unauthorized", {status:401});
      let update;
      try { update = await boundedJson(request); } catch (error) { return new Response("Invalid request", {status:error instanceof RangeError?413:400}); }
      if (!Number.isSafeInteger(update?.update_id) || update.update_id < 0 || (Boolean(update.callback_query) === Boolean(update.message))) return new Response("OK");
      let route=null, onboarding=null, ownStatus=null, command=null, privateReview=false;
      if(update.callback_query){
        route=callbackAction(update.callback_query,env);
        if(!route) return new Response("OK");
      }else{
        const message=update.message;
        if(!message?.chat || !Number.isSafeInteger(message.from?.id) || message.from.id <= 0 || !Number.isSafeInteger(message.message_id) || message.message_id <= 0 || message.from.is_bot || message.sender_chat) return new Response("OK");
        command=getCommand(message,env.BOT_USERNAME);
        if(!command || !COMMANDS.includes(command.name)) return new Response("OK");
        privateReview=command.name==="review" && message.chat.type==="private" && message.chat.id===message.from.id;
        if(privateReview){
          const args=parseReviewArgs(command.argument);
          if(!args || !allowedChat({type:"supergroup",id:args.chatId},env.ALLOWED_CHAT_IDS)) return new Response("OK");
        }else if(message.chat.type==="private"){
          ownStatus=reportStatusRoute(message,command,env);
          if(!ownStatus)onboarding=onboardingRoute(message,command,env);
          if(!ownStatus&&!onboarding)route=privateAction(message,command,env);
          if(!route&&!onboarding&&!ownStatus) return new Response("OK");
        }else if(privateOnly.has(command.name)||!allowedChat(message.chat,env.ALLOWED_CHAT_IDS))return new Response("OK");
      }
      let claimed=false;
      try{
        const claim=await env.DB.prepare("INSERT OR IGNORE INTO processed_updates(update_id,claimed_at,state) VALUES(?,?,'claimed')").bind(update.update_id,Date.now()).run();
        claimed=claim.meta.changes===1;
        if(!claimed)return new Response("OK");
        const telegram=telegramFactory(env.BOT_TOKEN);
        if(ownStatus)await reportStatus(ownStatus,env,telegram);
        else if(onboarding)await handleOnboarding(onboarding,env,telegram);
        else if(route)await handlePrivateAdmin(route,env,telegram);
        else if(privateReview)await reviewInPrivate(update.message,command,env,telegram);
        else await handleMessage(update.message,update.update_id,env,telegram);
        await env.DB.prepare("UPDATE processed_updates SET state='done' WHERE update_id=?").bind(update.update_id).run();
        return new Response("OK");
      }catch{
        console.error(JSON.stringify({event:"update_failed",claimed}));
        if(claimed){
          try{await env.DB.prepare("UPDATE processed_updates SET state='failed' WHERE update_id=?").bind(update.update_id).run();}
          catch{console.error(JSON.stringify({event:"failed_state_write"}));}
          return new Response("OK");
        }
        return new Response("Temporary failure",{status:503});
      }
    },
    async scheduled(controller,env){
      if(env.PREVIEW_TIMER_ENABLED==="true")await runPreviewCleanup(env,telegramFactory(env.BOT_TOKEN));
      if(!controller?.scheduledTime||new Date(controller.scheduledTime).getUTCMinutes()===0)await runMaintenance(env);
    }
  };
}
export default createWorker();
