import type { ReactNode } from "react";
import type { Profile } from "@/lib/supabase/types";
import { AdminSidebar } from "./AdminSidebar";
import { AdminTopbar } from "./AdminTopbar";

export function AdminLayout({ children, profile }: { children: ReactNode; profile: Profile | null }) {
  return (
    <div className="operations-shell min-h-screen bg-[#f5f7f6] text-hooma-text lg:flex">
      <AdminSidebar profile={profile} />
      <div className="min-w-0 flex-1">
        <AdminTopbar profile={profile} />
        <div className="operations-content mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </div>
    </div>
  );
}
