import { cn } from "@/lib/utils";

interface RouteContentFallbackProps {
  className?: string;
  compact?: boolean;
}

export default function RouteContentFallback({ className, compact = false }: RouteContentFallbackProps) {
  return (
    <div className={cn("w-full", compact ? "py-4" : "py-6 md:py-8", className)} aria-hidden="true">
      <div className="space-y-4">
        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-primary/50" />
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="h-24 rounded-md border border-border bg-card/70 animate-pulse" />
          <div className="h-24 rounded-md border border-border bg-card/60 animate-pulse [animation-delay:120ms]" />
          <div className="h-24 rounded-md border border-border bg-card/50 animate-pulse [animation-delay:240ms]" />
        </div>

        <div className="space-y-3 rounded-md border border-border bg-card/40 p-4 md:p-5">
          <div className="h-4 w-40 rounded bg-muted animate-pulse" />
          <div className="h-4 w-full rounded bg-muted animate-pulse [animation-delay:90ms]" />
          <div className="h-4 w-11/12 rounded bg-muted animate-pulse [animation-delay:180ms]" />
          <div className="h-4 w-9/12 rounded bg-muted animate-pulse [animation-delay:270ms]" />
        </div>
      </div>
    </div>
  );
}