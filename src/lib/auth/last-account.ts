export const LAST_ACCOUNT_COOKIE = "fintrack_last_account";

export interface LastAccount {
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export function serializeLastAccount(account: LastAccount): string {
  return encodeURIComponent(JSON.stringify(account));
}

export function parseLastAccount(raw: string | undefined): LastAccount | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<LastAccount>;
    if (typeof parsed.email !== "string" || !parsed.email.includes("@")) {
      return null;
    }

    return {
      email: parsed.email,
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : null,
      avatarUrl:
        typeof parsed.avatarUrl === "string" &&
        parsed.avatarUrl.startsWith("https://lh3.googleusercontent.com/")
          ? parsed.avatarUrl
          : null,
    };
  } catch {
    return null;
  }
}
