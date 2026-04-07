import { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <Card className="border-dashed animate-fade-up">
      <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
        <div className="rounded-2xl bg-primary/5 p-5 text-primary/60 ring-1 ring-primary/10">
          {icon}
        </div>
        <div className="text-center space-y-1.5">
          <h3 className="font-semibold text-lg">{title}</h3>
          <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">{description}</p>
        </div>
        {actionLabel && onAction && (
          <Button onClick={onAction} className="mt-2">{actionLabel}</Button>
        )}
      </CardContent>
    </Card>
  );
}
