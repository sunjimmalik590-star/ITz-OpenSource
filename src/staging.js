// Deliberately isolated public staging entry point: no Telegram, database, or AI I/O.
// The functional moderation implementation remains exercised locally by simulated tests.
export default {
  async fetch(request) {
    const {pathname}=new URL(request.url);
    const headers={"cache-control":"no-store","x-content-type-options":"nosniff"};
    if(request.method==="GET"&&pathname==="/health")return Response.json({status:"ok",version:"0.6.0",mode:"staging",telegram:"disabled"},{headers});
    if(pathname==="/telegram"&&request.method==="POST")return new Response("Telegram integration disabled in staging",{status:503,headers});
    return new Response("Not found",{status:404,headers});
  },
  async scheduled(){ /* no tasks or external calls in staging */ }
};
