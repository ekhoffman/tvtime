import { useState } from "react";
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
import { version } from "@/package.json";

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { updateAvailable, latestVersion, applyUpdate } = useAppUpdate();
  const navigate = useNavigate();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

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
          <CircleIconButton background="var(--color-accent)" shadow={false}>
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

        {updateAvailable ? (
          <div className="mt-4 flex flex-col items-center gap-2">
            <p className="text-center text-xs" style={{ color: "var(--color-text-secondary)" }}>
              Version {version} · {latestVersion && latestVersion !== version ? `${latestVersion} is available` : "a new version is available"}
            </p>
            <button
              type="button"
              onClick={applyUpdate}
              className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
              style={{ background: "var(--color-accent)", color: "#fff" }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Refresh to Update
            </button>
          </div>
        ) : (
          <p className="mt-4 text-center text-xs" style={{ color: "var(--color-text-secondary)" }}>
            Version {version}
          </p>
        )}
      </div>

      <ChangePasswordModal open={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
    </div>
  );
}
