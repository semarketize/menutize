import { Suspense, lazy, useMemo, type ComponentType, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { LucideIcon } from "lucide-react";

/**
 * Hub tab definition. Use either `loader` (for lazy-loaded heavy pages)
 * or `element` (for already-loaded content). At least one must be set.
 */
export type HubTabDefinition = {
  /** Stable id used in the `?tab=` query string. */
  value: string;
  /** User-facing label shown in the tab header. */
  label: string;
  /** Optional icon shown next to the label. */
  icon?: LucideIcon;
  /** Optional numeric badge (e.g. unread count, pending count). */
  badge?: number;
  /** Lazy import of the page component. Preferred for heavy hubs. */
  loader?: () => Promise<{ default: ComponentType<unknown> }>;
  /** Inline element (used for very small tabs or when sharing state). */
  element?: ReactNode;
};

interface HubTabsProps {
  /** Tabs to render. Order matters: first tab is the default. */
  tabs: HubTabDefinition[];
  /** Query-string parameter name. Defaults to `tab`. */
  paramName?: string;
  /** Optional className applied to the TabsList. */
  className?: string;
}

function HubTabPanel({ tab }: { tab: HubTabDefinition }) {
  const Component = useMemo(
    () => (tab.loader ? lazy(tab.loader) : null),
    [tab.loader],
  );

  if (Component) {
    return (
      <Suspense
        fallback={
          <div className="space-y-4 py-6">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        }
      >
        <Component />
      </Suspense>
    );
  }

  return <>{tab.element}</>;
}

/**
 * Tabs wrapper that keeps the active tab in sync with the URL query string.
 * Preserves bookmarks, deep-links, and back/forward navigation.
 *
 * Each tab can be lazy-loaded via `loader` (recommended for full pages) or
 * passed inline via `element`.
 */
export function HubTabs({ tabs, paramName = "tab", className }: HubTabsProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  const defaultValue = tabs[0]?.value ?? "";
  const currentValue = searchParams.get(paramName) ?? defaultValue;
  const activeValue = tabs.some((t) => t.value === currentValue) ? currentValue : defaultValue;

  const handleChange = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === defaultValue) {
      next.delete(paramName);
    } else {
      next.set(paramName, value);
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <Tabs value={activeValue} onValueChange={handleChange} className="w-full">
      <TabsList className={className ?? "w-full flex overflow-x-auto gap-1 justify-start"}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-1.5 shrink-0 relative">
              {Icon && <Icon className="h-4 w-4" />}
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && tab.badge > 0 && (
                <Badge
                  variant="destructive"
                  className="ml-1 h-4 min-w-4 px-1 text-[10px] font-bold"
                >
                  {tab.badge > 99 ? "99+" : tab.badge}
                </Badge>
              )}
            </TabsTrigger>
          );
        })}
      </TabsList>

      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="mt-4">
          {/* Mount panel only when active to avoid running heavy queries for hidden tabs */}
          {activeValue === tab.value ? <HubTabPanel tab={tab} /> : null}
        </TabsContent>
      ))}
    </Tabs>
  );
}

export default HubTabs;