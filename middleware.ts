import { authFetch, isAuthUnavailable } from "@/lib/auth/availability";
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import { canAccessAdminPath, defaultAdminPath, isStaffRole, isUserRole } from "@/lib/auth/permissions";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  const protectedPath = pathname.startsWith("/admin") || pathname.startsWith("/account") || pathname.startsWith("/checkout");
  if (!protectedPath) return response;

  // Every automation page performs its own owner/permission check in the Node
  // runtime before loading data. Let that server-side gate handle these routes
  // so a slow Supabase auth round-trip cannot exhaust the Edge middleware
  // deadline and turn the control room into a 504 page.
  if (pathname === "/admin/automations" || pathname.startsWith("/admin/automations/")) {
    return response;
  }

  // Supabase can rotate a refresh token even if a later profile read fails.
  // Keep its cookie changes on redirects and on the temporary error page.
  const withSessionCookies = (result: NextResponse) => {
    for (const cookie of response.cookies.getAll()) result.cookies.set(cookie);
    result.headers.set("Cache-Control", "private, no-store");
    return result;
  };
  const unavailable = () => withSessionCookies(new NextResponse(
    `<!doctype html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Hooma</title><main style="font:16px/1.6 system-ui;color:#242724;max-width:32rem;margin:12vh auto;padding:1.5rem">
    <strong>Hooma</strong><h1 style="font-size:1.4rem">ანგარიშის შემოწმება დროებით ვერ ხერხდება</h1>
    <p>ცოტა ხანში ისევ სცადე.</p><p lang="en">We couldn’t verify your session. Please try again shortly.</p>
    <a href="">თავიდან ცდა / Retry</a></main></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "15", "X-Robots-Tag": "noindex" } },
  ));

  const redirectToLogin = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return withSessionCookies(NextResponse.redirect(url));
  };

  if (!isSupabaseConfigured()) return redirectToLogin();

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    global: { fetch: authFetch },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (isAuthUnavailable(authError)) return unavailable();
  if (!userData.user) return redirectToLogin();

  const { data: profile, error: profileError } = await supabase.from("profiles").select("role,is_active").eq("id", userData.user.id).maybeSingle();
  if (profileError) return unavailable();
  if (!profile?.is_active || !isUserRole(profile.role)) {
    await supabase.auth.signOut({ scope: "local" });
    return redirectToLogin();
  }
  if (pathname.startsWith("/admin") && (!isStaffRole(profile.role) || !canAccessAdminPath(profile.role, pathname))) {
    const url = request.nextUrl.clone();
    url.pathname = isStaffRole(profile.role) ? defaultAdminPath(profile.role) : "/account";
    url.search = "";
    return withSessionCookies(NextResponse.redirect(url));
  }
  if (pathname.startsWith("/account") && isStaffRole(profile.role)) {
    const url = request.nextUrl.clone();
    url.pathname = defaultAdminPath(profile.role);
    url.search = "";
    return withSessionCookies(NextResponse.redirect(url));
  }
  if (pathname.startsWith("/checkout") && isStaffRole(profile.role)) {
    const url = request.nextUrl.clone();
    url.pathname = defaultAdminPath(profile.role);
    url.search = "";
    return withSessionCookies(NextResponse.redirect(url));
  }

  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/checkout/:path*"],
};
