const methods = new Set(["sendMessage", "getChatMember", "getMe", "getChat", "answerCallbackQuery"]);

export function createTelegram(token, fetchImpl = fetch) {
  if (typeof token !== "string" || !/^\d+:[A-Za-z0-9_-]+$/.test(token)) throw new Error("Telegram configuration missing");
  return async (method, body) => {
    if (!methods.has(method) && method!=="deleteMessage") throw new Error("Unsupported method");
    if(method==="deleteMessage" && (!Number.isSafeInteger(body?.chat_id)||body.chat_id<=0||!Number.isSafeInteger(body.message_id)||body.message_id<=0))throw new Error("Unsupported delete target");
    let response, envelope;
    try {
      response = await fetchImpl("https://api.telegram.org/bot" + token + "/" + method, {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000)
      });
      envelope = await response.json();
    } catch { throw new Error("Telegram request failed or delivery uncertain"); }
    if (!response.ok || envelope?.ok !== true) throw new Error("Telegram rejected operation: " + response.status);
    return envelope.result;
  };
}

export async function isChatAdmin(telegram, chatId, userId) {
  try {
    const member = await telegram("getChatMember", {chat_id: chatId, user_id: userId});
    return member?.status === "creator" || member?.status === "administrator";
  } catch { return false; }
}
