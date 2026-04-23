import { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Tone = "default" | "success" | "warning" | "danger" | "muted";

const toneClasses: Record<Tone, string> = {
  default: "border-primary/20 bg-primary/5 text-primary",
  success: "border-success/20 bg-success/10 text-success",
  warning: "border-warning/20 bg-warning/10 text-foreground",
  danger: "border-destructive/20 bg-destructive/10 text-destructive",
  muted: "border-border bg-muted/40 text-muted-foreground",
};

export function SuperAdminMetricCard({
  title,
  value,
  description,
  icon,
  tone = "default",
  trend,
}: {
  title: string;
  value: string;
  description?: string;
  icon?: ReactNode;
  tone?: Tone;
  trend?: string;
}) {
  return (
    <Card className="admin-card overflow-hidden border-border/70">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardDescription className="text-xs uppercase tracking-[0.12em]">{title}</CardDescription>
            <CardTitle className="mt-2 text-3xl font-semibold">{value}</CardTitle>
          </div>
          {icon ? (
            <div className={cn("admin-stat-icon border", toneClasses[tone])}>
              {icon}
            </div>
          ) : null}
        </div>
      </CardHeader>
      {(description || trend) && (
        <CardContent className="flex items-center justify-between gap-3 pt-0">
          <p className="text-sm text-muted-foreground">{description}</p>
          {trend ? <Badge variant="outline">{trend}</Badge> : null}
        </CardContent>
      )}
    </Card>
  );
}

export function SuperAdminSurface({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("border-border/70", className)}>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="text-lg">{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        {action ? <div className="flex items-center gap-2">{action}</div> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function SuperAdminStatusBadge({
  label,
  tone = "default",
}: {
  label: string;
  tone?: Tone;
}) {
  return <Badge className={cn("border", toneClasses[tone])}>{label}</Badge>;
}

export function SuperAdminEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-muted/20 px-6 py-10 text-center">
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}