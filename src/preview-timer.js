const delay=10*60*1000;
const maxAge=47*60*60*1000;
const validId=id=>Number.isSafeInteger(id)&&id>0;

export async function queuePrivatePreview(env,telegram,userId,now=Date.now()) {
  if(env.PREVIEW_TIMER_ENABLED!=="true"||!validId(userId))return {queued:false,reason:"disabled"};
  // This exact synthetic sample is the only scheduled message, never user-authored text.
  const message=await telegram("sendMessage",{chat_id:userId,text:"<b>Temporary test preview</b>\nSynthetic sample only. No real member information.",parse_mode:"HTML"});
  if(message?.chat?.type!=="private"||message.chat.id!==userId||message?.from?.is_bot!==true||!validId(message.message_id))return {queued:false,reason:"unverified message"};
  const result=await env.DB.prepare("INSERT OR IGNORE INTO private_preview_jobs(chat_id,message_id,created_at,due_at,state) VALUES(?,?,?,?,'pending')").bind(userId,message.message_id,now,now+delay).run();
  return {queued:result.meta.changes===1};
}

export async function runPreviewCleanup(env,telegram,now=Date.now()) {
  const summary={deleted:0,failed:0,expired:0};
  if(env.PREVIEW_TIMER_ENABLED!=="true") return summary;
  const {results}=await env.DB.prepare("SELECT job_id,chat_id,message_id,created_at FROM private_preview_jobs WHERE state='pending' AND due_at<=? ORDER BY due_at,job_id LIMIT 5").bind(now).all();
  for(const job of results) {
    if(!validId(job.job_id)||!validId(job.chat_id)||!validId(job.message_id))continue;
    const claim=await env.DB.prepare("UPDATE private_preview_jobs SET state='deleting' WHERE job_id=? AND state='pending'").bind(job.job_id).run();
    if(claim.meta.changes!==1)continue;
    let state="failed";
    if(!Number.isSafeInteger(job.created_at)||job.created_at>now||now-job.created_at>=maxAge) state="expired";
    else{
      try{
        const result=await telegram("deleteMessage",{chat_id:job.chat_id,message_id:job.message_id});
        if(result===true)state="deleted";
      }catch{/* Delivery uncertain; never automatically repeat a claimed operation. */}
    }
    await env.DB.prepare("UPDATE private_preview_jobs SET state=?,finished_at=? WHERE job_id=? AND state='deleting'").bind(state,now,job.job_id).run();
    summary[state]++;
  }
  return summary;
}
