import { isAuthUnavailable } from "@/lib/auth/availability";
import { NextResponse } from "next/server";
import { defaultAdminPath, isStaffRole, isUserRole } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { trustedSiteOrigin } from "@/lib/site-origin";

const safeNextPath = (value: string | null) => {
  const safePath = value?.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/account";
  return safePath === "/" ? "/account" : safePath;
};

/**
 * Finishes a browser-native provider sign-in after Supabase has stored the
 * session cookies. Keeping the authorization check on the server gives the
 * Google Identity Services flow the same disabled-user and staff routing
 * guarantees as the regular OAuth callback.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const requestedNext = safeNextPath(requestUrl.searchParams.get("next"));
  const origin = trustedSiteOrigin();
  const supabase = await createClient({ interactiveAuth: true });
  const unavailable = () => {
    const retry = new URL("/login?error=unavailable", origin);
    retry.searchParams.set("next", requestedNext);
    return NextResponse.redirect(retry);
  };

  if (!supabase) return NextResponse.redirect(new URL("/login?error=config", origin));

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (isAuthUnavailable(userError)) return unavailable();
  if (!userData.user) return NextResponse.redirect(new URL("/login?error=oauth", origin));

  const { data: profile, error: profileError } = await (supabase as any)
    .from("profiles")
    .select("role,is_active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profileError) return unavailable();
  if (!profile?.is_active || !isUserRole(profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.redirect(new URL("/login?error=disabled", origin));
  }

  await (supabase as any)
    .from("profiles")
    .update({ last_login_at: new Date().toISOString() })
    .eq("id", userData.user.id);

  const next = isStaffRole(profile.role) && requestedNext.startsWith("/account")
    ? defaultAdminPath(profile.role)
    : requestedNext;
  return NextResponse.redirect(new URL(next, origin));
}
