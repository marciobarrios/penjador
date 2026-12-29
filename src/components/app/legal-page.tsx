import type { ReactNode } from "react";

/** A page to read: one narrow column. */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-4 leading-relaxed sm:px-6">
      <header className="flex flex-col gap-3">
        <h1 className="font-extrabold text-4xl sm:text-5xl">{title}</h1>
        <p className="text-lg">{intro}</p>
      </header>
      {children}
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold text-2xl">{title}</h2>
      {children}
    </section>
  );
}

export function LegalList({ items }: { items: ReadonlyArray<ReactNode> }) {
  return (
    <ul className="flex list-disc flex-col gap-2 ps-5 marker:text-steel">
      {items.map((item, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- a fixed list of texts
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
