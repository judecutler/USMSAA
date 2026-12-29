"use client";
import type { ReactNode } from "react";
import type { FixKind } from "@/lib/types";
/** Wraps a shown fact. Tap it to say it is wrong and give the right value. */
export function Fixable({ children }: { kind: FixKind; id: string; field: string; value: string | null; label: string; input?: "date" | "text" | "number"; children: ReactNode }) { return <>{children}</>; }
