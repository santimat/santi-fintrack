import { buildClampedIsoDate, diffIsoDatesInDays } from "@/lib/installments";
import type { Currency } from "@/lib/wallets";

export const QUICK_TRIAL_DURATION_DAYS = [7, 14, 30, 60, 90] as const;

export const CUSTOM_SERVICE_KEY = "custom";

export interface PopularService {
  key: string;
  name: string;
  category: string;
  defaultCurrency: Currency;
  color: string;
  keywords: readonly string[];
}

export const POPULAR_SERVICES: readonly PopularService[] = [
  {
    key: "chatgpt",
    name: "ChatGPT Plus",
    category: "IA y productividad",
    defaultCurrency: "USD",
    color: "#10A37F",
    keywords: ["openai", "gpt", "chatgpt", "ia", "ai"],
  },
  {
    key: "netflix",
    name: "Netflix",
    category: "Streaming",
    defaultCurrency: "ARS",
    color: "#E50914",
    keywords: ["netflix", "series", "peliculas", "streaming"],
  },
  {
    key: "spotify",
    name: "Spotify",
    category: "Música",
    defaultCurrency: "ARS",
    color: "#1DB954",
    keywords: ["spotify", "musica", "audio", "podcast"],
  },
  {
    key: "youtube",
    name: "YouTube Premium",
    category: "Video y música",
    defaultCurrency: "ARS",
    color: "#FF0000",
    keywords: ["youtube", "yt", "video", "musica", "google"],
  },
  {
    key: "icloud",
    name: "iCloud+",
    category: "Almacenamiento",
    defaultCurrency: "USD",
    color: "#007AFF",
    keywords: ["icloud", "apple", "nube", "cloud", "almacenamiento"],
  },
  {
    key: "claude",
    name: "Claude Pro",
    category: "IA y productividad",
    defaultCurrency: "USD",
    color: "#D97757",
    keywords: ["claude", "anthropic", "ia", "ai"],
  },
  {
    key: "gemini",
    name: "Google Gemini",
    category: "IA y productividad",
    defaultCurrency: "USD",
    color: "#4285F4",
    keywords: ["gemini", "google", "ia", "ai", "bard"],
  },
  {
    key: "figma",
    name: "Figma Professional",
    category: "Diseño",
    defaultCurrency: "USD",
    color: "#A259FF",
    keywords: ["figma", "diseno", "ui", "ux"],
  },
  {
    key: "disney",
    name: "Disney+",
    category: "Streaming",
    defaultCurrency: "ARS",
    color: "#113CCF",
    keywords: ["disney", "star", "streaming"],
  },
  {
    key: "prime-video",
    name: "Prime Video",
    category: "Streaming",
    defaultCurrency: "ARS",
    color: "#00A8E1",
    keywords: ["prime", "amazon", "video", "streaming"],
  },
  {
    key: "max",
    name: "Max",
    category: "Streaming",
    defaultCurrency: "ARS",
    color: "#002BE7",
    keywords: ["max", "hbo", "streaming"],
  },
  {
    key: "meli-plus",
    name: "Meli+",
    category: "Suscripción y streaming",
    defaultCurrency: "ARS",
    color: "#FFE600",
    keywords: ["meli", "meli+", "meli plus", "mercado libre", "mercadolibre", "envios", "streaming"],
  },
  {
    key: "google-one",
    name: "Google One",
    category: "Almacenamiento",
    defaultCurrency: "USD",
    color: "#4285F4",
    keywords: ["google", "drive", "nube", "storage"],
  },
  {
    key: "github",
    name: "GitHub Copilot",
    category: "Desarrollo",
    defaultCurrency: "USD",
    color: "#24292F",
    keywords: ["github", "copilot", "dev", "codigo", "code"],
  },
  {
    key: "notion",
    name: "Notion",
    category: "Productividad",
    defaultCurrency: "USD",
    color: "#191919",
    keywords: ["notion", "notas", "productividad"],
  },
  {
    key: "microsoft",
    name: "Microsoft 365",
    category: "Productividad",
    defaultCurrency: "USD",
    color: "#00A4EF",
    keywords: ["microsoft", "office", "365", "onedrive"],
  },
  {
    key: "adobe",
    name: "Adobe Creative Cloud",
    category: "Diseño",
    defaultCurrency: "USD",
    color: "#FA0F00",
    keywords: ["adobe", "photoshop", "creative", "illustrator"],
  },
  {
    key: "canva",
    name: "Canva Pro",
    category: "Diseño",
    defaultCurrency: "USD",
    color: "#00C4CC",
    keywords: ["canva", "diseno"],
  },
  {
    key: "dropbox",
    name: "Dropbox",
    category: "Almacenamiento",
    defaultCurrency: "USD",
    color: "#0061FF",
    keywords: ["dropbox", "nube", "storage"],
  },
  {
    key: "crunchyroll",
    name: "Crunchyroll",
    category: "Anime y streaming",
    defaultCurrency: "ARS",
    color: "#F47521",
    keywords: ["crunchyroll", "anime", "streaming"],
  },
  {
    key: "playstation",
    name: "PlayStation Plus",
    category: "Gaming",
    defaultCurrency: "USD",
    color: "#003791",
    keywords: ["playstation", "psn", "ps plus", "sony", "gaming"],
  },
  {
    key: "xbox",
    name: "Xbox Game Pass",
    category: "Gaming",
    defaultCurrency: "USD",
    color: "#107C10",
    keywords: ["xbox", "game pass", "gaming"],
  },
  {
    key: "discord",
    name: "Discord Nitro",
    category: "Social y gaming",
    defaultCurrency: "USD",
    color: "#5865F2",
    keywords: ["discord", "nitro", "gaming", "chat", "social"],
  },
  {
    key: "duolingo",
    name: "Duolingo Super",
    category: "Educación",
    defaultCurrency: "USD",
    color: "#58CC02",
    keywords: ["duolingo", "idiomas", "ingles", "educacion", "curso"],
  },
  {
    key: "movistar",
    name: "Movistar",
    category: "Telefonía e internet",
    defaultCurrency: "ARS",
    color: "#019DF4",
    keywords: ["movistar", "fibra", "celular", "telefonia", "internet", "plan"],
  },
  {
    key: "tuenti",
    name: "Tuenti",
    category: "Telefonía",
    defaultCurrency: "ARS",
    color: "#FF0066",
    keywords: ["tuenti", "celular", "telefonia", "linea", "gigas", "plan"],
  },
  {
    key: "personal",
    name: "Personal / Flow",
    category: "Telefonía e internet",
    defaultCurrency: "ARS",
    color: "#00B2E3",
    keywords: ["personal", "flow", "fibertel", "telecom", "internet", "cable", "celular"],
  },
  {
    key: "claro",
    name: "Claro",
    category: "Telefonía e internet",
    defaultCurrency: "ARS",
    color: "#DA291C",
    keywords: ["claro", "celular", "fibra", "internet", "telefonia", "plan"],
  },
  {
    key: "telecentro",
    name: "Telecentro",
    category: "Internet y TV",
    defaultCurrency: "ARS",
    color: "#0070BA",
    keywords: ["telecentro", "internet", "wifi", "cable", "tv"],
  },
  {
    key: "starlink",
    name: "Starlink",
    category: "Internet",
    defaultCurrency: "ARS",
    color: "#111111",
    keywords: ["starlink", "spacex", "satelital", "internet", "wifi"],
  },
];

export const SUBSCRIPTION_LOGO_KEYS = new Set<string>(
  POPULAR_SERVICES.map((svc) => svc.key)
);

export const POPULAR_SERVICE_BY_KEY = new Map<string, PopularService>(
  POPULAR_SERVICES.map((svc) => [svc.key, svc])
);

export interface SubscriptionLucideIconOption {
  key: string;
  label: string;
  keywords: readonly string[];
}

export const SUBSCRIPTION_LUCIDE_ICONS: readonly SubscriptionLucideIconOption[] = [
  { key: "dumbbell", label: "Gimnasio", keywords: ["gym", "gimnasio", "deporte", "fitness", "entreno"] },
  { key: "tv", label: "Streaming", keywords: ["tv", "tele", "streaming", "video", "series", "peliculas"] },
  { key: "music", label: "Música", keywords: ["musica", "music", "audio", "podcast", "sonido"] },
  { key: "cloud", label: "Nube", keywords: ["nube", "cloud", "storage", "almacenamiento", "backup"] },
  { key: "sparkles", label: "IA", keywords: ["ia", "ai", "inteligencia", "magia", "assistant", "bot"] },
  { key: "gamepad-2", label: "Gaming", keywords: ["gaming", "juegos", "games", "consola", "play"] },
  { key: "wifi", label: "Internet", keywords: ["wifi", "internet", "fibra", "red", "datos"] },
  { key: "newspaper", label: "Noticias", keywords: ["noticias", "diario", "revista", "news", "prensa"] },
  { key: "shield", label: "Seguridad", keywords: ["seguridad", "vpn", "antivirus", "seguro", "shield"] },
  { key: "graduation-cap", label: "Educación", keywords: ["educacion", "curso", "clases", "estudio", "universidad"] },
  { key: "heart-pulse", label: "Salud", keywords: ["salud", "prepaga", "obra social", "medico", "bienestar"] },
  { key: "server", label: "Servidor", keywords: ["servidor", "server", "hosting", "dominio", "vps"] },
  { key: "smartphone", label: "Celular", keywords: ["celular", "telefono", "linea", "movil", "plan"] },
  { key: "film", label: "Cine", keywords: ["cine", "peliculas", "film", "entretenimiento"] },
  { key: "book-open", label: "Libros", keywords: ["libros", "lectura", "kindle", "ebook", "book"] },
  { key: "headphones", label: "Audiolibros", keywords: ["audio", "auriculares", "podcast", "headphones"] },
  { key: "car", label: "Movilidad", keywords: ["auto", "estacionamiento", "seguro", "cochera", "movilidad"] },
  { key: "home", label: "Hogar", keywords: ["hogar", "casa", "expensas", "luz", "agua", "gas"] },
  { key: "zap", label: "Energía", keywords: ["luz", "energia", "electricidad", "servicio", "zap"] },
  { key: "briefcase", label: "Trabajo", keywords: ["trabajo", "software", "saas", "negocio", "herramienta"] },
  { key: "camera", label: "Foto y video", keywords: ["foto", "camara", "edicion", "video"] },
  { key: "code-2", label: "Desarrollo", keywords: ["codigo", "dev", "programacion", "api", "code"] },
  { key: "mail", label: "Correo", keywords: ["mail", "correo", "email", "newsletter"] },
  { key: "repeat", label: "Recurrente", keywords: ["otro", "recurrente", "suscripcion", "general"] },
];

export const VALID_SUBSCRIPTION_ICON_KEYS = new Set<string>(
  SUBSCRIPTION_LUCIDE_ICONS.map((item) => item.key)
);

export const DEFAULT_CUSTOM_ICON_KEY = "repeat";

export function inferServiceKeyFromName(name: string): string | null {
  const lower = name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!lower) return null;

  for (const svc of POPULAR_SERVICES) {
    const normalizedSvcName = svc.name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (lower.includes(normalizedSvcName)) return svc.key;
    if (svc.key === "chatgpt" && /\b(chatgpt|openai|gpt)\b/.test(lower)) return svc.key;
    if (svc.key === "netflix" && /\bnetflix\b/.test(lower)) return svc.key;
    if (svc.key === "spotify" && /\bspotify\b/.test(lower)) return svc.key;
    if (svc.key === "youtube" && /\byoutube\b/.test(lower)) return svc.key;
    if (svc.key === "icloud" && /\bicloud\b/.test(lower)) return svc.key;
    if (svc.key === "claude" && /\b(claude|anthropic)\b/.test(lower)) return svc.key;
    if (svc.key === "gemini" && /\b(gemini|google gemini)\b/.test(lower)) return svc.key;
    if (svc.key === "figma" && /\bfigma\b/.test(lower)) return svc.key;
    if (svc.key === "disney" && /\bdisney\b/.test(lower)) return svc.key;
    if (svc.key === "prime-video" && /\b(prime video|amazon prime)\b/.test(lower)) return svc.key;
    if (svc.key === "max" && /\b(hbo|hbo max)\b/.test(lower)) return svc.key;
    if (svc.key === "meli-plus" && /(\bmeli\s*\+|\bmeli plus\b|\bmercado\s*libre\b)/.test(lower)) return svc.key;
    if (svc.key === "google-one" && /\bgoogle one\b/.test(lower)) return svc.key;
    if (svc.key === "github" && /\b(github|copilot)\b/.test(lower)) return svc.key;
    if (svc.key === "notion" && /\bnotion\b/.test(lower)) return svc.key;
    if (svc.key === "microsoft" && /\b(microsoft 365|office 365)\b/.test(lower)) return svc.key;
    if (svc.key === "adobe" && /\badobe\b/.test(lower)) return svc.key;
    if (svc.key === "canva" && /\bcanva\b/.test(lower)) return svc.key;
    if (svc.key === "dropbox" && /\bdropbox\b/.test(lower)) return svc.key;
    if (svc.key === "crunchyroll" && /\bcrunchyroll\b/.test(lower)) return svc.key;
    if (svc.key === "playstation" && /\b(playstation|ps plus|psn)\b/.test(lower)) return svc.key;
    if (svc.key === "xbox" && /\b(xbox|game pass)\b/.test(lower)) return svc.key;
    if (svc.key === "discord" && /\b(discord|nitro)\b/.test(lower)) return svc.key;
    if (svc.key === "duolingo" && /\bduolingo\b/.test(lower)) return svc.key;
    if (svc.key === "movistar" && /\bmovistar\b/.test(lower)) return svc.key;
    if (svc.key === "tuenti" && /\btuenti\b/.test(lower)) return svc.key;
    if (svc.key === "personal" && /\b(personal|flow|fibertel)\b/.test(lower)) return svc.key;
    if (svc.key === "claro" && /\bclaro\b/.test(lower)) return svc.key;
    if (svc.key === "telecentro" && /\btelecentro\b/.test(lower)) return svc.key;
    if (svc.key === "starlink" && /\bstarlink\b/.test(lower)) return svc.key;
  }

  return null;
}

export function inferIconKeyFromName(name: string): string {
  const lower = name.trim().toLowerCase();
  if (/gym|gimnasio|crossfit|megatlon|sportclub|smartfit|fitness/.test(lower)) return "dumbbell";
  if (/wifi|internet|fibertel|personal flow|telecentro|movistar|claro/.test(lower)) return "wifi";
  if (/luz|edenor|edesur|gas|metrogas|agua|aysa/.test(lower)) return "zap";
  if (/diario|nacion|clarin|infobae|times|news/.test(lower)) return "newspaper";
  if (/vpn|seguro|antivirus|1password|bitwarden/.test(lower)) return "shield";
  if (/salud|osde|swiss|galeno|medicus|omint|prepaga/.test(lower)) return "heart-pulse";
  if (/curso|platzi|udemy|coursera|duolingo|facultad/.test(lower)) return "graduation-cap";
  if (/server|hosting|vercel|railway|supabase|aws|cloudflare|dominio/.test(lower)) return "server";
  if (/celular|linea|tuenti/.test(lower)) return "smartphone";
  if (/tv|cable|flow|directv/.test(lower)) return "tv";
  if (/musica|apple music|deezer|tidal/.test(lower)) return "music";
  if (/nube|cloud|drive|backup/.test(lower)) return "cloud";
  return DEFAULT_CUSTOM_ICON_KEY;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days)
  );
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const SUBSCRIPTION_SELECT_BASE =
  "id, name, amount, currency, billing_day, billing_reminder_enabled, billing_reminder_days_before, wallet_id, reserve_id, active, is_trial, trial_started_at, trial_ends_at, trial_reminder_enabled, trial_reminder_days_before, note, created_at";

export const SUBSCRIPTION_SELECT_FULL = `${SUBSCRIPTION_SELECT_BASE}, service_key, icon`;

export function isMissingSubscriptionColumnError(
  error: { code?: string; message?: string } | null | undefined
): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "PGRST204") return true;
  const msg = (error.message ?? "").toLowerCase();
  return (
    (msg.includes("service_key") || msg.includes("icon")) &&
    (msg.includes("column") || msg.includes("schema cache") || msg.includes("does not exist"))
  );
}

export interface Subscription {
  id: string;
  name: string;
  amount: number;
  currency: Currency;
  billing_day: number | null;
  billing_reminder_enabled: boolean;
  billing_reminder_days_before: number;
  wallet_id: string | null;
  reserve_id: string | null;
  active: boolean;
  is_trial: boolean;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  trial_reminder_enabled: boolean;
  trial_reminder_days_before: number;
  note: string | null;
  service_key?: string | null;
  icon?: string | null;
  created_at: string;
}

export type ResolvedSubscriptionVisual =
  | { kind: "brand"; serviceKey: string; service: PopularService }
  | { kind: "lucide"; iconKey: string };

export function resolveSubscriptionVisual(
  sub: Pick<Subscription, "name" | "service_key" | "icon">
): ResolvedSubscriptionVisual {
  const explicitKey = sub.service_key?.trim() || null;

  if (explicitKey && explicitKey !== CUSTOM_SERVICE_KEY) {
    const svc = POPULAR_SERVICE_BY_KEY.get(explicitKey);
    if (svc) {
      return { kind: "brand", serviceKey: svc.key, service: svc };
    }
  }

  if (explicitKey === CUSTOM_SERVICE_KEY) {
    const iconKey =
      sub.icon && VALID_SUBSCRIPTION_ICON_KEYS.has(sub.icon)
        ? sub.icon
        : inferIconKeyFromName(sub.name);
    return { kind: "lucide", iconKey };
  }

  const inferredKey = inferServiceKeyFromName(sub.name);
  if (inferredKey) {
    const svc = POPULAR_SERVICE_BY_KEY.get(inferredKey);
    if (svc) {
      return { kind: "brand", serviceKey: svc.key, service: svc };
    }
  }

  const iconKey =
    sub.icon && VALID_SUBSCRIPTION_ICON_KEYS.has(sub.icon)
      ? sub.icon
      : inferIconKeyFromName(sub.name);
  return { kind: "lucide", iconKey };
}

export type TrialUrgency = "expired" | "urgent" | "upcoming" | "normal";

export interface SubscriptionTrialStatus {
  isActiveTrial: boolean;
  daysUntilEnd: number | null;
  urgency: TrialUrgency | null;
  isWithinAlertWindow: boolean;
}

export function computeSubscriptionTrialStatus(
  sub: Subscription,
  todayIso: string
): SubscriptionTrialStatus {
  if (!sub.active || !sub.is_trial || !sub.trial_ends_at) {
    return {
      isActiveTrial: false,
      daysUntilEnd: null,
      urgency: null,
      isWithinAlertWindow: false,
    };
  }

  const daysUntilEnd = diffIsoDatesInDays(todayIso, sub.trial_ends_at);
  const alertWindowDays = sub.trial_reminder_enabled
    ? Math.max(sub.trial_reminder_days_before, 0)
    : 3;
  const isWithinAlertWindow = daysUntilEnd <= alertWindowDays;

  let urgency: TrialUrgency = "normal";
  if (daysUntilEnd < 0) {
    urgency = "expired";
  } else if (daysUntilEnd <= 1) {
    urgency = "urgent";
  } else if (daysUntilEnd <= Math.max(alertWindowDays, 3)) {
    urgency = "upcoming";
  }

  return {
    isActiveTrial: true,
    daysUntilEnd,
    urgency,
    isWithinAlertWindow,
  };
}

export interface SubscriptionBillingStatus {
  nextBillingDate: string | null;
  daysUntilBilling: number | null;
  isWithinReminderWindow: boolean;
  isOverdueThisMonth: boolean;
  daysOverdueThisMonth: number;
}

export function computeSubscriptionBillingStatus(
  sub: Pick<
    Subscription,
    | "active"
    | "is_trial"
    | "billing_day"
    | "billing_reminder_enabled"
    | "billing_reminder_days_before"
  >,
  todayIso: string,
  paidThisMonth: boolean
): SubscriptionBillingStatus {
  if (
    !sub.active ||
    sub.is_trial ||
    !sub.billing_day ||
    sub.billing_day < 1 ||
    sub.billing_day > 31
  ) {
    return {
      nextBillingDate: null,
      daysUntilBilling: null,
      isWithinReminderWindow: false,
      isOverdueThisMonth: false,
      daysOverdueThisMonth: 0,
    };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(todayIso);
  if (!match) {
    return {
      nextBillingDate: null,
      daysUntilBilling: null,
      isWithinReminderWindow: false,
      isOverdueThisMonth: false,
      daysOverdueThisMonth: 0,
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const thisMonthBilling = buildClampedIsoDate(year, month, sub.billing_day);
  const isOverdueThisMonth = !paidThisMonth && todayIso > thisMonthBilling;
  const daysOverdueThisMonth = isOverdueThisMonth
    ? diffIsoDatesInDays(thisMonthBilling, todayIso)
    : 0;

  const nextBillingDate =
    paidThisMonth || todayIso > thisMonthBilling
      ? buildClampedIsoDate(year, month + 1, sub.billing_day)
      : thisMonthBilling;

  const daysUntilBilling = diffIsoDatesInDays(todayIso, nextBillingDate);
  const windowDays = Math.max(0, Number(sub.billing_reminder_days_before) || 0);
  const isWithinReminderWindow =
    sub.billing_reminder_enabled &&
    daysUntilBilling >= 0 &&
    daysUntilBilling <= windowDays;

  return {
    nextBillingDate,
    daysUntilBilling,
    isWithinReminderWindow,
    isOverdueThisMonth,
    daysOverdueThisMonth,
  };
}

export interface SubscriptionsSummary {
  activeCount: number;
  trialCount: number;
  upcomingTrialAlertsCount: number;
  nextTrialEndsInDays: number | null;
  totalCount: number;
  arsSum: number;
  usdSum: number;
  totalEstimatedArs: number;
}

export function summarizeSubscriptions(
  subscriptions: Subscription[],
  usdToArsRate: number | null,
  todayIso = ""
): SubscriptionsSummary {
  let activeCount = 0;
  let trialCount = 0;
  let upcomingTrialAlertsCount = 0;
  let nextTrialEndsInDays: number | null = null;
  let arsSum = 0;
  let usdSum = 0;

  for (const sub of subscriptions) {
    if (!sub.active) continue;
    activeCount += 1;

    if (sub.is_trial) {
      trialCount += 1;
      if (todayIso && sub.trial_ends_at) {
        const trial = computeSubscriptionTrialStatus(sub, todayIso);
        if (trial.isWithinAlertWindow && trial.daysUntilEnd !== null) {
          upcomingTrialAlertsCount += 1;
          if (
            nextTrialEndsInDays === null ||
            trial.daysUntilEnd < nextTrialEndsInDays
          ) {
            nextTrialEndsInDays = trial.daysUntilEnd;
          }
        }
      }
      continue;
    }

    const amt = Number(sub.amount) || 0;
    if (sub.currency === "USD") {
      usdSum += amt;
    } else {
      arsSum += amt;
    }
  }

  const usdInArs =
    usdToArsRate && usdToArsRate > 0 ? usdSum * usdToArsRate : 0;

  return {
    activeCount,
    trialCount,
    upcomingTrialAlertsCount,
    nextTrialEndsInDays,
    totalCount: subscriptions.length,
    arsSum: Math.round(arsSum * 100) / 100,
    usdSum: Math.round(usdSum * 100) / 100,
    totalEstimatedArs: Math.round((arsSum + usdInArs) * 100) / 100,
  };
}

export function mapSubscriptionRow(row: Record<string, unknown>): Subscription {
  return {
    id: String(row.id),
    name: String(row.name),
    amount: Number(row.amount) || 0,
    currency: (row.currency === "USD" ? "USD" : "ARS") as Currency,
    billing_day:
      row.billing_day !== null && row.billing_day !== undefined
        ? Number(row.billing_day)
        : null,
    billing_reminder_enabled: Boolean(row.billing_reminder_enabled),
    billing_reminder_days_before:
      row.billing_reminder_days_before !== null &&
      row.billing_reminder_days_before !== undefined
        ? Number(row.billing_reminder_days_before)
        : 3,
    wallet_id: row.wallet_id ? String(row.wallet_id) : null,
    reserve_id: row.reserve_id ? String(row.reserve_id) : null,
    active: Boolean(row.active),
    is_trial: Boolean(row.is_trial),
    trial_started_at: row.trial_started_at ? String(row.trial_started_at) : null,
    trial_ends_at: row.trial_ends_at ? String(row.trial_ends_at) : null,
    trial_reminder_enabled: Boolean(row.trial_reminder_enabled),
    trial_reminder_days_before:
      row.trial_reminder_days_before !== null &&
      row.trial_reminder_days_before !== undefined
        ? Number(row.trial_reminder_days_before)
        : 3,
    note: row.note ? String(row.note) : null,
    service_key: row.service_key ? String(row.service_key) : null,
    icon: row.icon ? String(row.icon) : null,
    created_at: String(row.created_at),
  };
}

const MONTHS_SHORT_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

export function formatShortDayMonth(isoDate: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const monthIdx = Number(match[1]) - 1;
  const day = Number(match[2]);
  return `${day} ${MONTHS_SHORT_ES[monthIdx] ?? ""}`;
}

export function getMonthShortEs(monthKey: string): string {
  const match = /^\d{4}-(\d{2})/.exec(monthKey);
  if (!match) return "mes";
  const monthIdx = Number(match[1]) - 1;
  return `${MONTHS_SHORT_ES[monthIdx] ?? "mes"}.`;
}
