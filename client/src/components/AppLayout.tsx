import { ReactNode, useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useUserAuth } from "@/contexts/UserAuthContext";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { 
  ShoppingBag, 
  CheckSquare, 
  FolderKanban, 
  History, 
  Users, 
  Building2, 
  Menu, 
  LogOut,
  Home as HomeIcon,
  ChevronRight,
  ChevronsUpDown,
  Check,
  Calendar,
  UserCircle,
  Package,
  HandCoins,
  Scale,
  UserPlus,
  BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/NotificationBell";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useTranslation } from "react-i18next";
import { DemoBanner } from "@/components/DemoBanner";
import { useTutorial } from "@/contexts/TutorialContext";
import { useBetaAccess } from "@/hooks/useBetaAccess";
import { filterActivitiesForBeta } from "@shared/betaActivityVisibility";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, Sprout } from "lucide-react";


interface AppLayoutProps {
  children: ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const [, setLocation] = useLocation();
  const { user, currentHousehold, logout: userLogout, setCurrentHousehold, isDemoSession } = useUserAuth();
  const beta = useBetaAccess();
  const betaSnapshot = { ...beta };
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { openTutorial } = useTutorial();
  const { t, i18n } = useTranslation("common");
  const utils = trpc.useUtils();
  const [activityOverviewOpen, setActivityOverviewOpen] = useState(false);
  const pendingActivityReadThroughRef = useRef<Date | null>(null);
  const handledActivityReadThroughRef = useRef<string | null>(null);
  
  // Detect desktop/mobile for conditional rendering
  const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 1024);
  
  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Use new user-based auth system
  const household = currentHousehold ? { householdId: currentHousehold.householdId, householdName: currentHousehold.householdName } : null;
  const member = currentHousehold ? { memberId: currentHousehold.memberId, memberName: currentHousehold.memberName, householdId: currentHousehold.householdId } : null;
  const activityIdentity = `${beta.generation}:${user?.id}:${member?.householdId}:${member?.memberId}`;
  const liveActivityIdentity = useRef(activityIdentity);
  const activityOwner = useRef(activityIdentity);
  liveActivityIdentity.current = activityIdentity;
  const logout = () => {
    userLogout();
    setLocation("/login");
  };

  // Query user's households for switcher – skip for demo users (they have no real userId)
  const { data: userHouseholds = [] } = trpc.householdManagement.listUserHouseholds.useQuery(
    { userId: user?.id },
    { enabled: !!user?.id && !isDemoSession }
  );

  // Mutation to switch household
  const switchHouseholdMutation = trpc.householdManagement.switchHousehold.useMutation();
  const { data: newActivitiesData } = trpc.activities.getNewSinceLastVisit.useQuery(
    { householdId: member?.householdId ?? 0, memberId: member?.memberId ?? 0, limit: 20 },
    { enabled: !!member?.householdId && !!member?.memberId && !isDemoSession, staleTime: 0,
      // This remains a normal API, but another person/verification generation
      // must not inherit the previous person's same-household overview cache.
      queryKeyHashFn: key => JSON.stringify([activityIdentity, key]),
      trpc: { abortOnUnmount: true } },
  );
  const markActivitiesViewedMutation = trpc.activities.markActivitiesViewed.useMutation();
  // Ordinary activities remain available. Stale ON-cache additions disappear
  // immediately during OFF/unknown/loading, before opening the overview dialog.
  const visibleActivities = filterActivitiesForBeta(newActivitiesData?.activities ?? [], beta.enabled);

  useEffect(() => {
    activityOwner.current = activityIdentity;
    setActivityOverviewOpen(false);
    pendingActivityReadThroughRef.current = null;
    handledActivityReadThroughRef.current = null;
  }, [activityIdentity]);

  useEffect(() => {
    if (!newActivitiesData || !member?.householdId || !member.memberId) return;
    const readThroughKey = new Date(newActivitiesData.readThrough).toISOString();
    if (handledActivityReadThroughRef.current === readThroughKey) return;
    handledActivityReadThroughRef.current = readThroughKey;
    pendingActivityReadThroughRef.current = new Date(newActivitiesData.readThrough);

    if (visibleActivities.length > 0) {
      setActivityOverviewOpen(true);
      return;
    }

    markActivitiesViewedMutation.mutate({
      householdId: member.householdId,
      memberId: member.memberId,
      readThrough: new Date(newActivitiesData.readThrough),
    });
    pendingActivityReadThroughRef.current = null;
  }, [newActivitiesData, member?.householdId, member?.memberId, activityIdentity, beta.enabled]);

  const handleActivityOverviewOpenChange = (open: boolean) => {
    if (activityIdentity !== liveActivityIdentity.current || activityOwner.current !== liveActivityIdentity.current) return;
    setActivityOverviewOpen(open);
    if (open || !member?.householdId || !member.memberId || !pendingActivityReadThroughRef.current) return;
    markActivitiesViewedMutation.mutate({
      householdId: member.householdId,
      memberId: member.memberId,
      readThrough: pendingActivityReadThroughRef.current,
    });
    pendingActivityReadThroughRef.current = null;
  };
  const checkDueTasksMutation = trpc.notifications.checkDueTasksOnAppOpen.useMutation({
    onSuccess: (result) => {
      if (activityIdentity !== liveActivityIdentity.current) return;
      if (result.created > 0 && member) {
        utils.notifications.list.invalidate({ householdId: member.householdId, memberId: member.memberId });
        utils.notifications.getUnreadCount.invalidate({ householdId: member.householdId, memberId: member.memberId });
      }
    },
  });

  useEffect(() => {
    if (!member?.householdId || !member.memberId) return;
    const today = new Date().toISOString().slice(0, 10);
    const storageKey = `due-reminder-check:${member.householdId}:${member.memberId}:${today}`;
    if (sessionStorage.getItem(storageKey)) return;

    checkDueTasksMutation.mutate(
      { householdId: member.householdId, memberId: member.memberId },
      {
        onSuccess: (result) => {
          // Während der Ruhezeit nicht markieren, damit eine spätere Öffnung
          // außerhalb der Ruhezeit die In-App-Erinnerung noch erzeugen kann.
          if (activityIdentity !== liveActivityIdentity.current) return;
          if (result.skipped !== "quiet-hours") sessionStorage.setItem(storageKey, "1");
        },
      },
    );
  }, [member?.householdId, member?.memberId]);

  // Pending borrow requests count for badge
  const { data: pendingData } = trpc.borrow.getPendingRequestsCount.useQuery(
    {
      householdId: member?.householdId ?? 0,
      ownerId: member?.memberId ?? 0,
    },
    {
      enabled: !!member?.householdId && !!member?.memberId,
      refetchInterval: 60_000, // refresh every minute
    }
  );
  const pendingCount = pendingData?.count ?? 0;

  const navigationItems = [
    {
      title: t("nav.home"),
      icon: HomeIcon,
      href: "/",
      color: "text-foreground",
    },
    {
      title: t("nav.shopping"),
      icon: ShoppingBag,
      href: "/shopping",
      color: "text-primary",
    },
    {
      title: t("nav.tasks"),
      icon: CheckSquare,
      href: "/tasks",
      color: "text-secondary",
    },
    {
      title: t("nav.calendar"),
      icon: Calendar,
      href: "/calendar",
      color: "text-purple-600",
    },
    {
      title: t("nav.projects"),
      icon: FolderKanban,
      href: "/projects",
      color: "text-accent",
    },
    {
      title: t("nav.inventory"),
      icon: Package,
      href: "/inventory",
      color: "text-orange-600",
    },
    {
      title: t("nav.borrows"),
      icon: HandCoins,
      href: "/borrows",
      color: "text-yellow-600",
      badge: pendingCount,
    },
    {
      title: t("balance:title"),
      icon: Scale,
      href: "/balance",
      color: "text-emerald-700",
    },
    {
      title: t("nav.plankiste"),
      icon: BookOpen,
      href: "/plankiste",
      color: "text-amber-600",
    },
    {
      title: t("nav.history"),
      icon: History,
      href: "/history",
      color: "text-primary",
    },
    {
      title: t("nav.neighborhood"),
      icon: Building2,
      href: "/neighborhood",
      color: "text-secondary",
    },
    {
      title: t("nav.household"),
      icon: Users,
      href: "/members",
      color: "text-accent",
    },
    ...(beta.enabled ? [{ title: t("nav.garden"), icon: Sprout, href: "/garden", color: "text-emerald-600", betaOnly: true }] : []),
  ];

  const handleLogout = () => {
    logout();
    setLocation("/login");
  };

  const handleSwitchHousehold = async (householdId: number, householdName: string) => {
    try {
      const result = await switchHouseholdMutation.mutateAsync({ householdId });
      if (activityIdentity !== liveActivityIdentity.current) return;
      
      // Update UserAuthContext with new household data
      const newHouseholdData = {
        householdId: result.householdId,
        householdName: result.householdName,
        memberId: result.memberId,
        memberName: result.memberName,
        inviteCode: result.inviteCode,
      };
      setCurrentHousehold(newHouseholdData);
      
      toast.success(`${t("household.select")}: "${householdName}"`);
      
      // Reload current page to refresh data
      window.location.reload();
    } catch (error: any) {
      toast.error(t("household.switchError"));
    }
  };

  // Demo banner data
  const demoToken = localStorage.getItem("demo_token");
  const demoExpiresAt = localStorage.getItem("demo_expires_at");

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xl font-bold">{t("app.name")}</h2>
          <div className="flex items-center gap-1">
            <LanguageSwitcher compact />
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title={t("nav.tutorial", "Tutorial")}
              onClick={() => { openTutorial(0); setSidebarOpen(false); }}
            >
              <BookOpen className="h-4 w-4" />
            </Button>
            {!isDemoSession && <NotificationBell />}
          </div>
        </div>
        
        {/* Household switcher – hidden for demo users */}
        {!isDemoSession ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="w-full justify-between"
                disabled={switchHouseholdMutation.isPending}
              >
                <span className="text-sm font-medium truncate">
                  {household?.householdName || t("household.select")}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-[280px]" align="start">
              <DropdownMenuLabel>{t("household.select")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {userHouseholds.map((h) => (
                <DropdownMenuItem
                  key={h.householdId}
                  onClick={() => handleSwitchHousehold(h.householdId, h.householdName)}
                  className="cursor-pointer"
                >
                  <div className="flex items-center gap-2 w-full">
                    {household?.householdId === h.householdId && (
                      <Check className="h-4 w-4" />
                    )}
                    <span className={household?.householdId !== h.householdId ? "ml-6" : ""}>
                      {h.householdName}
                    </span>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="text-sm text-muted-foreground font-medium truncate px-1">
            {household?.householdName || "Demo-Haushalt"}
          </div>
        )}
      </div>
      
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {navigationItems.map((item) => {
          const Icon = item.icon;
          const isActive = window.location.pathname === item.href;
          const badgeCount = (item as any).badge ?? 0;
          
          return (
            <button
              key={item.href}
              data-nav={item.href}
              onClick={() => {
                if ("betaOnly" in item && !beta.isCurrent(betaSnapshot)) return;
                setLocation(item.href);
                setSidebarOpen(false);
              }}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200",
                "hover:bg-accent/50 group",
                isActive && "bg-primary/10 text-primary font-medium"
              )}
            >
              <Icon className={cn("h-5 w-5", isActive ? "text-primary" : item.color)} />
              <span className="flex-1 text-left">{item.title}</span>
              {badgeCount > 0 && (
                <span className="ml-auto min-w-[1.25rem] h-5 px-1 rounded-full bg-red-500 text-white text-xs font-bold flex items-center justify-center leading-none">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              )}
              {isActive && badgeCount === 0 && <ChevronRight className="h-4 w-4" />}
            </button>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2 p-4 border-t">
        {isDemoSession ? (
          /* Demo users: show "Create Account" CTA instead of profile link */
          <Button
            className="w-full justify-start gap-3 bg-amber-500 hover:bg-amber-600 text-white"
            onClick={() => {
              setLocation("/register");
              setSidebarOpen(false);
            }}
          >
            <UserPlus className="h-4 w-4" />
            {t("demo.createAccount", "Konto erstellen")}
          </Button>
        ) : (
          <Button
            variant="outline"
            className="w-full justify-start gap-3"
            onClick={() => {
              setLocation("/household-selection");
              setSidebarOpen(false);
            }}
          >
            <UserCircle className="h-4 w-4" />
            {t("auth.profile", "Profil")}
          </Button>
        )}
        <Button
          variant="outline"
          className="w-full justify-start gap-3"
          onClick={handleLogout}
        >
          <LogOut className="h-4 w-4" />
          {isDemoSession ? t("demo.exitDemo", "Demo beenden") : t("nav.logout")}
        </Button>
        {beta.enabled && <BetaWarehouseNavigation key={activityIdentity} onNavigate={(path) => {
          if (!beta.isCurrent(betaSnapshot)) return;
          setLocation(path); setSidebarOpen(false);
          if (path === "/#profi-lager") window.dispatchEvent(new Event("hashchange"));
        }} />}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-secondary/5">
      {/* Demo Banner – shown at top for demo users */}
      {isDemoSession && demoToken && demoExpiresAt && (
        <DemoBanner demoToken={demoToken} expiresAt={demoExpiresAt} />
      )}

      {/* Mobile Header with Menu */}
      <div className="lg:hidden sticky top-0 z-40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b">
        <div className="container flex items-center justify-between h-16">
          <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-80">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SidebarContent />
            </SheetContent>
          </Sheet>
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="text-lg font-bold hover:bg-transparent"
                disabled={switchHouseholdMutation.isPending || isDemoSession}
              >
                {household?.householdName || "Haushaltsmanager"}
                {!isDemoSession && <ChevronsUpDown className="ml-2 h-4 w-4" />}
              </Button>
            </DropdownMenuTrigger>
            {!isDemoSession && (
              <DropdownMenuContent align="center" className="w-64">
                <DropdownMenuLabel>{t("household.select")}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {userHouseholds.map((h) => (
                  <DropdownMenuItem
                    key={h.householdId}
                    onClick={() => handleSwitchHousehold(h.householdId, h.householdName)}
                    className="cursor-pointer"
                  >
                    <div className="flex items-center gap-2 w-full">
                      {household?.householdId === h.householdId && (
                        <Check className="h-4 w-4" />
                      )}
                      <span className={household?.householdId !== h.householdId ? "ml-6" : ""}>
                        {h.householdName}
                      </span>
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            )}
          </DropdownMenu>
          
          {!isDemoSession && <NotificationBell />}
        </div>
      </div>

      {/* Conditional Rendering: Only render ONE version based on screen size */}
      {isDesktop ? (
        /* Desktop Layout with Sidebar */
        <div className="flex h-screen">
          <aside className="w-80 border-r bg-card">
            <SidebarContent />
          </aside>
          <main className="flex-1 overflow-y-auto">
            {children}
          </main>
        </div>
      ) : (
        /* Mobile Content */
        <main>
          {children}
        </main>
      )}

      <Dialog open={activityOverviewOpen} onOpenChange={handleActivityOverviewOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("activityOverview.title", "Seit deinem letzten Besuch")}</DialogTitle>
            <DialogDescription>
              {t("activityOverview.description", "Das haben andere Mitglieder in diesem Haushalt erledigt.")}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
            {visibleActivities.map((activity) => (
              <div key={activity.id} className="rounded-md border bg-muted/35 px-3 py-2">
                <p className="text-sm">{activity.description}</p>
                <time className="mt-1 block text-xs text-muted-foreground">
                  {new Date(activity.createdAt).toLocaleString(i18n.language)}
                </time>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <Button onClick={() => handleActivityOverviewOpenChange(false)}>
              {t("activityOverview.close", "Verstanden")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* DemoTutorial wird global in App.tsx gerendert und via TutorialContext gesteuert */}
    </div>
  );
}

/** Additional last footer block; OFF/identity changes unmount its expanded state. */
function BetaWarehouseNavigation({ onNavigate }: { onNavigate: (path: string) => void }) {
  const beta = useBetaAccess();
  const snapshot = { ...beta };
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(() => window.location.pathname.startsWith("/inventory"));
  if (!beta.enabled) return null;
  return <Collapsible open={open} onOpenChange={(next) => { if (beta.isCurrent(snapshot)) setOpen(next); }} className="rounded-lg border border-orange-200 bg-orange-50/50 p-1 dark:border-orange-900/60 dark:bg-orange-950/15">
    <CollapsibleTrigger asChild>
      <button type="button" className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left font-medium transition-colors hover:bg-orange-100/70 dark:hover:bg-orange-900/30" aria-label={t("nav.proWarehouse", "Profi-Lager")}>
        <Package className="h-5 w-5 text-orange-600" /><span className="flex-1">{t("nav.proWarehouse", "Profi-Lager")}</span><ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </button>
    </CollapsibleTrigger>
    <CollapsibleContent className="space-y-1 px-1 pb-1">
      {[{ title: t("nav.proWarehouseInventory", "Lagerverwaltung"), href: "/inventory", icon: Package }, { title: t("nav.proWarehouseDashboard", "Lager-Dashboard"), href: "/#profi-lager", icon: History }].map(item => <button key={item.href} type="button" className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-orange-100/70 dark:hover:bg-orange-900/30" onClick={() => { if (beta.isCurrent(snapshot)) onNavigate(item.href); }}><item.icon className="h-4 w-4" /><span>{item.title}</span></button>)}
    </CollapsibleContent>
  </Collapsible>;
}
