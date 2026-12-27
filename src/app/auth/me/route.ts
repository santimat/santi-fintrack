import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface AuthUserProfile {
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { user: null },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return NextResponse.json(
      { user: null },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const meta = user.user_metadata ?? {};
  const name =
    typeof meta.full_name === "string" && meta.full_name.trim()
      ? meta.full_name.trim()
      : typeof meta.name === "string" && meta.name.trim()
        ? meta.name.trim()
        : null;

  const rawAvatar =
    typeof meta.avatar_url === "string"
      ? meta.avatar_url
      : typeof meta.picture === "string"
        ? meta.picture
        : null;

  const avatarUrl =
    rawAvatar && rawAvatar.startsWith("https://lh3.googleusercontent.com/")
      ? rawAvatar
      : null;

  const profile: AuthUserProfile = {
    email: user.email,
    name,
    avatarUrl,
  };

  return NextResponse.json(
    { user: profile },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
