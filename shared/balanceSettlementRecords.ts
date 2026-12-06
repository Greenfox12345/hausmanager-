export type SettlementLanguage = "de" | "en" | "es" | "fr" | "zh" | "tr" | "ar";
export type SettlementErrorKey = "unauthorized" | "forbidden" | "invalidInput" | "invalidMembers" | "amount" | "date" | "description" | "requestId" | "conflict" | "notFound" | "recorderOnly" | "expired" | "database";

const locales: Record<SettlementLanguage, string> = {
  de: "de-DE", en: "en-GB", es: "es-ES", fr: "fr-FR", zh: "zh-CN", tr: "tr-TR", ar: "ar-SA",
};
function languageOf(language: string): SettlementLanguage {
  const normalized = language.toLowerCase().split(/[-_]/)[0];
  return Object.prototype.hasOwnProperty.call(locales, normalized) ? normalized as SettlementLanguage : "de";
}

const errors: Record<SettlementLanguage, Record<SettlementErrorKey, string>> = {
  de: {
    unauthorized: "Bitte anmelden, um Ausgleichszahlungen zu verwalten.",
    forbidden: "Du bist nicht als dieses aktive Haushaltsmitglied angemeldet.",
    invalidInput: "Bitte gültige Angaben für die Ausgleichszahlung eingeben.",
    invalidMembers: "Zahlende und empfangende Person müssen zwei verschiedene aktive Mitglieder dieses Haushalts sein.",
    amount: "Der Betrag muss zwischen 0,01 und 9.999.999 Euro liegen und darf höchstens zwei Nachkommastellen haben.",
    date: "Bitte ein gültiges Zahlungsdatum eingeben.",
    description: "Der Kommentar darf höchstens 2000 Zeichen enthalten.",
    requestId: "Die Anfrage benötigt eine gültige UUID.",
    conflict: "Diese Anfrage-ID wurde bereits für eine andere Ausgleichszahlung verwendet.",
    notFound: "Ausgleichszahlung nicht gefunden.",
    recorderOnly: "Nur die erfassende Person kann diese Ausgleichszahlung stornieren.",
    expired: "Ausgleichszahlungen können nur fünf Tage ab Erfassung storniert werden.",
    database: "Datenbank nicht verfügbar.",
  },
  en: {
    unauthorized: "Please sign in to manage settlement payments.",
    forbidden: "You are not signed in as this active household member.",
    invalidInput: "Please enter valid settlement payment details.",
    invalidMembers: "Payer and recipient must be two different active members of this household.",
    amount: "The amount must be between EUR 0.01 and 9,999,999, with at most two decimal places.",
    date: "Please enter a valid payment date.",
    description: "The comment must not exceed 2000 characters.",
    requestId: "The request requires a valid UUID.",
    conflict: "This request ID has already been used for a different settlement payment.",
    notFound: "Settlement payment not found.",
    recorderOnly: "Only the person who recorded this settlement payment can cancel it.",
    expired: "Settlement payments can only be cancelled within five days of recording.",
    database: "Database unavailable.",
  },
  es: {
    unauthorized: "Inicia sesión para gestionar los pagos de compensación.",
    forbidden: "No has iniciado sesión como este miembro activo del hogar.",
    invalidInput: "Introduce datos válidos para el pago de compensación.",
    invalidMembers: "Quien paga y quien recibe deben ser dos miembros activos diferentes de este hogar.",
    amount: "El importe debe estar entre 0,01 y 9.999.999 euros y tener como máximo dos decimales.",
    date: "Introduce una fecha de pago válida.",
    description: "El comentario no debe superar los 2000 caracteres.",
    requestId: "La solicitud requiere un UUID válido.",
    conflict: "Este ID de solicitud ya se utilizó para otro pago de compensación.",
    notFound: "No se encontró el pago de compensación.",
    recorderOnly: "Solo la persona que registró este pago puede anularlo.",
    expired: "Los pagos solo pueden anularse durante los cinco días posteriores al registro.",
    database: "Base de datos no disponible.",
  },
  fr: {
    unauthorized: "Connectez-vous pour gérer les paiements de compensation.",
    forbidden: "Vous n’êtes pas connecté en tant que ce membre actif du foyer.",
    invalidInput: "Veuillez saisir des informations valides pour le paiement de compensation.",
    invalidMembers: "Le payeur et le bénéficiaire doivent être deux membres actifs différents de ce foyer.",
    amount: "Le montant doit être compris entre 0,01 et 9 999 999 euros, avec au maximum deux décimales.",
    date: "Veuillez saisir une date de paiement valide.",
    description: "Le commentaire ne doit pas dépasser 2000 caractères.",
    requestId: "La demande nécessite un UUID valide.",
    conflict: "Cet identifiant de demande a déjà été utilisé pour un autre paiement de compensation.",
    notFound: "Paiement de compensation introuvable.",
    recorderOnly: "Seule la personne qui a enregistré ce paiement peut l’annuler.",
    expired: "Les paiements ne peuvent être annulés que dans les cinq jours suivant leur enregistrement.",
    database: "Base de données indisponible.",
  },
  zh: {
    unauthorized: "请登录以管理结算付款。", forbidden: "您未以此家庭的活跃成员身份登录。",
    invalidInput: "请输入有效的结算付款信息。", invalidMembers: "付款人和收款人必须是此家庭中两位不同的活跃成员。",
    amount: "金额必须在0.01至9,999,999欧元之间，且最多有两位小数。", date: "请输入有效的付款日期。",
    description: "备注不能超过2000个字符。", requestId: "请求需要有效的UUID。",
    conflict: "此请求ID已用于另一笔结算付款。", notFound: "未找到结算付款。",
    recorderOnly: "只有记录此付款的人可以撤销它。", expired: "结算付款只能在记录后的五天内撤销。", database: "数据库不可用。",
  },
  tr: {
    unauthorized: "Denkleştirme ödemelerini yönetmek için giriş yapın.",
    forbidden: "Bu aktif hane üyesi olarak giriş yapmadınız.",
    invalidInput: "Geçerli denkleştirme ödeme bilgileri girin.",
    invalidMembers: "Ödeyen ve alıcı bu hanenin iki farklı aktif üyesi olmalıdır.",
    amount: "Tutar 0,01 ile 9.999.999 avro arasında olmalı ve en fazla iki ondalık basamak içermelidir.",
    date: "Geçerli bir ödeme tarihi girin.", description: "Yorum 2000 karakteri aşmamalıdır.",
    requestId: "İstek için geçerli bir UUID gereklidir.", conflict: "Bu istek kimliği başka bir denkleştirme ödemesi için kullanılmış.",
    notFound: "Denkleştirme ödemesi bulunamadı.", recorderOnly: "Bu ödemeyi yalnızca kaydeden kişi iptal edebilir.",
    expired: "Ödemeler yalnızca kaydedildikten sonraki beş gün içinde iptal edilebilir.", database: "Veritabanı kullanılamıyor.",
  },
  ar: {
    unauthorized: "يرجى تسجيل الدخول لإدارة مدفوعات التسوية.", forbidden: "لم تسجل الدخول بصفتك هذا العضو النشط في المنزل.",
    invalidInput: "يرجى إدخال بيانات صالحة لدفعة التسوية.", invalidMembers: "يجب أن يكون الدافع والمستلم عضوين نشطين مختلفين في هذا المنزل.",
    amount: "يجب أن يكون المبلغ بين 0.01 و9,999,999 يورو وبمنزلتين عشريتين كحد أقصى.", date: "يرجى إدخال تاريخ دفع صالح.",
    description: "يجب ألا يتجاوز التعليق 2000 حرف.", requestId: "يتطلب الطلب UUID صالحًا.",
    conflict: "استُخدم معرّف الطلب هذا بالفعل لدفعة تسوية مختلفة.", notFound: "لم يتم العثور على دفعة التسوية.",
    recorderOnly: "يمكن فقط للشخص الذي سجل هذه الدفعة إلغاؤها.", expired: "يمكن إلغاء المدفوعات خلال خمسة أيام من تسجيلها فقط.", database: "قاعدة البيانات غير متاحة.",
  },
};

export function getSettlementErrorText(language: string, key: SettlementErrorKey): string {
  return errors[languageOf(language)][key];
}

export function formatBalanceSettlementActivityText(input: {
  language: string;
  event: "created" | "deleted";
  payerMemberName: string;
  recipientMemberName: string;
  amount: number | string;
  description?: string | null;
}): string {
  const language = languageOf(input.language);
  const value = Number(input.amount).toLocaleString(locales[language], { style: "currency", currency: "EUR" });
  const payer = input.payerMemberName;
  const recipient = input.recipientMemberName;
  const deleted = input.event === "deleted";
  const texts: Record<SettlementLanguage, string> = {
    de: deleted ? `Ausgleichszahlung storniert: ${payer} → ${recipient}, ${value}.` : `Bereits erfolgte Ausgleichszahlung erfasst: ${payer} → ${recipient}, ${value}.`,
    en: deleted ? `Settlement payment cancelled: ${payer} → ${recipient}, ${value}.` : `Previously completed settlement payment recorded: ${payer} → ${recipient}, ${value}.`,
    es: deleted ? `Pago de compensación anulado: ${payer} → ${recipient}, ${value}.` : `Pago de compensación ya realizado registrado: ${payer} → ${recipient}, ${value}.`,
    fr: deleted ? `Paiement de compensation annulé : ${payer} → ${recipient}, ${value}.` : `Paiement de compensation déjà effectué enregistré : ${payer} → ${recipient}, ${value}.`,
    zh: deleted ? `已撤销结算付款：${payer} → ${recipient}，${value}。` : `已记录先前完成的结算付款：${payer} → ${recipient}，${value}。`,
    tr: deleted ? `Denkleştirme ödemesi iptal edildi: ${payer} → ${recipient}, ${value}.` : `Önceden yapılmış denkleştirme ödemesi kaydedildi: ${payer} → ${recipient}, ${value}.`,
    ar: deleted ? `أُلغيت دفعة التسوية: ${payer} → ${recipient}، ${value}.` : `سُجلت دفعة تسوية تمت سابقًا: ${payer} → ${recipient}، ${value}.`,
  };
  return `${texts[language]}${input.description ? ` · ${input.description}` : ""}`;
}
