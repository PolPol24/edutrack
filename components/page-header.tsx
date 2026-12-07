import type { ReactNode } from "react";

type PageHeaderProps = {
  note: string;
  title: ReactNode;
  titleId?: string;
  tone?: "light" | "dark";
};

export default function PageHeader({ note, title, titleId, tone = "light" }: PageHeaderProps) {
  return (
    <header className="mb-7 print:hidden">
      <p data-page-note className={"text-sm font-medium " + (tone === "dark" ? "text-blue-200" : "text-blue-700")}>
        {note}
      </p>
      <h1 id={titleId} className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
    </header>
  );
}
