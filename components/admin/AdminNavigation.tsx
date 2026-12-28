"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import {
  BadgeCheck, Bot, Boxes, Calculator, CalendarDays, ChevronDown, ClipboardCheck,
  LayoutDashboard, ListChecks, MessagesSquare, Package, Printer, Settings2, ShoppingBag,
  UserRoundCog, Users, Wallet, Workflow, type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  admin: LayoutDashboard, automations: Workflow, hr: CalendarDays,
  products: Package, "audited-products": BadgeCheck, reviews: MessagesSquare,
  "catalog-agent": Bot, "audit-agent": ClipboardCheck, inventory: Boxes,
  orders: ShoppingBag, "custom-orders": Calculator, production: Printer,
  erp: Wallet, customers: Users, settings: Settings2, team: UserRoundCog,
};

export function AdminNavigation({items, mobile = false}: {
  items: {href:string;label:string}[]; mobile?:boolean;
}) {
  const path = usePathname();
  const panel = useRef<HTMLDetailsElement>(null);
  const links = <nav aria-label="მართვა" className="grid gap-1 py-3">
    {items.map(({href,label})=>{
      const active = path===href || (href!=="/admin" && path.startsWith(href+"/"));
      const Icon = icons[href.split("/").at(-1)!] ?? ListChecks;
      return <Link key={href} href={href} aria-current={active?"page":undefined}
        onClick={()=>{if(panel.current) panel.current.open=false;}}
        className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${active
          ? "bg-[#e4efea] font-semibold text-[#254f45]" : "text-hooma-muted hover:bg-hooma-panel hover:text-hooma-text"}`}>
        <Icon className="shrink-0" size={17} strokeWidth={1.7}/>{label}
      </Link>;
    })}
  </nav>;
  return mobile ? <details ref={panel} className="lg:hidden" onKeyDown={e=>{
    if(e.key==="Escape") e.currentTarget.open=false;
  }} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open=false;}}>
    <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-hooma-text/10 px-3 py-2">
      მენიუ <ChevronDown size={15}/>
    </summary>
    <div className="absolute inset-x-3 top-full max-h-[65dvh] overflow-y-auto rounded-lg border border-hooma-text/10 bg-white px-3 shadow-xl">
      {links}
    </div>
  </details> : links;
}
