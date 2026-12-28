"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, MapPin, Menu, Package, ShoppingCart, UserRound, X } from "lucide-react";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { catalogCategories } from "@/data/catalog";
import { useCart } from "./CartContext";
import { BrandLogo } from "./BrandLogo";
import { LanguageToggle } from "./LanguageToggle";
import { useLanguage } from "./LanguageProvider";
import { categoryPath } from "@/lib/seo";
import { createClient } from "@/lib/supabase/client";
import { CatalogSearch } from "./CatalogSearch";
import NotificationBell from "./notifications/NotificationBell";

type HeaderAccount = { signedIn: boolean; name: string; initial: string };

function accountFromUser(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null): HeaderAccount {
  if (!user) return { signedIn: false, name: "", initial: "" };
  const metadataName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const name = metadataName || user.email?.split("@")[0] || "მომხმარებელი";
  return { signedIn: true, name, initial: name.charAt(0).toLocaleUpperCase("ka-GE") || "✓" };
}

const deliveryCities = [
  ["tbilisi", "თბილისი", "Tbilisi"], ["batumi", "ბათუმი", "Batumi"],
  ["kutaisi", "ქუთაისი", "Kutaisi"], ["rustavi", "რუსთავი", "Rustavi"],
  ["gori", "გორი", "Gori"], ["zugdidi", "ზუგდიდი", "Zugdidi"],
  ["poti", "ფოთი", "Poti"], ["telavi", "თელავი", "Telavi"],
  ["other", "სხვა ქალაქი", "Other city"],
];

export function Header() {
  const { language } = useLanguage();
  const georgian = language === "ka";
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);
  const menuRef = useRef<HTMLDialogElement>(null);
  const locationRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [deliveryCity, setDeliveryCity] = useState("tbilisi");
  const [account, setAccount] = useState<HeaderAccount>({ signedIn: false, name: "", initial: "" });
  const { openCart, count } = useCart();
  const deliveryCityLabel = deliveryCities.find(([value]) => value === deliveryCity)?.[georgian ? 1 : 2] ?? deliveryCity;
  const utilityLinks = [
    ["Hooma+", "/hooma-plus"],
    [georgian ? "დღის შეთავაზებები" : "Daily deals", "/deals"],
    [georgian ? "როგორ შევუკვეთოთ?" : "How to order", "/how-it-works"],
    [georgian ? "შეკვეთის ტრეკინგი" : "Order tracking", "/account/orders"],
    [georgian ? "ინდივიდუალური შეკვეთა" : "Custom order", "/account/custom-orders"],
  ];

  useEffect(() => {
    const savedCity = window.localStorage.getItem("hooma-delivery-city");
    if (savedCity) {
      const legacyCity = deliveryCities.find(([, ka, en]) => ka === savedCity || en === savedCity)?.[0];
      setDeliveryCity(legacyCity ?? savedCity);
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let active = true;
    supabase.auth.getUser().then(({ data }) => { if (active) setAccount(accountFromUser(data.user)); });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setAccount(accountFromUser(session?.user ?? null));
    });
    return () => { active = false; authListener.subscription.unsubscribe(); };
  }, []);


  useEffect(() => {
    const dialog = open ? menuRef.current : locationOpen ? locationRef.current : null;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open, locationOpen]);

  useLayoutEffect(() => {
    const enteredProduct = previousPath.current !== pathname && pathname.startsWith("/product/");
    previousPath.current = pathname;
    if (!enteredProduct || window.location.hash || !headerRef.current) return;
    // The router can retain a small offset when the next page starts behind the sticky header.
    if (window.scrollY > 0 && window.scrollY <= headerRef.current.offsetHeight) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  useEffect(() => {
    setOpen(false);
    setLocationOpen(false);
  }, [pathname]);

  const selectDeliveryCity = (city: string) => {
    setDeliveryCity(city);
    window.localStorage.setItem("hooma-delivery-city", city);
    setLocationOpen(false);
  };
  const accountHref = account.signedIn ? "/account" : "/login?next=/account";
  const accountLabel = account.signedIn ? (georgian ? "ჩემი ანგარიში" : "My account") : (georgian ? "შესვლა" : "Sign in");
  const ordersActive = pathname === "/account/orders" || pathname.startsWith("/account/orders/");

  if (pathname.startsWith("/admin")) return null;

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-hooma-text/10 bg-white">
      <div className="bg-white text-hooma-text">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center gap-x-1 gap-y-1 px-2 pb-2 pt-1 min-[360px]:px-3 sm:gap-x-3 sm:px-6 md:min-h-[68px] md:flex-nowrap md:py-2 lg:gap-x-4 lg:px-8">
          <button type="button" aria-label={georgian ? "მენიუ და კატეგორიები" : "Menu and categories"}
            aria-expanded={open} onClick={() => setOpen(true)}
            className="-ml-2 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-hooma-panel md:hidden">
            <Menu size={22} />
          </button>
          <BrandLogo className="w-10 shrink-0 min-[360px]:w-12 sm:w-[66px]" imageClassName="max-h-10 sm:max-h-14" />
          <button type="button" onClick={() => setLocationOpen(true)} className="hidden shrink-0 items-center gap-2 rounded-lg px-2 py-2 text-left text-xs transition hover:bg-hooma-panel xl:flex">
            <MapPin size={18} className="text-hooma-accent" />
            <span><span className="block text-hooma-muted">{georgian ? "მიწოდება" : "Deliver to"}</span><strong className="font-medium">{deliveryCityLabel}</strong></span>
          </button>
          <div className="order-last min-w-0 basis-full md:order-none md:flex-1">
            <Suspense fallback={<div className="h-11 rounded-lg bg-hooma-panel" />}><CatalogSearch /></Suspense>
          </div>
          <div className="ml-auto flex shrink-0 items-center min-[360px]:gap-1 sm:gap-2">
            <div><LanguageToggle /></div>
            {account.signedIn ? <NotificationBell georgian={georgian} /> : null}
            <Link href={accountHref} aria-label={accountLabel} title={account.signedIn ? account.name : accountLabel} className="flex items-center gap-2 rounded-lg px-2 py-2 transition hover:bg-hooma-panel sm:flex">
              <span className="relative"><UserRound size={21} />{account.signedIn ? <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-hooma-secondary px-1 text-[10px] font-bold text-hooma-text">{account.initial}</span> : null}</span><strong className={account.signedIn ? "hidden text-sm font-medium lg:block" : "hidden text-xs font-medium min-[375px]:inline sm:text-sm"}>{accountLabel}</strong>
            </Link>
            <Link href="/account/orders" aria-label={georgian ? "შეკვეთები" : "Orders"} aria-current={ordersActive ? "page" : undefined} className={`hidden items-center gap-2 rounded-lg px-2 py-2 transition lg:flex ${ordersActive ? "bg-hooma-secondary font-bold text-hooma-text shadow-sm" : "hover:bg-hooma-panel"}`}>
              <Package size={21} /><strong className="text-sm">{georgian ? "შეკვეთები" : "Orders"}</strong>
            </Link>
            <button onClick={openCart} aria-label={georgian ? "კალათის გახსნა" : "Open cart"} className="relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 py-2 transition hover:bg-hooma-panel">
              <ShoppingCart size={21} /><strong className="hidden text-sm font-medium lg:block">{georgian ? "კალათა" : "Cart"}</strong>
              {count ? <span className="absolute left-7 top-0 grid min-h-5 min-w-5 place-items-center rounded-full bg-hooma-secondary px-1 text-[10px] font-bold text-hooma-text">{count}</span> : null}
            </button>
          </div>
        </div>
      </div>

      <div className="hidden border-t border-hooma-text/10 bg-white text-hooma-text md:block">
        <div className="mx-auto flex h-9 md:h-10 max-w-[1480px] items-center gap-1 overflow-x-auto px-2 text-[13px] hide-scrollbar sm:px-6 lg:px-8">
          <button aria-label={georgian ? "ყველა კატეგორია" : "Open categories"} onClick={() => setOpen(!open)} aria-expanded={open} className="flex h-full shrink-0 items-center gap-2 px-2.5 font-semibold transition hover:bg-hooma-panel">
            {open ? <X size={18} /> : <Menu size={18} />}{georgian ? <><span className="sm:hidden">კატეგორიები</span><span className="hidden sm:inline">ყველა კატეგორია</span></> : "All categories"}
          </button>
          <Link href="/shop" className="flex h-full shrink-0 items-center px-3 font-medium hover:bg-hooma-panel">{georgian ? "კატალოგი" : "Shop"}</Link>
          <button type="button" onClick={() => setLocationOpen(true)} className="flex h-full shrink-0 items-center gap-1.5 px-2.5 transition hover:bg-hooma-panel xl:hidden"><MapPin size={14} className="text-hooma-accent" />{deliveryCityLabel}</button>
          {utilityLinks.map(([label, href]) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);

            return (
              <Link key={label} href={href} aria-current={active ? "page" : undefined} className={`flex h-full shrink-0 items-center px-2.5 transition ${active ? "bg-hooma-panel font-semibold text-hooma-text" : `hover:bg-hooma-panel ${href === "/hooma-plus" || href === "/deals" ? "font-semibold text-hooma-accent" : ""}`}`}>
                {label}
              </Link>
            );
          })}
          <span className="ml-auto hidden shrink-0 text-xs text-hooma-muted xl:block">{georgian ? "მომზადება 3 სამუშაო დღეში" : "Prepared within 3 business days"}</span>
        </div>
      </div>

      {open ? (
        <dialog ref={menuRef} onCancel={() => setOpen(false)}
          aria-label={georgian ? "ყველა კატეგორია" : "All categories"}
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-transparent">
          <div aria-hidden="true" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
          <aside className="absolute inset-y-0 left-0 flex w-[min(92vw,400px)] flex-col bg-hooma-background text-hooma-text shadow-2xl">
            <div className="flex items-center justify-between bg-hooma-text px-5 py-4 text-white">
              <Link href={accountHref} onClick={() => setOpen(false)} className="flex min-w-0 items-center gap-3 font-semibold"><span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10"><UserRound size={19} />{account.signedIn ? <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-hooma-secondary px-1 text-[10px] font-bold text-hooma-text">{account.initial}</span> : null}</span><span className="min-w-0 truncate">{accountLabel}{account.signedIn ? <small className="mt-0.5 block max-w-52 truncate font-normal text-white/55">{account.name}</small> : null}</span></Link>
              <button type="button" aria-label={georgian ? "მენიუს დახურვა" : "Close categories"} onClick={() => setOpen(false)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full transition hover:bg-white/10"><X size={22} /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="border-b border-hooma-text/10 px-5 py-5">
                <h2 className="text-xl font-semibold">{georgian ? "პროდუქტების კატეგორიები" : "Product categories"}</h2>
                <Link href="/shop" onClick={() => setOpen(false)} className="mt-3 inline-flex text-sm font-medium text-hooma-accent hover:underline">{georgian ? "მთელი კატალოგის ნახვა" : "View full catalog"}</Link>
              </div>
              <nav className="grid grid-cols-2 gap-2 border-b border-hooma-text/10 px-4 py-3 md:hidden">
                {utilityLinks.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-lg bg-hooma-panel px-3 py-2 text-xs font-medium">{label}</Link>)}
                <button type="button" onClick={() => { setOpen(false); setLocationOpen(true); }}
                  className="flex min-h-11 items-center gap-2 rounded-lg bg-hooma-panel px-3 text-xs"><MapPin size={15} />{deliveryCityLabel}</button>
              </nav>
              <nav className="divide-y divide-hooma-text/10">
                {catalogCategories.map((category) => (
                  <div key={category.slug} className="px-5 py-2.5">
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-center gap-3 font-semibold hover:text-hooma-accent [&::-webkit-details-marker]:hidden">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-hooma-panel text-hooma-accent"><category.icon size={18} /></span>
                        {georgian ? category.nameKa : category.name}
                        <ChevronDown size={16} className="ml-auto shrink-0 group-open:rotate-180" />
                      </summary>
                      <div className="ml-12 mt-2 grid text-sm">
                        <Link href={categoryPath(category.slug)} onClick={() => setOpen(false)} className="py-3 font-semibold text-hooma-accent">
                          {georgian ? "ყველა ნივთი" : "Shop all"}
                        </Link>
                        {category.subcategories.map((subcategory) => <Link key={subcategory.slug}
                          href={subcategory.slug === "request-part" ? "/account/custom-orders" : categoryPath(category.slug) + "?subcategory=" + encodeURIComponent(subcategory.slug)}
                          onClick={() => setOpen(false)} className="py-2.5 text-hooma-muted hover:text-hooma-accent">
                          {georgian ? subcategory.nameKa : subcategory.name}
                        </Link>)}
                      </div>
                    </details>
                  </div>
                ))}
              </nav>
              <div className="hidden border-t border-hooma-text/10 bg-white/55 px-5 py-5 md:block">
                <h3 className="font-semibold">{georgian ? "დახმარება და პარამეტრები" : "Help and settings"}</h3>
                <div className="mt-3 grid gap-3 text-sm text-hooma-muted">
                  <button type="button" onClick={() => { setOpen(false); setLocationOpen(true); }} className="flex items-center gap-2 text-left hover:text-hooma-accent"><MapPin size={15} />{georgian ? "მიწოდების ქალაქი" : "Delivery city"}: {deliveryCityLabel}</button>
                  {utilityLinks.map(([label, href]) => <Link key={label} href={href} onClick={() => setOpen(false)} className="hover:text-hooma-accent">{label}</Link>)}
                  <div className="pt-2"><LanguageToggle /></div>
                </div>
              </div>
            </div>
          </aside>
        </dialog>
      ) : null}

      {locationOpen ? (
        <dialog ref={locationRef} onCancel={() => setLocationOpen(false)} aria-labelledby="delivery-location-title"
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none place-items-center bg-transparent px-4 open:grid backdrop:bg-transparent">
          <div aria-hidden="true" onClick={() => setLocationOpen(false)} className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
          <section className="relative max-h-[90dvh] w-full overflow-auto max-w-md rounded-lg bg-hooma-background p-6 text-hooma-text shadow-2xl">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-hooma-accent">{georgian ? "მიწოდების ადგილი" : "Delivery location"}</p><h2 id="delivery-location-title" className="mt-2 text-2xl font-semibold">{georgian ? "აირჩიე მიწოდების ქალაქი" : "Choose a delivery city"}</h2></div><button type="button" onClick={() => setLocationOpen(false)} aria-label={georgian ? "დახურვა" : "Close"} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-hooma-panel"><X size={19} /></button></div>
            <p className="mt-3 text-sm leading-6 text-hooma-muted">{georgian ? "ქალაქის არჩევანი ამ ბრაუზერში შეინახება. საბოლოო მისამართი და მიწოდების პირობები Checkout-ზე დადასტურდება." : "Your city choice is saved in this browser. The final address and delivery terms are confirmed at checkout."}</p>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {deliveryCities.map(([value, ka, en]) => <button key={value} type="button" onClick={() => selectDeliveryCity(value)} className={`rounded-lg border px-4 py-3 text-left text-sm transition ${deliveryCity === value ? "border-hooma-accent bg-hooma-accent text-white" : "border-hooma-text/10 bg-white hover:border-hooma-accent/40"}`}>{georgian ? ka : en}</button>)}
            </div>
            <p className="mt-4 text-xs leading-5 text-hooma-muted">{georgian ? "IP მისამართით ქალაქს ავტომატურად არ ვადგენთ — VPN-ისა და მობილური ქსელის გამო ასეთი მონაცემი ხშირად არასწორია." : "We do not detect your city from the IP address because VPNs and mobile networks often make that information inaccurate."}</p>
          </section>
        </dialog>
      ) : null}
    </header>
  );
}
