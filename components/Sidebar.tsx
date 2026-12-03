"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sidebar">
      <div className="logo">roister</div>
      <nav className="nav">
        <Link href="/" className={path === "/" || path.startsWith("/campaigns") ? "active" : ""}>
          ▤ Campaigns
        </Link>
        <Link href="/settings" className={path === "/settings" ? "active" : ""}>
          ⚙ Settings
        </Link>
      </nav>
    </aside>
  );
}
