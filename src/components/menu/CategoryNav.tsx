import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Star } from "lucide-react";
import type { Category } from "@/hooks/useCategories";

interface Props {
  categories: Category[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function CategoryNav({ categories, activeId, onSelect }: Props) {
  const allItems: { id: string; name: string; icon?: React.ReactNode }[] = [
    { id: "__all__", name: "Todos" },
    { id: "__featured__", name: "Destaques", icon: <Star className="h-3.5 w-3.5" /> },
    ...categories.map((c) => ({ id: c.id, name: c.name })),
  ];

  return (
    <div className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-border/50">
      <ScrollArea className="w-full">
        <div className="flex gap-2 px-4 py-3">
          {allItems.map((item) => {
            const isActive = activeId === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`
                  inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-200
                  ${isActive
                    ? "category-pill-active"
                    : "bg-white border border-border text-foreground hover:border-primary/40 hover:bg-primary/5"
                  }
                `}
              >
                {item.icon}
                {item.name}
              </button>
            );
          })}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
