import type { ReactNode } from "react";

export function PageHeader({ title, description }: { title: string; description: ReactNode }) {
  return (
    <header className="mb-4 min-w-0 rounded-2xl bg-primary px-5 py-3.5 text-primary-foreground sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-pretty sm:text-3xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/80">{description}</p>
    </header>
  );
}
