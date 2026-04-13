import { Star } from "lucide-react";
import type { Category } from "@/hooks/useCategories";
import { useMenuTheme, hexToRgb } from "@/contexts/MenuThemeContext";

interface Props {
  categories: Category[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

export function CategoryNav({ categories, activeId, onSelect }: Props) {
  const { primaryColor } = useMenuTheme();

  const allItems: { id: string; name: string; icon?: React.ReactNode }[] = [
    { id: "__all__", name: "Todos" },
    { id: "__featured__", name: "Destaques", icon: <Star className="h-4 w-4" /> },
    ...categories.map((c) => ({ id: c.id, name: c.name })),
  ];

  return (
    <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm shadow-sm border-b border-gray-100">
      <div className="overflow-x-auto scrollbar-hide">
        <div className="flex gap-2 px-4 py-3 snap-x">
          {allItems.map((item) => {
            const isActive = activeId === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`
                  inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap shrink-0 min-w-[80px] justify-center transition-all duration-200 snap-start
                  ${isActive
                    ? "text-white shadow-lg"
                    : "bg-white border border-gray-200 text-gray-700"
                  }
                `}
                style={isActive
                  ? { backgroundColor: primaryColor }
                  : undefined
                }
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = `rgba(${hexToRgb(primaryColor)}, 0.08)`;
                    e.currentTarget.style.color = primaryColor;
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = "";
                    e.currentTarget.style.color = "";
                  }
                }}
              >
                {item.icon}
                {item.name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
