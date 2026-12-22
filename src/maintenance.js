export async function runMaintenance(env, logger=console) {
  if(env.MAINTENANCE_ENABLED!=="true") return {enabled:false};
  const row=await env.DB.prepare("SELECT COUNT(*) AS pending FROM reports WHERE closed_at IS NULL").bind().first();
  const claims=await env.DB.prepare("SELECT COUNT(*) AS n FROM processed_updates WHERE state IN ('claimed','failed')").bind().first();
  const result={enabled:true,pendingReports:Number(row?.pending||0),unfinishedUpdates:Number(claims?.n||0)};
  logger.log(JSON.stringify({event:"scheduled_diagnostics",...result}));
  // Do not deliver messages or purge report, audit, claim, or evidence records.
  return result;
}
