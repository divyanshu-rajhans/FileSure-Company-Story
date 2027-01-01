"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { CompanyChat } from "./company-chat";

const links = [
  { href: "/", label: "Overview" },
  { href: "/financials", label: "Financials" },
  { href: "/timeline", label: "Timeline" },
  { href: "/filings", label: "Filings" },
  { href: "/data-quality", label: "Data quality" },
  { href: "/faqs", label: "FAQs" },
] as const;

function TabPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span role="status" className="pointer-events-none absolute inset-x-3 bottom-1">
      <span className="sr-only">Loading tab</span>
      <span aria-hidden className="block h-0.5 rounded-full bg-current opacity-60 motion-safe:animate-pulse" />
    </span>
  );
}

export function DashboardNavigation() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background">
      <nav aria-label="Company dashboard" className="mx-auto grid max-w-[1600px] grid-cols-3 gap-1 px-4 py-2 sm:grid-cols-6 sm:px-8 lg:flex lg:items-center lg:justify-center lg:gap-2">
        {links.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={cn(
              "relative flex min-h-11 items-center justify-center rounded-lg px-2 text-center text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring lg:px-4",
              pathname === href
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {label}
            <TabPending />
          </Link>
        ))}
        <CompanyChat />
      </nav>
    </header>
  );
}
