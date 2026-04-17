import { Home, Search, BadgePercent, ClipboardList } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useNavigate, useParams } from "react-router-dom";
import { useMenuTheme } from "@/contexts/MenuThemeContext";

interface Props {
  promoCount: number;
  onSearchClick: () => void;
  onHomeClick: () => void;
  onPromosClick: () => void;
}

export function MobileBottomNav({ promoCount, onSearchClick, onHomeClick, onPromosClick }: Props) {
  const navigate = useNavigate();
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const { primaryColor } = useMenuTheme();

  const hoverHandlers = {
    onMouseEnter: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.style.color = primaryColor;
    },
    onMouseLeave: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.style.color = "";
    },
  };

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 md:hidden z-40 safe-area-bottom">
      <div className="flex items-center justify-around h-14">
        <button onClick={onHomeClick} className="flex flex-col items-center gap-0.5 text-gray-400 transition-colors" {...hoverHandlers}>
          <Home className="h-5 w-5" />
          <span className="text-[10px] font-medium">Início</span>
        </button>
        <button onClick={onSearchClick} className="flex flex-col items-center gap-0.5 text-gray-400 transition-colors" {...hoverHandlers}>
          <Search className="h-5 w-5" />
          <span className="text-[10px] font-medium">Buscar</span>
        </button>
        <button onClick={onPromosClick} className="relative flex flex-col items-center gap-0.5 text-gray-400 transition-colors" {...hoverHandlers}>
          <BadgePercent className="h-5 w-5" />
          <span className="text-[10px] font-medium">Promoções</span>
          {promoCount > 0 && (
            <Badge className="absolute -top-1 -right-3 h-4 w-4 rounded-full p-0 flex items-center justify-center text-[9px] border-2 border-white text-white" style={{ backgroundColor: primaryColor }}>
              {promoCount}
            </Badge>
          )}
        </button>
        <button onClick={() => navigate(`/menu/${slugOrId}/meus-pedidos`)} className="flex flex-col items-center gap-0.5 text-gray-400 transition-colors" {...hoverHandlers}>
          <ClipboardList className="h-5 w-5" />
          <span className="text-[10px] font-medium">Pedidos</span>
        </button>
      </div>
    </div>
  );
}
