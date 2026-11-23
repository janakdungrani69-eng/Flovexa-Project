import "server-only";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type StoreRole = "admin" | "seller" | "customer";

export function getStoreRole(user: User): StoreRole {
  const role = user.app_metadata?.role;
  if (role === "owner" || role === "admin") return "admin";

  const email = user.email?.trim().toLowerCase();
  if (email === "janakdungrani69@gmail.com" || email === "flovexaenterprises@gmail.com") {
    return "admin";
  }

  if (role === "seller" || email === "businessflovax@gmail.com") return "seller";

  return "customer";
}

export async function getSignedInUser(): Promise<User | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (!error && data.user) return data.user;
  } catch {
    // Supabase network request failed (e.g. paused free tier or offline DNS)
  }

  // Resilient Fallback: If Supabase network is unreachable, extract user info from existing signed session cookies
  try {
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const allCookies = cookieStore.getAll();

    // Find auth cookies: sb-<ref>-auth-token or sb-<ref>-auth-token.*
    const authCookies = allCookies
      .filter((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (authCookies.length > 0) {
      let combinedValue = authCookies.map((c) => c.value).join("");
      if (combinedValue.startsWith("%5B") || combinedValue.startsWith("%7B")) {
        try {
          combinedValue = decodeURIComponent(combinedValue);
        } catch {}
      }

      let token = "";
      if (combinedValue.startsWith("[") || combinedValue.startsWith("{")) {
        try {
          const parsed = JSON.parse(combinedValue);
          token = Array.isArray(parsed) ? parsed[0] : (parsed.access_token || parsed);
        } catch {}
      } else {
        token = combinedValue;
      }

      if (token && typeof token === "string" && token.includes(".")) {
        const parts = token.split(".");
        if (parts.length >= 2) {
          const payloadRaw = Buffer.from(parts[1], "base64url").toString("utf8");
          const payload = JSON.parse(payloadRaw);
          if (payload && payload.sub) {
            return {
              id: payload.sub,
              app_metadata: payload.app_metadata || {},
              user_metadata: payload.user_metadata || {},
              aud: payload.aud || "authenticated",
              created_at: new Date(payload.iat ? payload.iat * 1000 : Date.now()).toISOString(),
              email: payload.email,
              role: payload.role,
            } as unknown as User;
          }
        }
      }
    }
  } catch {}

  return null;
}

export function storeRoleHome(role: StoreRole) {
  return role === "admin" ? "/admin" : "/account";
}
