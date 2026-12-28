import { AdminNavigation } from "./AdminNavigation";
import Link from "next/link";
import type { Profile } from "@/lib/supabase/types";
import { hasPermission, roleLabels } from "@/lib/auth/permissions";
import { adminNavItems } from "./AdminSidebar";
import { LogoutButton } from "@/components/auth/LogoutButton";

export function AdminTopbar({ profile }: { profile: Profile | null }) {
  return (
    <header className="sticky top-0 z-20 border-b border-hooma-text/10 bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 break-all">
          <p className="text-xs uppercase tracking-[0.2em] text-hooma-muted">{profile ? roleLabels[profile.role] : "Admin"}</p>
          <p className="font-medium">{profile?.email ?? "Supabase preview mode"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {profile ? <AdminNavigation mobile items={adminNavItems.filter(([, , permission]) => hasPermission(profile.role, permission)).map(([href,label])=>({href,label}))} /> : null}
          <Link href="/shop" className="text-hooma-muted hover:text-hooma-text">მაღაზია</Link>
          <LogoutButton className="rounded-lg border border-hooma-text/10 px-4 py-2 hover:border-hooma-accent disabled:opacity-60" />
        </div>
      </div>
    </header>
  );
}
