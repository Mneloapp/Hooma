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
 * Confirms email signups directly from Supabase's token hash.
 *
 * Unlike the OAuth PKCE callback, this flow does not depend on the browser
 * retaining the signup code-verifier cookie. Confirmation therefore keeps
 * working when a customer opens the email in another browser context or after
 * the canonical-domain redirect.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  const origin = trustedSiteOrigin();
  let signupReturn: URL | undefined;
  try {
    signupReturn = new URL(requestUrl.searchParams.get("return_to") || "", origin);
  } catch {
    // A malformed optional return address must not invalidate an email token.
  }
  const checkout = signupReturn?.origin === new URL(origin).origin
    && signupReturn.pathname === "/auth/callback" && signupReturn.searchParams.get("next") === "/checkout";
  const requestedNext = checkout ? "/checkout" : safeNextPath(requestUrl.searchParams.get("next"));
  const supabase = await createClient({ interactiveAuth: true });
  const unavailable = () => {
    const retry = new URL("/login?error=unavailable", origin);
    retry.searchParams.set("next", requestedNext);
    return NextResponse.redirect(retry);
  };
  const confirmationError = new URL("/login?error=confirmation", origin);

  if (!tokenHash || type !== "email" || !supabase) {
    return NextResponse.redirect(confirmationError);
  }

  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "email",
  });
  if (isAuthUnavailable(error)) return unavailable();
  if (error) return NextResponse.redirect(confirmationError);

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (isAuthUnavailable(userError)) return unavailable();
  if (!userData.user) return NextResponse.redirect(confirmationError);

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
