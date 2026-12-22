const model = "@cf/meta/llama-3.1-8b-instruct";
const categories = Object.freeze(["spam","harassment","unsafe","other"]);
const textFor = Object.freeze({
  URGENT:"Prioritize a prompt human safety review and use Telegram's built-in reporting mechanism when appropriate.",
  STANDARD:"Review reported items using current community safety rules and Telegram's built-in reporting mechanism when appropriate.",
  EMPTY:"No pending reports in this authorized group."
});

export function normalizeCounts(rows) {
  const counts={spam:0,harassment:0,unsafe:0,other:0};
  for(const row of rows||[]) {
    if(!categories.includes(row.category))continue;
    const n=Number(row.n);
    if(Number.isSafeInteger(n)&&n>0)counts[row.category]=Math.min(n,999);
  }
  return counts;
}
function baseline(counts) {
  if(counts.unsafe>0||counts.harassment>0)return "URGENT";
  return counts.spam+counts.other>0?"STANDARD":"EMPTY";
}
export async function assistReportReview(env,chatId,now=Date.now()) {
  // Called only after private administrator authorization.
  const {results}=await env.DB.prepare("SELECT category,COUNT(*) AS n FROM reports WHERE chat_id=? AND closed_at IS NULL GROUP BY category").bind(String(chatId)).all();
  const counts=normalizeCounts(results);
  const minimum=baseline(counts);
  const fallback=(reason)=>({mode:reason,priority:minimum,text:textFor[minimum]});
  if(minimum==="EMPTY")return fallback("rule-based");
  if(env.AI_ENABLED!=="true"||typeof env.AI?.run!=="function")return fallback("rule-based");
  const day=new Date(now).toISOString().slice(0,10);
  // A single account-wide daily cap. Claim before invocation to avoid races.
  const claim=await env.DB.prepare("INSERT INTO ai_daily_budget(utc_day,used) VALUES(?,1) ON CONFLICT(utc_day) DO UPDATE SET used=used+1 WHERE used<10").bind(day).run();
  if(claim.meta.changes!==1)return fallback("daily cap reached");
  try{
    const prompt="Classify review priority using only anonymous aggregate counts. Reply exactly URGENT or STANDARD. Never classify original content or direct an action. Counts: "+JSON.stringify(counts);
    const result=await env.AI.run(model,{prompt,max_tokens:8,temperature:0,stream:false});
    const label=typeof result?.response==="string"?result.response.trim().toUpperCase():"";
    if(label!=="URGENT"&&label!=="STANDARD")return fallback("rule-based (invalid AI output)");
    const priority=minimum==="URGENT"?"URGENT":label;
    return {mode:"AI-assisted aggregate review",priority,text:textFor[priority]};
  }catch{return fallback("rule-based (AI unavailable)");}
}
