"use client";

import { useActionState } from "react";
import { Button } from "@/components/Button";
import { loginAction } from "@/app/auth/actions";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { useLanguage } from "@/components/LanguageProvider";

export function LoginForm({ next = "/account" }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, {});
  const { language } = useLanguage();
  const georgian = language === "ka";

  return (
    <div className="rounded-lg border border-hooma-text/10 bg-white p-5 sm:p-7">
      <GoogleSignInButton next={next} />
      <div className="my-5 flex items-center gap-3 text-xs text-hooma-muted"><span className="h-px flex-1 bg-hooma-text/10" />{georgian ? "ან ელფოსტით" : "or with email"}<span className="h-px flex-1 bg-hooma-text/10" /></div>
      <form action={action} className="space-y-5">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="language" value={language} />
      <label className="block text-sm font-medium">
        {georgian ? "ელფოსტა" : "Email"}
        <input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-lg border border-hooma-text/10 bg-white px-4 py-3 outline-none focus:border-hooma-accent" />
      </label>
      <label className="block text-sm font-medium">
        {georgian ? "პაროლი" : "Password"}
        <input name="password" type="password" autoComplete="current-password" required className="mt-2 w-full rounded-lg border border-hooma-text/10 bg-white px-4 py-3 outline-none focus:border-hooma-accent" />
      </label>
      {state.message ? <p role="alert" className="text-sm text-hooma-muted">{state.message}</p> : null}
        <Button className="w-full" disabled={pending}>{pending ? (georgian ? "მიმდინარეობს შესვლა..." : "Signing in...") : (georgian ? "შესვლა" : "Sign in")}</Button>
      </form>
    </div>
  );
}
