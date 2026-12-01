"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";

export type AcademicTermContext = { term_name: string; year_label: string };

const CACHE_MS = 60_000;
let cachedTerm: AcademicTermContext | null | undefined;
let cachedAt = 0;
let pendingRequest: Promise<AcademicTermContext | null> | null = null;

export function invalidateAcademicContext() {
  cachedTerm = undefined;
  cachedAt = 0;
  pendingRequest = null;
}

export function useAcademicContext() {
  const [term, setTerm] = useState<AcademicTermContext | null>(() =>
    cachedTerm !== undefined && Date.now() - cachedAt < CACHE_MS ? cachedTerm : null,
  );

  useEffect(() => {
    let active = true;
    if (cachedTerm !== undefined && Date.now() - cachedAt < CACHE_MS) {
      setTerm(cachedTerm);
      return () => { active = false; };
    }

    pendingRequest ??= apiRequest<{ term: AcademicTermContext | null }>("academic_context")
      .then((response) => response.term)
      .catch(() => null)
      .then((value) => {
        cachedTerm = value;
        cachedAt = Date.now();
        return value;
      })
      .finally(() => { pendingRequest = null; });
    void pendingRequest.then((value) => { if (active) setTerm(value); });
    return () => { active = false; };
  }, []);

  return term;
}

export function formatAcademicTerm(term: AcademicTermContext | null) {
  if (!term) return "No active semester configured";
  const semester = term.term_name === "1st semester" ? "1st Semester" : term.term_name === "2nd semester" ? "2nd Semester" : term.term_name;
  return `${semester} · ${term.year_label}`;
}
