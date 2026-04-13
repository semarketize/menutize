import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Gift, Search } from "lucide-react";
import { ProductCard } from "@/components/menu/ProductCard";
import { useMenuTheme } from "@/contexts/MenuThemeContext";
import type { Tables } from "@/integrations/supabase/types";

type Product = Tables<"products">;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  onProductClick: (product: Product) => void;
  disabled?: boolean;
}

export function SalesSheet({ open, onOpenChange, products, onProductClick, disabled }: Props) {
  const { primaryColor } = useMenuTheme();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[90vw] max-w-md sm:max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 border-0 rounded-2xl">
        <DialogHeader className="px-6 pt-6 pb-2 items-center text-center">
          <DialogTitle className="flex items-center justify-center gap-2 text-xl leading-none" style={{ color: primaryColor }}>
            <Gift className="h-5 w-5 animate-bounce" />
            Promoções
          </DialogTitle>
          <p className="text-sm text-gray-500 mt-1">Confira nossas promoções especiais disponíveis hoje!</p>
        </DialogHeader>

        <ScrollArea className="flex-1 px-6 pb-6">
          {products.length > 0 ? (
            <div className="space-y-3 pt-2">
              {products.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  variant="list"
                  onClick={() => {
                    onOpenChange(false);
                    onProductClick(p);
                  }}
                  disabled={disabled}
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="w-20 h-20 rounded-full bg-gray-100 mx-auto flex items-center justify-center mb-4">
                <Gift className="h-10 w-10 text-gray-400" />
              </div>
              <p className="text-gray-600 font-medium">Nenhuma promoção disponível</p>
              <p className="text-gray-400 text-sm mt-1">Volte mais tarde para conferir novidades!</p>
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
