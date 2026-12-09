"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const DIRS = [
  { href: "/lab/field", k: "A", label: "Field", hint: "Map first" },
  { href: "/lab/day", k: "B", label: "Day Line", hint: "Time first" },
  { href: "/lab/board", k: "C", label: "Board", hint: "Activity first" },
];

/** Marks every lab page as a prototype and switches between the three directions. */
export function LabBar() {
  const path = usePathname();
  return (
    <div className="labbar">
      <Link href="/lab" className="lab-badge">Lab · prototype, not live</Link>
      <nav aria-label="Directions">
        {DIRS.map((d) => (
          <Link key={d.href} href={d.href} aria-current={path?.startsWith(d.href) ? "page" : undefined}>
            <b>{d.k}</b> {d.label}<span> · {d.hint}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
