import { createContext, useContext, useState, ReactNode, useCallback, useEffect } from "react";
import { canPrefetchOnCurrentConnection } from "@/lib/network-prefetch";

export interface CartItemOption {
  groupName: string;
  name: string;
  price: number;
}

export interface ComboCartItem {
  productId: string;
  name: string;
  groupName: string;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image_url?: string | null;
  options: CartItemOption[];
  comboItems?: ComboCartItem[];
  notes?: string;
}

interface CartContextType {
  items: CartItem[];
  orderType: "delivery" | "pickup" | "dine_in";
  setOrderType: (type: "delivery" | "pickup") => void;
  tableNumber?: string;
  restaurantId: string;
  slug: string;
  addItem: (item: Omit<CartItem, "id">) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  updateItem: (id: string, updates: Partial<Omit<CartItem, "id">>) => void;
  clearCart: () => void;
  subtotal: number;
  totalItems: number;
}

const CartContext = createContext<CartContextType>({} as CartContextType);

export const useCart = () => useContext(CartContext);

interface Props {
  children: ReactNode;
  orderType: "delivery" | "dine_in";
  restaurantId: string;
  slug: string;
  tableNumber?: string;
}

function getStorageKey(restaurantId: string) {
  return `cart_${restaurantId}`;
}

function loadCart(restaurantId: string): CartItem[] {
  try {
    const raw = localStorage.getItem(getStorageKey(restaurantId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children, orderType: initialOrderType, restaurantId, slug, tableNumber }: Props) {
  const [items, setItems] = useState<CartItem[]>(() => loadCart(restaurantId));
  const [orderType, setOrderTypeState] = useState<"delivery" | "pickup" | "dine_in">(initialOrderType);

  useEffect(() => {
    localStorage.setItem(getStorageKey(restaurantId), JSON.stringify(items));
  }, [items, restaurantId]);

  const setOrderType = useCallback((type: "delivery" | "pickup") => {
    setOrderTypeState(type);
  }, []);

  const addItem = useCallback((item: Omit<CartItem, "id">) => {
    const id = `${item.productId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (canPrefetchOnCurrentConnection()) {
      import("@/pages/Checkout").catch(() => {});
    }
    setItems((prev) => [...prev, { ...item, id }]);
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.id !== id));
    } else {
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, quantity } : i)));
    }
  }, []);

  const updateItem = useCallback((id: string, updates: Partial<Omit<CartItem, "id">>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...updates } : i)));
  }, []);
  const clearCart = useCallback(() => {
    setItems([]);
    localStorage.removeItem(getStorageKey(restaurantId));
  }, [restaurantId]);

  const subtotal = items.reduce((sum, i) => {
    const optionsPrice = i.options.reduce((s, o) => s + o.price, 0);
    return sum + (i.price + optionsPrice) * i.quantity;
  }, 0);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider value={{ items, orderType, setOrderType, tableNumber, restaurantId, slug, addItem, removeItem, updateQuantity, updateItem, clearCart, subtotal, totalItems }}>
      {children}
    </CartContext.Provider>
  );
}
