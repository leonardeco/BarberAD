import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="flex items-center justify-between gap-3">
        <Link className="inline-flex min-h-12 items-center" href="/">
          <Logo size={32} />
        </Link>
        <ThemeToggle />
      </div>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-fg-3">Última actualización: {updated}</p>
      <div className="legal mt-8 flex flex-col gap-4 text-fg-2 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-fg [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-fg">
        {children}
      </div>
    </main>
  );
}
