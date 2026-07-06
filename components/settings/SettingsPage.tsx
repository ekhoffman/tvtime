import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleIconButton } from "@/components/ui/CircleIconButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ChangePasswordModal } from "@/components/settings/ChangePasswordModal";
import { EditableEmailRow } from "@/components/settings/EditableEmailRow";
import { SettingsGroup } from "@/components/settings/SettingsGroup";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { useTheme } from "@/lib/theme/ThemeProvider";
import { createClient } from "@/lib/supabase/client";

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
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
    <div className="h-full overflow-y-auto">
      <div className="flex items-center gap-3 px-5 pb-2 pt-6">
        <Link to="/" aria-label="Back">
          <CircleIconButton background="var(--color-pill)" shadow={false}>
            <svg width="9" height="15" viewBox="0 0 9 15">
              <path
                d="M8 1L1 7.5L8 14"
                stroke="var(--color-text-secondary)"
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
      </div>

      <ChangePasswordModal open={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
    </div>
  );
}
