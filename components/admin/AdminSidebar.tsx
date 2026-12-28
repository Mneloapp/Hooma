import { BrandLogo } from "@/components/BrandLogo";
import { AdminNavigation } from "./AdminNavigation";
import { hasPermission, type Permission } from "@/lib/auth/permissions";
import type { Profile } from "@/lib/supabase/types";

export const adminNavItems: Array<[string, string, Permission]> = [
  ["/admin", "მთავარი", "admin.access"],
  ["/admin/automations", "ავტომატიზაციები", "team.manage"],
  ["/admin/hr", "HR · დასწრება და KPI", "hr.self"],
  ["/admin/products", "პროდუქტები", "catalog.manage"],
  ["/admin/audited-products", "აუდიტ-დამტკიცებული", "catalog.manage"],
  ["/admin/reviews", "შეფასებები", "catalog.manage"],
  ["/admin/catalog-agent", "Catalog Agent", "catalog.manage"],
  ["/admin/audit-agent", "Audit Agent", "catalog.manage"],
  ["/admin/inventory", "მარაგები", "inventory.manage"],
  ["/admin/orders", "შეკვეთების კანბანი", "orders.manage"],
  ["/admin/custom-orders", "ინდივიდუალური ფასები", "quotes.manage"],
  ["/admin/production", "წარმოება", "production.manage"],
  ["/admin/erp", "ERP და ფინანსები", "finance.manage"],
  ["/admin/customers", "მომხმარებლები", "customers.read"],
  ["/admin/settings", "ფასის პარამეტრები", "pricing.manage"],
  ["/admin/team", "გუნდი და უფლებები", "team.manage"],
];

export function AdminSidebar({ profile }: { profile: Profile | null }) {
  const visibleItems = profile ? adminNavItems.filter(([, , permission]) => hasPermission(profile.role, permission)) : adminNavItems;
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-hooma-text/10 bg-white px-4 pb-5 lg:block">
      <div className="flex h-[72px] items-center gap-4 border-b border-hooma-text/10">
        <BrandLogo className="w-12" />
        <span className="text-sm font-semibold">მართვა</span>
      </div>
      <AdminNavigation items={visibleItems.map(([href,label])=>({href,label}))} />
    </aside>
  );
}
