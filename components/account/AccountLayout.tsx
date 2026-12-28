"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { Profile } from "@/lib/supabase/types";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { useLanguage } from "@/components/LanguageProvider";
import { isAccountLinkActive } from "@/components/account/account-navigation";

const links = [
  ["/account", "მიმოხილვა", "Overview"],
  ["/account/hooma-plus", "Hooma+", "Hooma+"],
  ["/account/orders", "შეკვეთები", "Orders"],
  ["/account/custom-orders", "ინდივიდუალური მოთხოვნები", "Custom requests"],
  ["/account/addresses", "მისამართები", "Addresses"],
  ["/account/settings", "პარამეტრები", "Settings"],
];

export function AccountLayout({ children, profile }: { children: ReactNode; profile: Profile | null }) {
  const { language } = useLanguage();
  const pathname = usePathname();

  return (
    <section className="account-shell mx-auto grid max-w-7xl grid-cols-1 items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:py-12 lg:px-8">
      <aside className="min-w-0 border-b border-hooma-text/10 pb-3 lg:sticky lg:top-36 lg:border-b-0 lg:border-r lg:pr-5">
        <p className="text-xs uppercase tracking-[0.24em] text-hooma-muted">{language === "ka" ? "ანგარიში" : "Account"}</p>
        <p className="mt-2 break-all font-medium">{profile?.email ?? (language === "ka" ? "სატესტო მომხმარებელი" : "Preview customer")}</p>
        <nav aria-label={language === "ka" ? "ანგარიშის მენიუ" : "Account navigation"} className="hide-scrollbar mt-4 flex gap-1 overflow-x-auto pb-2 lg:grid lg:grid-cols-1">
          {links.map(([href, labelKa, labelEn]) => {
            const active = isAccountLinkActive(pathname, href);

            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 shrink-0 items-center rounded-lg px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hooma-accent focus-visible:ring-offset-2 ${
                  active
                    ? "bg-hooma-text font-semibold text-white shadow-sm"
                    : "text-hooma-muted hover:bg-hooma-panel hover:text-hooma-text"
                }`}
              >
                {language === "ka" ? labelKa : labelEn}
              </Link>
            );
          })}
          <LogoutButton className="min-h-11 shrink-0 rounded-lg px-4 py-3 text-left text-sm text-hooma-muted transition hover:bg-hooma-panel hover:text-hooma-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hooma-accent focus-visible:ring-offset-2 disabled:opacity-60 lg:col-span-1" />
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
