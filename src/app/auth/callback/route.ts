import { NextResponse, type NextRequest } from "next/server";
import {
  LAST_ACCOUNT_COOKIE,
  serializeLastAccount,
} from "@/lib/auth/last-account";
import {
  AUTH_COOKIE_MAX_AGE,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/acceso?error=config`);
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const forwardedHost = request.headers.get("x-forwarded-host");
      const isLocalEnv = process.env.NODE_ENV === "development";

      const targetUrl = isLocalEnv
        ? `${origin}/`
        : forwardedHost
          ? `https://${forwardedHost}/`
          : `${origin}/`;

      const response = NextResponse.redirect(targetUrl);
      const user = data.user;

      if (user?.email) {
        const meta = user.user_metadata ?? {};
        const name =
          typeof meta.full_name === "string"
            ? meta.full_name
            : typeof meta.name === "string"
              ? meta.name
              : null;
        const avatarUrl =
          typeof meta.avatar_url === "string"
            ? meta.avatar_url
            : typeof meta.picture === "string"
              ? meta.picture
              : null;

        response.cookies.set(
          LAST_ACCOUNT_COOKIE,
          serializeLastAccount({ email: user.email, name, avatarUrl }),
          {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: AUTH_COOKIE_MAX_AGE,
          }
        );
      }

      return response;
    }
  }

  return NextResponse.redirect(`${origin}/acceso?error=oauth`);
}
