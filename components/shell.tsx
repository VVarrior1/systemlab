import Link from "next/link";
import type { ReactNode } from "react";

/** The frame for every page that is not the canvas: a way back, and the page. */
export function Shell({ children }: { children: ReactNode; currentLessonId?: string }) {
  return <div className="page">
    <header className="page-top"><Link href="/learn">Systemlab</Link></header>
    <main>{children}</main>
  </div>;
}
