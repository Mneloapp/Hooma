import Link from "next/link";
import { cn } from "@/lib/utils";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

type Props = {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  className?: string;
  href?: string;
} & ButtonHTMLAttributes<HTMLButtonElement> &
  AnchorHTMLAttributes<HTMLAnchorElement>;

export function Button({ children, variant = "primary", className, href, ...props }: Props) {
  const classes = cn(
    "inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2 text-center text-sm font-semibold transition duration-300 focus:outline-none focus:ring-2 focus:ring-hooma-accent/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:active:scale-100",
    variant === "primary" && "bg-hooma-text text-white hover:-translate-y-0.5 hover:bg-[#315d51] hover:shadow-soft disabled:hover:bg-hooma-text",
    variant === "secondary" && "border border-hooma-text/15 bg-white/55 text-hooma-text hover:-translate-y-0.5 hover:border-hooma-accent hover:text-hooma-accent disabled:hover:border-hooma-text/15 disabled:hover:text-hooma-text",
    variant === "ghost" && "text-hooma-text hover:text-hooma-accent disabled:hover:text-hooma-text",
    className,
  );

  if (href) {
    return (
      <Link href={href} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  return (
    <button className={classes} {...props}>
      {children}
    </button>
  );
}
