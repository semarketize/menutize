import { Home, Search, Percent, ClipboardList } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useNavigate, useParams } from "react-router-dom";

interface Props {
  promoCount: number;
  onSearchClick: () => void;
  onHomeClick: () => void;
  onPromosClick: () => void;
}

export function MobileBottomNav({ promoCount, onSearchClick, onHomeClick, onPromosClick }: Props) {
  const navigate = useNavigate();
  const { slugOrId } = useParams<{ slugOrId: string }>();

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 md:hidden z-40 safe-area-bottom">
      <div className="flex items-center justify-around h-14">
        <button onClick={onHomeClick} className="flex flex-col items-center gap-0.5 text-gray-400 hover:text-orange-600 transition-colors">
          <Home className="h-5 w-5" />
          <span className="text-[10px] font-medium">Início</span>
        </button>
        <button onClick={onSearchClick} className="flex flex-col items-center gap-0.5 text-gray-400 hover:text-orange-600 transition-colors">
          <Search className="h-5 w-5" />
          <span className="text-[10px] font-medium">Buscar</span>
        </button>
        <button onClick={onPromosClick} className="relative flex flex-col items-center gap-0.5 text-gray-400 hover:text-orange-600 transition-colors">
          <Percent className="h-5 w-5" />
          <span className="text-[10px] font-medium">Promoções</span>
          {promoCount > 0 && (
            <Badge className="absolute -top-1 -right-3 h-4 w-4 rounded-full p-0 flex items-center justify-center text-[9px] bg-pink-600 border-2 border-white">
              {promoCount}
            </Badge>
          )}
        </button>
        <button onClick={() => navigate(`/menu/${slugOrId}/meus-pedidos`)} className="flex flex-col items-center gap-0.5 text-gray-400 hover:text-orange-600 transition-colors">
          <ClipboardList className="h-5 w-5" />
          <span className="text-[10px] font-medium">Pedidos</span>
        </button>
      </div>
    </div>
  );
}
