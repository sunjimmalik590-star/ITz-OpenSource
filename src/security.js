import { createHash, timingSafeEqual } from "node:crypto";

export function validSecret(given, expected) {
  if (typeof expected !== "string" || expected.length < 24 || typeof given !== "string" || !given) return false;
  const digest = value => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

export function allowedChat(chat, allowlist) {
  if (!chat || !Number.isSafeInteger(chat.id) || chat.id >= 0 || !["group","supergroup"].includes(chat.type)) return false;
  const ids = String(allowlist || "").split(",").map(x => x.trim()).filter(x => /^-\d+$/.test(x));
  return ids.includes(String(chat.id));
}

export function getCommand(message, username) {
  if (message?.forward_origin || message?.is_automatic_forward || typeof message?.text !== "string" || !Array.isArray(message.entities)) return null;
  const text = message.text;
  const commandToken = text.split(/\s/,1)[0];
  if(!message.entities.some(x => x?.type === "bot_command" && x.offset === 0 && x.length === commandToken.length)) return null;
  const match = /^\/([a-z][a-z0-9_]*)(?:@([A-Za-z0-9_]+))?(?:\s+([^]*))?$/i.exec(text);
  if (!match || (match[2] && (!username || match[2].toLowerCase() !== username.toLowerCase()))) return null;
  return { name: match[1].toLowerCase(), argument: (match[3] || "").trim() };
}

export async function boundedJson(request, maxBytes = 65536) {
  const size = request.headers.get("content-length");
  if (size !== null && Number(size) > maxBytes) throw new RangeError("request too large");
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("body required");
  let bytes = 0;
  let output = "";
  const decoder = new TextDecoder("utf-8", {fatal:true});
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); throw new RangeError("request too large"); }
      output += decoder.decode(value, {stream:true});
    }
    output += decoder.decode();
    return JSON.parse(output);
  } finally { reader.releaseLock(); }
}
