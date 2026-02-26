import { useRef } from "react";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import type { Category } from "@/hooks/useCategories";

interface Props {
  categories: Category[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function CategoryNav({ categories, activeId, onSelect }: Props) {
  return (
    <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
      <ScrollArea className="w-full">
        <div className="flex gap-2 px-4 py-3">
          {categories.map((cat) => (
            <Button
              key={cat.id}
              variant={activeId === cat.id ? "default" : "outline"}
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={() => onSelect(cat.id)}
            >
              {cat.name}
            </Button>
          ))}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
}
