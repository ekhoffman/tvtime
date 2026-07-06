"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useUser } from "@/lib/state/UserProvider";

export function TabsChrome() {
  const pathname = usePathname();
  const router = useRouter();
  const { email } = useUser();
  const active = pathname === "/search" ? "search" : "watch-list";
  const title = active === "search" ? "Search" : "Watch List";

  return (
    <div id="tabs-header" className="sticky top-0 z-10 px-5 pt-6" style={{ background: "var(--color-bg)" }}>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black" style={{ color: "var(--color-text-primary)" }}>
          {title}
        </h1>
        <Link href="/settings" aria-label="Settings">
          <CircleIconButton background="var(--color-accent)" shadow={false}>
            <span className="text-sm font-bold text-white">{email.charAt(0).toUpperCase()}</span>
          </CircleIconButton>
        </Link>
      </div>
      {/* Extra px-4 beyond the header's own px-5: the control is fully
          rounded (its end caps are a full semicircle), while the card list
          below is only corner-rounded - lined up at the same edge with the
          now-tighter gap above, the two different curve shapes visibly
          notched into each other. Insetting the control keeps its rounded
          ends clear of the corner below instead. */}
      <div className="mt-3.5 px-4">
        <SegmentedControl
          value={active}
          onChange={(v) => router.push(v === "search" ? "/search" : "/")}
          options={[
            { value: "watch-list", label: "Watch List" },
            { value: "search", label: "Search" },
          ]}
        />
      </div>
    </div>
  );
}
