import { authFetch } from "@/lib/auth/availability";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { cache } from "react";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "./config";
import type { Database, Profile } from "./types";
import { hasPermission, isStaffRole, type Permission } from "@/lib/auth/permissions";
import type { UserRole } from "./types";

export async function createClient(options?: { interactiveAuth: boolean }) {
  if (!isSupabaseConfigured()) return null;
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    ...(options?.interactiveAuth ? { global: { fetch: authFetch } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server components cannot set cookies; middleware handles refresh.
        }
      },
    },
  });
}

export async function getSessionUser() {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient({ interactiveAuth: true });
  if (!supabase) return null;
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  return (data as Profile | null) ?? null;
});

export async function requireRole(...roles: UserRole[]) {
  const profile = await getProfile();
  if (!profile || !profile.is_active || !roles.includes(profile.role)) return null;
  return profile;
}

export async function requireStaff() {
  const profile = await getProfile();
  if (!profile || !profile.is_active || !isStaffRole(profile.role)) return null;
  return profile;
}

export async function requirePermission(permission: Permission) {
  const profile = await getProfile();
  if (!profile || !profile.is_active || !hasPermission(profile.role, permission)) return null;
  return profile;
}
