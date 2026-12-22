// Static harm-prevention guidance only; never processes original messages.
const guides=Object.freeze({
  en:"Respect consent and privacy. Do not share illegal, exploitative or abusive content. Reply /report unsafe to record a safety concern; use Telegram's built-in reporting controls for urgent harm. Do not download or redistribute harmful material.",
  bn:"সম্মতি ও গোপনীয়তাকে সম্মান করুন। অবৈধ, শোষণমূলক বা নির্যাতনমূলক কনটেন্ট শেয়ার করবেন না। নিরাপত্তা সমস্যা জানাতে মেসেজে /report unsafe দিয়ে রিপ্লাই করুন; জরুরি ক্ষতির ক্ষেত্রে Telegram-এর নিজস্ব রিপোর্ট ব্যবস্থা ব্যবহার করুন। ক্ষতিকর উপাদান ডাউনলোড বা পুনরায় বিতরণ করবেন না।",
  ar:"احترم الموافقة والخصوصية. لا تشارك محتوى غير قانوني أو استغلالياً أو مسيئاً. أبلغ عن مخاوف السلامة بالرد باستخدام /report unsafe، واستخدم الإبلاغ المدمج في Telegram عند الضرورة العاجلة. لا تنزّل أو تعِد نشر المواد الضارة.",
  hi:"सहमति और निजता का सम्मान करें। गैरकानूनी, शोषणकारी या अपमानजनक सामग्री साझा न करें। सुरक्षा संबंधी चिंता के लिए /report unsafe से जवाब दें; तत्काल खतरे में Telegram की रिपोर्ट सुविधा का उपयोग करें। हानिकारक सामग्री डाउनलोड या दोबारा वितरित न करें।",
  ur:"رضامندی اور رازداری کا احترام کریں۔ غیر قانونی، استحصالی یا بدسلوکی پر مبنی مواد شیئر نہ کریں۔ حفاظتی مسئلے کے لیے /report unsafe سے جواب دیں؛ فوری خطرے میں Telegram کی رپورٹ سہولت استعمال کریں۔ نقصان دہ مواد ڈاؤن لوڈ یا دوبارہ تقسیم نہ کریں۔",
  es:"Respeta el consentimiento y la privacidad. No compartas contenido ilegal, explotador ni abusivo. Responde con /report unsafe para señalar un problema de seguridad; usa las denuncias de Telegram ante un daño urgente. No descargues ni redistribuyas material dañino.",
  fr:"Respectez le consentement et la vie privée. Ne partagez pas de contenu illégal, abusif ou relevant de l’exploitation. Répondez avec /report unsafe pour signaler un problème de sécurité ; utilisez le signalement Telegram en cas d’urgence. Ne téléchargez ni ne redistribuez de contenu nuisible.",
  de:"Respektiere Einwilligung und Privatsphäre. Teile keine illegalen, ausbeuterischen oder missbräuchlichen Inhalte. Antworte mit /report unsafe bei Sicherheitsbedenken; nutze bei akuter Gefahr die Meldefunktion von Telegram. Lade schädliches Material nicht herunter und verbreite es nicht.",
  pt:"Respeite o consentimento e a privacidade. Não compartilhe conteúdo ilegal, abusivo ou exploratório. Responda com /report unsafe para registrar um problema de segurança; use a denúncia do Telegram em situações urgentes. Não baixe nem redistribua material prejudicial.",
  tr:"Rızaya ve mahremiyete saygı gösterin. Yasa dışı, istismar edici veya kötüye kullanım içeren içerikleri paylaşmayın. Güvenlik endişesini /report unsafe ile yanıtlayarak bildirin; acil durumlarda Telegram'ın bildirim özelliğini kullanın. Zararlı materyali indirmeyin veya yeniden dağıtmayın.",
  id:"Hormati persetujuan dan privasi. Jangan membagikan konten ilegal, eksploitatif, atau abusif. Balas dengan /report unsafe untuk melaporkan masalah keamanan; gunakan fitur laporan Telegram untuk bahaya mendesak. Jangan mengunduh atau menyebarkan ulang materi berbahaya.",
  ms:"Hormati persetujuan dan privasi. Jangan kongsi kandungan haram di sisi undang-undang, eksploitatif atau kesat. Balas dengan /report unsafe untuk melaporkan isu keselamatan; gunakan fungsi laporan Telegram bagi bahaya segera. Jangan muat turun atau edarkan semula bahan berbahaya.",
  ru:"Уважайте согласие и конфиденциальность. Не распространяйте незаконные, эксплуатирующие или оскорбительные материалы. Ответьте с /report unsafe, чтобы сообщить об угрозе безопасности; при срочной угрозе используйте жалобу в Telegram. Не скачивайте и не распространяйте вредоносные материалы.",
  zh:"尊重同意与隐私。不要分享违法、剥削性或虐待性内容。回复 /report unsafe 可记录安全问题；遇到紧急伤害风险，请使用 Telegram 内置举报功能。不要下载或再次传播有害材料。",
  ja:"同意とプライバシーを尊重してください。違法、搾取的、虐待的なコンテンツを共有しないでください。安全上の懸念は /report unsafe で返信し、緊急時は Telegram の通報機能を利用してください。有害な素材をダウンロードしたり再配布したりしないでください。"
});
export const SAFETY_LANGUAGES=Object.freeze(Object.keys(guides));
export function safetyGuide(language="en") {
  const key=typeof language==="string"?language.toLowerCase().split(/[-_]/)[0]:"en";
  return Object.hasOwn(guides,key)?guides[key]:guides.en;
}
