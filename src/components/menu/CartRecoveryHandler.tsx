import { useEffect, useRef } from "react";
import { useSearchParams, useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { toast } from "sonner";

interface Props {
  restaurantId: string;
  slug: string;
}

/**
 * Detecta `?recover=<abandoned_cart_id>` na URL do cardápio e popula o carrinho
 * com os itens salvos. Usado pela automação `payment_link_recovery`.
 */
export function CartRecoveryHandler({ restaurantId, slug }: Props) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addItem, clearCart } = useCart();
  const handledRef = useRef<string | null>(null);

  useEffect(() => {
    const recoverId = searchParams.get("recover");
    if (!recoverId) return;
    if (handledRef.current === recoverId) return;
    handledRef.current = recoverId;

    let cancelled = false;

    (async () => {
      try {
        const { data, error } = await supabase
          .from("abandoned_carts")
          .select("id, restaurant_id, items, recovered, customer_phone, customer_name")
          .eq("id", recoverId)
          .maybeSingle();

        if (cancelled) return;
        if (error || !data) {
          toast.error("Carrinho não encontrado");
          return;
        }
        if (data.restaurant_id !== restaurantId) {
          toast.error("Este carrinho pertence a outro restaurante");
          return;
        }

        const items = Array.isArray(data.items) ? (data.items as any[]) : [];
        if (items.length === 0) {
          toast.info("Carrinho vazio — escolha seus itens novamente");
          return;
        }

        clearCart();
        for (const it of items) {
          addItem({
            productId: String(it.productId || it.product_id || ""),
            name: String(it.name || "Item"),
            price: Number(it.price || 0),
            quantity: Number(it.quantity || 1),
            image_url: it.image_url ?? null,
            options: Array.isArray(it.options) ? it.options : [],
            comboItems: Array.isArray(it.comboItems) ? it.comboItems : undefined,
            notes: it.notes ?? undefined,
          });
        }

        toast.success("Carrinho recuperado! Continue de onde parou 🛒", {
          description: `${items.length} item(ns) restaurado(s)`,
        });

        // Limpa o param da URL para não repetir
        const newParams = new URLSearchParams(searchParams);
        newParams.delete("recover");
        const search = newParams.toString();
        navigate(`${location.pathname}${search ? `?${search}` : ""}`, { replace: true });
      } catch (e) {
        console.warn("[CartRecoveryHandler] erro", e);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, restaurantId]);

  return null;
}