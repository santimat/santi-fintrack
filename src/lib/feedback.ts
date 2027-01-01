export const FEEDBACK_ADMIN_EMAIL = "tinomaturo14@gmail.com";

export const FEEDBACK_MESSAGE_MIN_LENGTH = 5;
export const FEEDBACK_MESSAGE_MAX_LENGTH = 2000;
export const FEEDBACK_PAGE_PATH_MAX_LENGTH = 200;

export const FEEDBACK_TYPES = ["idea", "improvement", "bug"] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_STATUSES = ["pending", "in_progress", "done"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export interface FeedbackItem {
  id: string;
  userId: string;
  userEmail: string | null;
  userName: string | null;
  type: FeedbackType;
  message: string;
  pagePath: string;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackTypeMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
  placeholder: string;
}

export const FEEDBACK_TYPE_META: Record<FeedbackType, FeedbackTypeMeta> = {
  idea: {
    label: "Idea",
    badgeClass:
      "bg-warning-soft text-warning border-[rgba(184,110,20,0.22)] dark:border-[rgba(245,180,92,0.26)]",
    dotClass: "bg-warning",
    placeholder: "Contanos qué funcionalidad nueva te gustaría ver en FinTrack...",
  },
  improvement: {
    label: "Mejora",
    badgeClass:
      "bg-[rgba(35,78,107,0.12)] text-tag-blue border-[rgba(35,78,107,0.22)] dark:bg-[rgba(86,154,204,0.18)] dark:text-[#9FD0F5] dark:border-[rgba(159,208,245,0.24)]",
    dotClass: "bg-tag-blue dark:bg-[#9FD0F5]",
    placeholder: "¿Qué pantalla, flujo o detalle creés que podríamos pulir?",
  },
  bug: {
    label: "Bug",
    badgeClass:
      "bg-brand-red-soft text-brand-red border-[rgba(168,35,35,0.22)] dark:border-[rgba(235,112,112,0.26)]",
    dotClass: "bg-brand-red",
    placeholder: "Describí qué pasó y qué esperabas que ocurriera...",
  },
};

export interface FeedbackStatusMeta {
  label: string;
  badgeClass: string;
  activeButtonClass: string;
  accentTextClass: string;
}

export const FEEDBACK_STATUS_META: Record<FeedbackStatus, FeedbackStatusMeta> = {
  pending: {
    label: "Nuevo",
    badgeClass:
      "bg-pill text-foreground border-border",
    activeButtonClass:
      "bg-foreground text-background border-transparent shadow-[0_2px_8px_rgba(74,62,54,0.14)]",
    accentTextClass: "text-foreground",
  },
  in_progress: {
    label: "En progreso",
    badgeClass:
      "bg-warning-soft text-warning border-[rgba(184,110,20,0.24)] dark:border-[rgba(245,180,92,0.28)]",
    activeButtonClass:
      "bg-warning text-white border-[rgba(146,84,12,0.24)] shadow-[0_2px_8px_rgba(184,110,20,0.22)]",
    accentTextClass: "text-warning",
  },
  done: {
    label: "Agregado",
    badgeClass:
      "bg-income-soft text-income border-[rgba(30,107,69,0.24)] dark:border-[rgba(88,196,142,0.28)]",
    activeButtonClass:
      "bg-income text-white border-[rgba(20,82,52,0.24)] shadow-[0_2px_8px_rgba(30,107,69,0.22)]",
    accentTextClass: "text-income",
  },
};

export function isFeedbackAdmin(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === FEEDBACK_ADMIN_EMAIL;
}

export function isFeedbackType(value: unknown): value is FeedbackType {
  return (
    typeof value === "string" &&
    (FEEDBACK_TYPES as readonly string[]).includes(value)
  );
}

export function isFeedbackStatus(value: unknown): value is FeedbackStatus {
  return (
    typeof value === "string" &&
    (FEEDBACK_STATUSES as readonly string[]).includes(value)
  );
}

export function sanitizeFeedbackPagePath(raw?: string | null): string {
  if (typeof raw !== "string") return "/";
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned.startsWith("/") || cleaned.startsWith("//")) return "/";
  const withoutHashOrQuery = cleaned.split(/[?#]/, 1)[0] || "/";
  return withoutHashOrQuery.slice(0, FEEDBACK_PAGE_PATH_MAX_LENGTH) || "/";
}

export function mapFeedbackRow(row: Record<string, unknown>): FeedbackItem {
  return {
    id: String(row.id ?? ""),
    userId: String(row.user_id ?? ""),
    userEmail: typeof row.user_email === "string" ? row.user_email : null,
    userName: typeof row.user_name === "string" ? row.user_name : null,
    type: isFeedbackType(row.type) ? row.type : "idea",
    message: typeof row.message === "string" ? row.message : "",
    pagePath: sanitizeFeedbackPagePath(
      typeof row.page_path === "string" ? row.page_path : "/"
    ),
    status: isFeedbackStatus(row.status) ? row.status : "pending",
    createdAt: typeof row.created_at === "string" ? row.created_at : "",
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : "",
  };
}
