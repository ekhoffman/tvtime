import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChangePasswordModal } from "@/components/settings/ChangePasswordModal";
import { EditableEmailRow } from "@/components/settings/EditableEmailRow";
import { SettingsGroup } from "@/components/settings/SettingsGroup";
import { WatchStatsCards } from "@/components/settings/WatchStatsCards";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { createClient } from "@/lib/supabase/client";
import { useAppUpdate } from "@/lib/pwa/AppUpdateProvider";
import { ReleaseNotesCard } from "@/components/settings/ReleaseNotesCard";

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { markUpdateSeen } = useAppUpdate();
  const navigate = useNavigate();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  // Opening Settings is what "seeing" the release notes means - clears the
  // avatar dot even if the user defers the update itself.
  useEffect(() => {
    markUpdateSeen();
  }, [markUpdateSeen]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    // No router.refresh() equivalent needed - RequireAuth's onAuthStateChange
    // listener picks up the sign-out itself and redirects to /login.
    navigate("/login", { replace: true });
  }

  return (
    // overscroll-y-contain prevents a drag past this container's own
    // top/bottom from bleeding into the document underneath and rubber-
    // banding a second time there - felt like two nested elastic
    // containers instead of one. See TabsLayout's identical fix for the
    // full explanation.
    <div className="h-full overflow-y-auto overscroll-y-contain">
      {/* pt-12 (not pt-6): same permanent buffer as TabsChrome, and for the
          same reason - reaching this page is always a client-side
          navigation, never a real page load, and iOS Chrome's address-bar
          chrome can briefly render expanded over the top of a freshly
          mounted page in exactly that case. The buffer just gives it
          nothing but blank space to cover instead of the back button/title. */}
      <div className="flex items-center gap-3 px-5 pb-2 pt-12">
        <Link to="/" aria-label="Back">
          <CircleIconButton background="#8b8f9b" shadow={false}>
            <svg width="9" height="15" viewBox="0 0 9 15">
              <path
                d="M8 1L1 7.5L8 14"
                stroke="#fff"
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </CircleIconButton>
        </Link>
        <h1 className="text-2xl font-black" style={{ color: "var(--color-text-primary)" }}>
          Settings
        </h1>
      </div>

      <div className="px-5 pb-10 pt-2">
        <WatchStatsCards />

        <SettingsGroup label="Account">
          <EditableEmailRow />
          <SettingsRow label="Change Password" chevron onClick={() => setChangePasswordOpen(true)} />
          <SettingsRow label="Sign Out" destructive isLast onClick={handleSignOut} />
        </SettingsGroup>

        <SettingsGroup label="Appearance">
          <SegmentedControl
            value={theme}
            onChange={setTheme}
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </SettingsGroup>

        <SettingsGroup label="Coming Soon" disabled>
          <SettingsRow label="Streaming Services" isLast />
        </SettingsGroup>

        <ReleaseNotesCard />
      </div>

      <ChangePasswordModal open={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
    </div>
  );
}
