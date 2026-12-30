import { isAuthUnavailable } from "@/lib/auth/availability";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { defaultAdminPath, isStaffRole, isUserRole } from "@/lib/auth/permissions";
import { trustedSiteOrigin } from "@/lib/site-origin";

const safeNextPath = (value: string | null) => {
  const safePath = value?.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/account";
  return safePath === "/" ? "/account" : safePath;
};

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const requestedNext = safeNextPath(requestUrl.searchParams.get("next"));
  const failureCode = requestUrl.searchParams.get("flow") === "email" ? "confirmation" : "oauth";
  const origin = trustedSiteOrigin();
  const supabase = await createClient({ interactiveAuth: true });
  const unavailable = () => {
    const retry = new URL("/login?error=unavailable", origin);
    retry.searchParams.set("next", requestedNext);
    return NextResponse.redirect(retry);
  };

  if (!code || !supabase) return NextResponse.redirect(new URL(`/login?error=${failureCode}`, origin));

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (isAuthUnavailable(error)) return unavailable();
  if (error) return NextResponse.redirect(new URL(`/login?error=${failureCode}`, origin));

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (isAuthUnavailable(userError)) return unavailable();
  if (!userData.user) return NextResponse.redirect(new URL(`/login?error=${failureCode}`, origin));

  const { data: profile, error: profileError } = await (supabase as any).from("profiles").select("role,is_active").eq("id", userData.user.id).maybeSingle();
  if (profileError) return unavailable();
  if (!profile?.is_active || !isUserRole(profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return NextResponse.redirect(new URL("/login?error=disabled", origin));
  }

  await (supabase as any).from("profiles").update({ last_login_at: new Date().toISOString() }).eq("id", userData.user.id);
  const next = isStaffRole(profile.role) && requestedNext.startsWith("/account") ? defaultAdminPath(profile.role) : requestedNext;
  return NextResponse.redirect(new URL(next, origin));
}
