import { useMemo } from "react";
import { usePublicMenuData } from "@/hooks/usePublicMenuData";
import { isSaleActiveToday } from "@/lib/sale-utils";
import type { CartItem } from "@/contexts/CartContext";
import type { Tables } from "@/integrations/supabase/types";
interface UpsellMenuData {
  products: Product[];
  categories: Category[];
}

type Product = Tables<"products">;
type Category = Tables<"categories">;

const UPSELL_TERMS = [
  "bebida", "drink", "suco", "refri", "água", "agua",
  "sobremesa", "dessert", "doce",
  "acompanha", "extra", "adicional", "porção", "porcao", "entrada",
];

function isUpsellCategory(cat: Category): boolean {
  const name = cat.name.toLowerCase();
  return UPSELL_TERMS.some((t) => name.includes(t));
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface UpsellSuggestion {
  product: Product;
  isOnSale: boolean;
}

const MAX_SUGGESTIONS = 5;

/**
 * Returns up to 5 product suggestions for upsell, ranked by:
 * 1. Categories complementary to what's in the cart (drinks, desserts, sides)
 * 2. Featured products
 * 3. Active sales today
 * Filters out items already in cart, paused, inactive, out of stock and combos.
 */
export function useUpsellSuggestions(
  slugOrId: string | undefined,
  cartItems: CartItem[],
  menuData?: UpsellMenuData | null,
): UpsellSuggestion[] {
  const { data: queriedData } = usePublicMenuData(slugOrId);
  const data = menuData ?? queriedData;

  return useMemo(() => {
    if (!data) return [];
    const { products, categories } = data;

    const cartProductIds = new Set(cartItems.map((i) => i.productId));
    const cartCategoryIds = new Set(
      cartItems
        .map((i) => products.find((p) => p.id === i.productId)?.category_id)
        .filter(Boolean) as string[],
    );

    // Eligible products (combos allowed — ProductModal supports them)
    const eligible = products.filter((p) => {
      if (cartProductIds.has(p.id)) return false;
      if (p.is_paused) return false;
      if (p.is_active === false) return false;
      if (p.stock_enabled && (p.stock_quantity ?? 0) <= 0) return false;
      return true;
    });

    if (eligible.length === 0) return [];

    // Identify upsell-friendly categories (NOT already in cart)
    const upsellCatIds = new Set(
      categories
        .filter((c) => !cartCategoryIds.has(c.id) && isUpsellCategory(c))
        .map((c) => c.id),
    );
    const otherCatIds = new Set(
      categories
        .filter((c) => !cartCategoryIds.has(c.id) && !isUpsellCategory(c))
        .map((c) => c.id),
    );

    const score = (p: Product): number => {
      let s = 0;
      if (p.category_id && upsellCatIds.has(p.category_id)) s += 100;
      else if (p.category_id && otherCatIds.has(p.category_id)) s += 30;
      if (p.is_featured) s += 25;
      if (isSaleActiveToday(p)) s += 40;
      return s;
    };

    // Bucket + shuffle within bucket for variety
    const scored = eligible
      .map((p) => ({ p, s: score(p) }))
      .filter((x) => x.s > 0);

    const buckets = new Map<number, Product[]>();
    for (const { p, s } of scored) {
      const arr = buckets.get(s) ?? [];
      arr.push(p);
      buckets.set(s, arr);
    }
    const sortedScores = [...buckets.keys()].sort((a, b) => b - a);

    const result: Product[] = [];
    for (const sc of sortedScores) {
      const bucket = shuffle(buckets.get(sc) ?? []);
      for (const p of bucket) {
        result.push(p);
        if (result.length >= MAX_SUGGESTIONS) break;
      }
      if (result.length >= MAX_SUGGESTIONS) break;
    }

    return result.map((p) => ({ product: p, isOnSale: isSaleActiveToday(p) }));
  }, [data, cartItems]);
}
