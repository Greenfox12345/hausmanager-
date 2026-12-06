import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useBetaAccess } from "@/hooks/useBetaAccess";
import { Button } from "@/components/ui/button";
import { UserProfileDialog } from "@/components/UserProfileDialog";

export function BetaRouteGuard({ children }: { children: ReactNode }) {
  const access = useBetaAccess();
  const { t } = useTranslation("common");
  const [profileOpen, setProfileOpen] = useState(false);
  if (access.enabled) return <>{children}</>;
  return <section className="container py-8 space-y-4" aria-live="polite">
    <p>{t(access.loading ? "beta.loading" : "beta.accessRequired")}</p>
    <Button onClick={() => setProfileOpen(true)}>{t("auth.profile")}</Button>
    <UserProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
  </section>;
}
