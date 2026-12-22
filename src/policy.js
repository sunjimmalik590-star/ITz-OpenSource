export const COMMANDS = Object.freeze(["start","help","rules","privacy","preview","report","reports","resolve","policy","stats","review","admin","doctor","diagnostics","channelcheck","setup","requestchat","requeststatus","reportstatus","safety"]);
export const BASE_RULES = "Community rules: respect others; no harassment, exploitation, illegal material or spam. Report harmful messages using /report and Telegram's built-in report option when appropriate.";
const stricter = " Additional rule: no unsolicited contact, impersonation, or sharing personal information without consent.";
export const validPreset = name => name === "standard" || name === "strict";

export async function getPolicy(db, chatId) {
  const row = await db.prepare("SELECT preset FROM community_policy WHERE chat_id=?").bind(chatId).first();
  return row?.preset === "strict" ? "strict" : "standard";
}

export function formatRules(preset) {
  return BASE_RULES + (preset === "strict" ? stricter : "");
}

export async function setPolicy(db, chatId, actorId, preset, now = Date.now()) {
  if (!validPreset(preset)) throw new Error("Invalid policy preset");
  const result = await db.prepare("INSERT INTO community_policy(chat_id,preset,changed_by,changed_at) VALUES(?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET preset=excluded.preset,changed_by=excluded.changed_by,changed_at=excluded.changed_at WHERE community_policy.preset <> excluded.preset")
    .bind(chatId,preset,actorId,now).run();
  return result.meta.changes === 1;
}

export async function reportStats(db, chatId) {
  const row = await db.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN closed_at IS NULL THEN 1 ELSE 0 END),0) AS pending FROM reports WHERE chat_id=?").bind(chatId).first();
  const total = Number(row?.total || 0), pending = Number(row?.pending || 0);
  return {total,pending,resolved:total-pending};
}

export function parseReviewArgs(argument) {
  const match = /^(-\d+)\s+(\d+)$/.exec(argument);
  if (!match) return null;
  const chatId=Number(match[1]), reportId=Number(match[2]);
  if (!Number.isSafeInteger(chatId)||chatId>=0||!Number.isSafeInteger(reportId)||reportId<=0) return null;
  return {chatId,reportId};
}
