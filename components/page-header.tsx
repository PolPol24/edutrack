import type { ReactNode } from "react";

type PageHeaderProps = {
  note: string;
  title: ReactNode;
  titleId?: string;
  tone?: "light" | "dark";
  className?: string;
};

export default function PageHeader({ note, title, titleId, tone = "light", className = "mb-7" }: PageHeaderProps) {
  return (
    <header className={className + " print:hidden"}>
      <p data-page-note className={"text-sm font-medium " + (tone === "dark" ? "text-blue-200" : "text-blue-700")}>
        {note}
      </p>
      <h1 id={titleId} className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
    </header>
  );
}
