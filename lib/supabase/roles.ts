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
    // Fail closed if auth service cannot verify session token
  }

  return null;
}

export function storeRoleHome(role: StoreRole) {
  return role === "admin" ? "/admin" : "/account";
}
