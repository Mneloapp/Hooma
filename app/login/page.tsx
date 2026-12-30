import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { defaultAdminPath, isStaffRole, isUserRole } from "@/lib/auth/permissions";
import { getProfile } from "@/lib/supabase/server";
import { LocalizedText } from "@/components/LocalizedText";
import { privatePageMetadata } from "@/lib/seo";

export const metadata = { ...privatePageMetadata, title: "შესვლა" };

const errorMessages: Record<string, { ka: string; en: string }> = {
  unavailable: { ka: "შესვლის სერვისი დროებით მიუწვდომელია. ცოტა ხანში ისევ სცადე.", en: "Sign-in is temporarily unavailable. Please try again shortly." },
  google: { ka: "Google-ით შესვლა ვერ დაიწყო. სცადე ხელახლა.", en: "Google sign-in could not start. Please try again." },
  oauth: { ka: "Google ავტორიზაცია ვერ დასრულდა. სცადე ხელახლა.", en: "Google authorization could not be completed. Please try again." },
  confirmation: { ka: "ელფოსტის დადასტურების ბმული ვერ დამუშავდა. სცადე ანგარიშში შესვლა ან მოითხოვე ახალი ბმული.", en: "The email confirmation link could not be processed. Try signing in or request a new link." },
  disabled: { ka: "ეს ანგარიში გათიშულია. დაუკავშირდი Hooma-ს Owner-ს.", en: "This account is disabled. Contact the Hooma owner." },
  config: { ka: "ავტორიზაციის სერვისი ჯერ არ არის დაკავშირებული.", en: "The authentication service is not connected yet." },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const params = await searchParams;
  const profile = await getProfile();
  if (profile?.is_active && isUserRole(profile.role)) redirect(isStaffRole(profile.role) ? defaultAdminPath(profile.role) : params.next === "/checkout" ? "/checkout" : "/account");
  return (
    <section className="mx-auto grid min-h-[70vh] max-w-5xl place-items-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        <p className="text-xs uppercase tracking-[0.28em] text-hooma-muted"><LocalizedText ka="Hooma-ს ანგარიში" en="Hooma account" /></p>
        <h1 className="mt-3 text-3xl font-semibold"><LocalizedText ka="ანგარიშში შესვლა" en="Sign in to your account" /></h1>
        <p className="mt-3 text-hooma-muted">{params.next === "/checkout"
          ? <LocalizedText ka="შედი ანგარიშში ან დარეგისტრირდი, რომ შეკვეთის გაფორმება გააგრძელო." en="Sign in or create an account to continue to checkout." />
          : <LocalizedText ka="აქ ნახავ შენს შეკვეთებს, მათ სტატუსსა და ინდივიდუალურ მოთხოვნებს." en="Sign in to view orders, tracking, and custom requests." />}</p>
        {params.error && errorMessages[params.error] ? <p className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800"><LocalizedText ka={errorMessages[params.error].ka} en={errorMessages[params.error].en} /></p> : null}
        <div className="mt-8"><LoginForm next={params.next ?? "/account"} /></div>
        <p className="mt-6 text-sm text-hooma-muted"><LocalizedText ka="ჯერ არ გაქვს ანგარიში? " en="Don’t have an account yet? " /><Link href={params.next === "/checkout" ? "/signup?next=/checkout" : "/signup"} className="text-hooma-text underline"><LocalizedText ka="ანგარიშის შექმნა" en="Create account" /></Link></p>
      </div>
    </section>
  );
}
