import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { requireStaff } from "@/lib/supabase/server";
import { privatePageMetadata } from "@/lib/seo";

export const metadata = privatePageMetadata;

export default async function Layout({ children }: { children: ReactNode }) {
  const profile = await requireStaff();
  if (!profile) redirect("/login?next=/admin");
  return <AdminLayout profile={profile}>{children}</AdminLayout>;
}
