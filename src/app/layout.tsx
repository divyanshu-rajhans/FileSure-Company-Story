import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DashboardNavigation } from "@/components/dashboard/dashboard-navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Company overview | Filesure", template: "%s | Filesure" },
  description: "Company filing history and source validation.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <DashboardNavigation />
        <main className="mx-auto max-w-[1600px] px-4 pt-5 pb-8 sm:px-8">{children}</main>
      </body>
    </html>
  );
}
