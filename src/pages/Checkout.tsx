import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, useNavigate, useOutletContext } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { MenuThemeProvider, useMenuTheme } from "@/contexts/MenuThemeContext";
import { isPagarmePaymentApproved, useRestaurantPaymentPublic } from "@/hooks/useRestaurantPaymentPublic";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Loader2, ArrowLeft, Ticket, Check, X, MapPin, AlertTriangle,
  ChevronDown, CreditCard, Banknote, QrCode, Wallet, ShoppingBag, CalendarClock,
  UtensilsCrossed, Plus, Minus
} from "lucide-react";
import { toast } from "sonner";
import { maskPhone, maskCEP, maskCPF, isValidCPF } from "@/lib/masks";
import { CheckoutScarcityTimer } from "@/components/menu/CheckoutScarcityTimer";
import { UpsellSuggestions } from "@/components/menu/UpsellSuggestions";
import { invokeWhatsAppSend } from "@/lib/whatsapp-send";
import { renderOrderAutomationMessage } from "@/lib/whatsapp-order-messages";
import type { PublicMenuData } from "@/hooks/usePublicMenuData";


const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

/* ── Schemas ── */

const cpfField = z.string().trim().optional().refine((value) => !value || isValidCPF(value), {
  message: "Informe um CPF válido",
});

// Pagamento 100% offline (na entrega/retirada). CPF opcional só para nota.
// "change_for" só faz sentido quando payment_method === "cash"; salvo em payment_details.
const deliverySchema = z.object({
  customer_name: z.string().trim().min(1, "Nome obrigatório").max(100),
  customer_phone: z.string().trim().min(8, "Telefone inválido").max(20),
  customer_cpf: cpfField,
  customer_email: z.string().trim().max(255).optional().refine(
    (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    { message: "E-mail inválido" },
  ),
  customer_birthdate: z.string().trim().max(10).optional().refine(
    (v) => !v || /^\d{2}\/\d{2}\/\d{4}$/.test(v),
    { message: "Use o formato DD/MM/AAAA" },
  ),
  delivery_cep: z.string().trim().max(10).optional(),
  delivery_street: z.string().trim().min(2, "Rua obrigatória").max(200),
  delivery_number: z.string().trim().min(1, "Número obrigatório").max(20),
  delivery_complement: z.string().trim().max(100).optional(),
  delivery_neighborhood: z.string().trim().min(1, "Bairro obrigatório").max(100),
  delivery_city: z.string().trim().max(100).optional(),
  delivery_state: z.string().trim().max(2).optional(),
  payment_method: z.enum(["pix", "credit_card", "debit_card", "cash", "other", "pix_online", "credit_card_online"]),
  change_for: z.string().trim().optional(),
  payment_other_note: z.string().trim().max(200).optional(),
  notes: z.string().max(500).optional(),
  cutlery_requested: z.enum(["yes", "no"]).optional(),
  cutlery_quantity: z.coerce.number().int().min(1).max(20).optional(),
}).superRefine((data, ctx) => {
  if (data.payment_method === "other" && (!data.payment_other_note || data.payment_other_note.length < 3)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payment_other_note"],
      message: "Descreva como vai pagar (mín. 3 caracteres).",
    });
  }
  // Cartão online exige endereço completo (gateway valida billing).
  if (data.payment_method === "credit_card_online") {
    const cep = (data.delivery_cep || "").replace(/\D/g, "");
    if (cep.length !== 8) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["delivery_cep"], message: "CEP obrigatório para pagamento online com cartão." });
    }
    if (!data.delivery_city || data.delivery_city.trim().length < 2) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["delivery_city"], message: "Cidade obrigatória para pagamento online com cartão." });
    }
    if (!data.delivery_state || !/^[A-Za-z]{2}$/.test(data.delivery_state.trim())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["delivery_state"], message: "UF obrigatória (2 letras) para pagamento online com cartão." });
    }
  }
});

const pickupSchema = z.object({
  customer_name: z.string().trim().min(1, "Nome obrigatório").max(100),
  customer_phone: z.string().trim().min(8, "Telefone inválido").max(20),
  customer_cpf: cpfField,
  customer_email: z.string().trim().max(255).optional().refine(
    (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    { message: "E-mail inválido" },
  ),
  customer_birthdate: z.string().trim().max(10).optional().refine(
    (v) => !v || /^\d{2}\/\d{2}\/\d{4}$/.test(v),
    { message: "Use o formato DD/MM/AAAA" },
  ),
  payment_method: z.enum(["pix", "credit_card", "debit_card", "cash", "other", "pix_online", "credit_card_online"]),
  change_for: z.string().trim().optional(),
  payment_other_note: z.string().trim().max(200).optional(),
  notes: z.string().max(500).optional(),
  cutlery_requested: z.enum(["yes", "no"]).optional(),
  cutlery_quantity: z.coerce.number().int().min(1).max(20).optional(),
}).superRefine((data, ctx) => {
  if (data.payment_method === "other" && (!data.payment_other_note || data.payment_other_note.length < 3)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["payment_other_note"],
      message: "Descreva como vai pagar (mín. 3 caracteres).",
    });
  }
});

const dineInSchema = z.object({
  customer_name: z.string().trim().min(1, "Nome obrigatório").max(100),
  table_number: z.string().trim().min(1, "Mesa obrigatória").max(10),
  notes: z.string().max(500).optional(),
});

const paymentIcons: Record<string, React.ReactNode> = {
  pix: <QrCode className="h-4 w-4" />,
  credit_card: <CreditCard className="h-4 w-4" />,
  debit_card: <CreditCard className="h-4 w-4" />,
  cash: <Banknote className="h-4 w-4" />,
  pix_online: <QrCode className="h-4 w-4" />,
  credit_card_online: <CreditCard className="h-4 w-4" />,
  other: <Wallet className="h-4 w-4" />,
};

const paymentLabels: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão",
  debit_card: "Cartão",
  cash: "Dinheiro",
  other: "Outro",
};

interface DeliveryZone {
  name: string;
  fee: number;
  cep_ranges?: string[];
}

export default function Checkout() {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const navigate = useNavigate();
  const ctx = useOutletContext<{ menuData: PublicMenuData | null }>();
  const menuData = ctx?.menuData;
  const { items, subtotal, orderType, tableNumber, clearCart, restaurantId } = useCart();
  const [submitting, setSubmitting] = useState(false);
  const [generatingPix, setGeneratingPix] = useState(false);
  const [generatingCard, setGeneratingCard] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Coupon
  const [couponCode, setCouponCode] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    coupon_id: string; discount: number; discount_type: string; discount_value: number;
  } | null>(null);
  const [couponError, setCouponError] = useState("");

  // Delivery
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [selectedZone, setSelectedZone] = useState("");
  const [cepLoading, setCepLoading] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const tableFromUrl = tableNumber || "";
  const isDelivery = orderType === "delivery";
  const isPickup = orderType === "pickup";
  const isDineIn = orderType === "dine_in";
  const schema = isDelivery ? deliverySchema : isDineIn ? dineInSchema : pickupSchema;

  // Load saved customer data from localStorage
  const savedCustomer = (() => {
    try {
      const key = `customer_data_${restaurantId}`;
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  })();

  // Scheduling
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");

  const restaurant = menuData?.restaurant;
  const { data: paymentConfig } = useRestaurantPaymentPublic(restaurantId);

  const primaryColor = restaurant?.theme_primary_color || "#ea580c";
  const secondaryColor = restaurant?.theme_secondary_color || "#fb923c";

  const schedulingConfig = (restaurant as any)?.scheduling_config as { enabled?: boolean; min_advance_hours?: number; max_advance_days?: number; slot_interval_minutes?: number } | null;
  const schedulingEnabled = schedulingConfig?.enabled ?? false;

  const deliveryZones = ((restaurant?.delivery_zones as any[]) || []) as DeliveryZone[];
  const hasZones = isDelivery && deliveryZones.length > 0;
  const onlinePaymentApproved = isPagarmePaymentApproved(paymentConfig);
  const onlinePixEnabled = onlinePaymentApproved && !!paymentConfig?.pix_enabled;
  const onlineCardEnabled = onlinePaymentApproved && !!paymentConfig?.card_enabled;

  const restaurantPaymentMethods = (restaurant?.payment_methods as string[] | null) || Object.keys(paymentLabels);
  // Métodos offline (pagamento na entrega/retirada) — exatamente o que o restaurante
  // marcou em "Pagamento na entrega".
  const offlinePayments = restaurantPaymentMethods.map((method) => ({
    value: method,
    label:
      method === "other" && restaurant?.custom_payment_method
        ? restaurant.custom_payment_method
        : paymentLabels[method] || method,
    isOnline: false,
  }));
  // Métodos online — derivados exclusivamente da configuração do gateway online aprovado.
  // Usamos sufixos (_online) para diferenciar do mesmo método offline.
  const onlinePayments = [
    ...(onlinePixEnabled ? [{ value: "pix_online", label: "PIX", isOnline: true }] : []),
    ...(onlineCardEnabled ? [{ value: "credit_card_online", label: "Cartão", isOnline: true }] : []),
  ];
  const availablePayments = [...onlinePayments, ...offlinePayments];

  const minimumOrder = restaurant?.minimum_order_value || 0;
  const belowMinimum = isDelivery && minimumOrder > 0 && subtotal < minimumOrder;
  const discount = appliedCoupon?.discount || 0;
  const totalAmount = Math.max(0, subtotal - discount + (isDelivery ? deliveryFee : 0));

  const form = useForm<any>({
    resolver: zodResolver(schema),
    defaultValues: isDelivery
      ? {
          customer_name: savedCustomer?.customer_name || "",
          customer_phone: savedCustomer?.customer_phone || "",
          customer_cpf: savedCustomer?.customer_cpf || "",
          customer_email: savedCustomer?.customer_email || "",
          customer_birthdate: savedCustomer?.customer_birthdate || "",
          delivery_cep: savedCustomer?.delivery_cep || "",
          delivery_street: savedCustomer?.delivery_street || "",
          delivery_number: savedCustomer?.delivery_number || "",
          delivery_complement: savedCustomer?.delivery_complement || "",
          delivery_neighborhood: savedCustomer?.delivery_neighborhood || "",
          delivery_city: savedCustomer?.delivery_city || "",
          delivery_state: savedCustomer?.delivery_state || "",
          payment_method: availablePayments[0]?.value || "pix",
          payment_other_note: "",
          notes: "",
          cutlery_requested: undefined,
          cutlery_quantity: 1,
        }
      : isPickup
        ? {
            customer_name: savedCustomer?.customer_name || "",
            customer_phone: savedCustomer?.customer_phone || "",
            customer_cpf: savedCustomer?.customer_cpf || "",
            customer_email: savedCustomer?.customer_email || "",
            customer_birthdate: savedCustomer?.customer_birthdate || "",
            payment_method: availablePayments[0]?.value || "pix",
            payment_other_note: "",
            notes: "",
            cutlery_requested: undefined,
            cutlery_quantity: 1,
          }
        : {
            customer_name: savedCustomer?.customer_name || "",
            table_number: tableFromUrl,
            notes: "",
          },
  });

  const selectedPayment = form.watch("payment_method");
  const isCashSelected = (isDelivery || isPickup) && selectedPayment === "cash";
  const isOtherSelected = (isDelivery || isPickup) && selectedPayment === "other";
  const isOnlinePixSelected = (isDelivery || isPickup) && selectedPayment === "pix_online" && onlinePixEnabled;
  const isOnlineCardSelected = (isDelivery || isPickup) && selectedPayment === "credit_card_online" && onlineCardEnabled;
  // Cartão online com valor baixo aumenta MUITO recusas por antifraude.
  const showLowAmountCardWarning = isOnlineCardSelected && totalAmount > 0 && totalAmount < 10;

  const numberInputRef = useRef<HTMLInputElement>(null);

  /* ── Auto-fill by phone ── */
  const phoneValue = form.watch("customer_phone");
  const [lastLookedUpPhone, setLastLookedUpPhone] = useState("");

  const lookupByPhone = useCallback(async (phone: string) => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits === lastLookedUpPhone) return;
    setLastLookedUpPhone(digits);

    try {
      // Use server-side edge function: it validates and only returns the
      // matching customer's own profile fields (no cross-customer leak).
      const { data, error } = await supabase.functions.invoke("search-orders-by-phone", {
        body: { restaurant_id: restaurantId, phone, mode: "autofill" },
      });
      if (error || !data?.profile) return;
      const prev = data.profile;
      if (prev.customer_name) form.setValue("customer_name", prev.customer_name);
      if (isDelivery) {
        if (prev.delivery_street) form.setValue("delivery_street", prev.delivery_street);
        if (prev.delivery_number) form.setValue("delivery_number", prev.delivery_number);
        if (prev.delivery_complement) form.setValue("delivery_complement", prev.delivery_complement || "");
        if (prev.delivery_neighborhood) form.setValue("delivery_neighborhood", prev.delivery_neighborhood);
        if (prev.delivery_cep) form.setValue("delivery_cep", prev.delivery_cep);
        if ((prev as any).delivery_city) form.setValue("delivery_city", (prev as any).delivery_city);
        if ((prev as any).delivery_state) form.setValue("delivery_state", (prev as any).delivery_state);
      }
      toast.success("Dados preenchidos do seu último pedido");
    } catch {
      // Silent failure — autofill is best-effort
    }
  }, [restaurantId, isDelivery, form, lastLookedUpPhone]);

  useEffect(() => {
    if (!phoneValue) return;
    const digits = phoneValue.replace(/\D/g, "");
    if (digits.length >= 10) {
      const timeout = setTimeout(() => lookupByPhone(phoneValue), 500);
      return () => clearTimeout(timeout);
    }
  }, [phoneValue, lookupByPhone]);

  /* ── Abandoned cart tracking (deduped per phone+restaurant in last 24h) ── */
  const abandonedCartSaved = useRef(false);
  useEffect(() => {
    if (!phoneValue || abandonedCartSaved.current || !restaurantId) return;
    const digits = phoneValue.replace(/\D/g, "");
    if (digits.length < 10) return;
    abandonedCartSaved.current = true;

    const payload = {
      restaurant_id: restaurantId,
      customer_phone: phoneValue,
      customer_name: form.getValues("customer_name") || null,
      items: items.map(i => ({ name: i.name, quantity: i.quantity, price: i.price })),
      subtotal,
      order_type: isDelivery ? "delivery" : isPickup ? "pickup" : "dine_in",
    };

    // Dedup: if a non-recovered cart already exists for this phone+restaurant
    // in the last 24h, refresh it instead of inserting a new row.
    (async () => {
      try {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: existing } = await supabase
          .from("abandoned_carts")
          .select("id")
          .eq("restaurant_id", restaurantId)
          .eq("customer_phone", phoneValue)
          .eq("recovered", false)
          .gte("updated_at", since)
          .limit(1)
          .maybeSingle();

        if (existing?.id) {
          await supabase
            .from("abandoned_carts")
            .update({
              customer_name: payload.customer_name,
              items: payload.items as any,
              subtotal: payload.subtotal,
              order_type: payload.order_type,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);
        } else {
          await supabase.from("abandoned_carts").insert(payload as any);
        }
      } catch {
        // fire-and-forget
      }
    })();
  }, [phoneValue, restaurantId, items, subtotal, isDelivery, isPickup, form]);

  /* ── ViaCEP ── */
  const cepValue = form.watch("delivery_cep");

  useEffect(() => {
    if (!isDelivery || !cepValue) return;
    const digits = cepValue.replace(/\D/g, "");
    if (digits.length !== 8) return;

    const timeout = setTimeout(async () => {
      setCepLoading(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        const data = await res.json();
        if (!data.erro) {
          if (data.logradouro) form.setValue("delivery_street", data.logradouro, { shouldValidate: true });
          if (data.bairro) form.setValue("delivery_neighborhood", data.bairro, { shouldValidate: true });
          if (data.localidade) form.setValue("delivery_city", data.localidade, { shouldValidate: true });
          if (data.uf) form.setValue("delivery_state", String(data.uf).toUpperCase(), { shouldValidate: true });
          setTimeout(() => numberInputRef.current?.focus(), 100);
          toast.success("Endereço preenchido pelo CEP");
        } else {
          toast.error("CEP não encontrado. Preencha o endereço manualmente.");
        }
      } catch {
        toast.error("Não foi possível consultar o CEP. Preencha o endereço manualmente.");
      }
      finally { setCepLoading(false); }
    }, 400);
    return () => clearTimeout(timeout);
  }, [cepValue, isDelivery, form]);

  /* ── Coupon ── */
  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponLoading(true);
    setCouponError("");
    setAppliedCoupon(null);
    try {
      const { data, error } = await supabase.rpc("validate_coupon", {
        _restaurant_id: restaurantId!,
        _code: couponCode.trim(),
        _order_subtotal: subtotal,
      });
      if (error) throw error;
      const result = data as any;
      if (result.valid) {
        setAppliedCoupon({
          coupon_id: result.coupon_id,
          discount: result.discount,
          discount_type: result.discount_type,
          discount_value: result.discount_value,
        });
      } else {
        setCouponError(result.error);
      }
    } catch {
      setCouponError("Erro ao validar cupom");
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError("");
  };

  const handleZoneChange = (zoneName: string) => {
    setSelectedZone(zoneName);
    const zone = deliveryZones.find((z) => z.name === zoneName);
    setDeliveryFee(zone?.fee || 0);
  };

  /* ── Empty cart ── */
  if (items.length === 0 && !submitting && !generatingPix && !generatingCard) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="text-center space-y-4">
          <ShoppingBag className="h-16 w-16 mx-auto text-muted-foreground/40" />
          <p className="text-muted-foreground">Seu carrinho está vazio.</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center justify-center h-10 px-4 rounded-md border bg-white text-sm font-medium transition-colors"
            style={{ borderColor: primaryColor, color: primaryColor }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${primaryColor}0d`; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "#ffffff"; }}
          >
            <ArrowLeft className="h-4 w-4 mr-2" /> Voltar ao cardápio
          </button>
        </div>
      </div>
    );
  }

  /* ── Submit ── */
  const onSubmit = async (values: any) => {
    if (belowMinimum) return;

    setSubmitting(true);
    try {
      const orderItems = items.map((i) => ({
        productId: i.productId,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
        options: i.options,
        comboItems: i.comboItems || [],
        notes: i.notes || null,
      }));

      const deliveryAddress = isDelivery
        ? [values.delivery_street, values.delivery_number, values.delivery_complement, values.delivery_neighborhood].filter(Boolean).join(", ")
        : null;

      // Pagamento offline: monta payment_details com info de troco quando dinheiro
      const buildPaymentDetails = () => {
        if (values.payment_method === "cash") {
          const raw = (values.change_for || "").toString().replace(/[^\d,.-]/g, "").replace(",", ".");
          const changeFor = parseFloat(raw);
          if (!raw || isNaN(changeFor) || changeFor <= 0) {
            return { method_description: "Dinheiro - Sem troco", needs_change: false };
          }
          const changeAmount = Math.max(0, changeFor - totalAmount);
          return {
            method_description: "Dinheiro - Na entrega",
            needs_change: true,
            change_for: changeFor,
            change_amount: changeAmount,
          };
        }
        if (values.payment_method === "other") {
          const note = (values.payment_other_note || "").toString().trim();
          const customLabel = restaurant?.custom_payment_method?.trim();
          return {
            method_description: customLabel ? `Outro - ${customLabel}` : "Outro",
            custom_payment_label: customLabel || null,
            customer_note: note || null,
          };
        }
        return null;
      };

      const orderData: any = {
        restaurant_id: restaurantId!,
        order_type: isDelivery ? "delivery" : isPickup ? "pickup" : "dine_in",
        items: orderItems,
        subtotal,
        delivery_fee: isDelivery ? deliveryFee : 0,
        total_amount: totalAmount,
        customer_name: values.customer_name,
        notes: values.notes || null,
        status: "pending",
      };

      // Talheres (delivery/pickup apenas, e só se o restaurante perguntou)
      if ((isDelivery || isPickup) && restaurant?.cutlery_enabled && values.cutlery_requested) {
        const wantsCutlery = values.cutlery_requested === "yes";
        orderData.cutlery_requested = wantsCutlery;
        orderData.cutlery_quantity = wantsCutlery && restaurant.cutlery_ask_quantity
          ? Math.min(20, Math.max(1, Number(values.cutlery_quantity || 1)))
          : null;
      }

      // Métodos sufixados em _online indicam pagamento via gateway. Sem sufixo = offline (na entrega).
      const wantsOnlinePix = (isDelivery || isPickup) && values.payment_method === "pix_online" && onlinePixEnabled;
      const wantsOnlineCard = (isDelivery || isPickup) && values.payment_method === "credit_card_online" && onlineCardEnabled;
      // Normaliza o método para persistir no banco (remove o sufixo _online).
      const normalizedPaymentMethod = values.payment_method === "pix_online"
        ? "pix"
        : values.payment_method === "credit_card_online"
          ? "credit_card"
          : values.payment_method;

      const customerCpfDigits = values.customer_cpf?.replace(/\D/g, "") || "";
      if (wantsOnlinePix && !isValidCPF(customerCpfDigits)) {
        form.setError("customer_cpf", { message: "Informe um CPF válido para gerar o PIX online." });
        throw new Error("Informe um CPF válido para gerar o PIX online.");
      }

      // Scheduling
      if (scheduledDate) orderData.scheduled_date = scheduledDate;
      if (scheduledTime) orderData.scheduled_time = scheduledTime;

      if (isDelivery || isPickup) {
        orderData.customer_phone = values.customer_phone;
        orderData.payment_method = normalizedPaymentMethod;
        if (customerCpfDigits) orderData.customer_cpf = customerCpfDigits;
        // E-mail e data de nascimento — opcionais; aumentam o score de antifraude
        // quando o cliente escolhe pagamento online por cartão.
        if (values.customer_email) orderData.customer_email = String(values.customer_email).trim().toLowerCase();
        if (values.customer_birthdate && /^\d{2}\/\d{2}\/\d{4}$/.test(values.customer_birthdate)) {
          const [d, m, y] = String(values.customer_birthdate).split("/");
          orderData.customer_birthdate = `${y}-${m}-${d}`;
        }
        const pd = buildPaymentDetails();
        if (pd) orderData.payment_details = pd;
        if (wantsOnlinePix || wantsOnlineCard) {
          orderData.payment_status = "awaiting_payment";
          orderData.payment_gateway_provider = "pagarme";
          orderData.payment_details = {
            ...(orderData.payment_details || {}),
            checkout_type: wantsOnlinePix ? "pix" : "card",
          };
        }
        if (isDelivery) {
          orderData.delivery_address = deliveryAddress;
          orderData.delivery_street = values.delivery_street;
          orderData.delivery_number = values.delivery_number;
          orderData.delivery_complement = values.delivery_complement || null;
          orderData.delivery_neighborhood = values.delivery_neighborhood;
          orderData.delivery_cep = values.delivery_cep || null;
          orderData.delivery_city = values.delivery_city || null;
          orderData.delivery_state = values.delivery_state ? values.delivery_state.toUpperCase() : null;
        }
      } else {
        orderData.table_number = values.table_number;
      }

      const { data, error } = await supabase
        .from("orders")
        .insert(orderData)
        .select("*")
        .single();

      if (error) throw error;

      if ((isDelivery || isPickup) && values.customer_phone) {
        console.info("[WhatsApp][post_order] tentando enviar confirmação inicial", {
          orderId: data.id,
          restaurantId,
          orderType: orderData.order_type,
        });

        void (async () => {
          try {
            const { data: automations, error: automationError } = await supabase
              .from("campaign_automations")
              .select("*")
              .eq("restaurant_id", restaurantId!)
              .eq("trigger_type", "post_order")
              .eq("is_active", true)
              .limit(1);

            if (automationError) throw automationError;

            const automation = automations?.[0] ?? null;
            const { message, sourceId } = renderOrderAutomationMessage({
              triggerType: "post_order",
              order: data,
              restaurant: {
                id: restaurantId!,
                slug: restaurant?.slug,
                name: restaurant?.name,
                phone: restaurant?.phone,
                delivery_time_min: restaurant?.delivery_time_min,
                delivery_time_max: restaurant?.delivery_time_max,
                pickup_time_min: restaurant?.pickup_time_min,
                pickup_time_max: restaurant?.pickup_time_max,
              },
              automation,
            });

            const automationImage = (automation as any)?.image_url ?? null;
            const result = await invokeWhatsAppSend({
              restaurant_id: restaurantId!,
              to_phone: values.customer_phone,
              customer_name: values.customer_name,
              message: automationImage ? undefined : message,
              image_url: automationImage,
              caption: automationImage ? message : null,
              message_type: "automation",
              source_id: sourceId,
              order_id: data.id,
            });

            console.info("[WhatsApp][post_order] confirmação enviada", {
              orderId: data.id,
              providerStatus: result?.provider_status,
              automationId: sourceId,
            });
          } catch (notifyError) {
            console.error("[WhatsApp][post_order] falha ao enviar confirmação", {
              orderId: data.id,
              error: notifyError,
            });
          }
        })();
      } else if (isDelivery || isPickup) {
        console.warn("[WhatsApp][post_order] pedido sem telefone; envio ignorado", {
          orderId: data.id,
        });
      }

      // Save customer data to localStorage for future auto-fill
      try {
        const customerData: Record<string, string> = {
          customer_name: values.customer_name,
        };
        if (values.customer_phone) customerData.customer_phone = values.customer_phone;
        if (values.customer_cpf) customerData.customer_cpf = values.customer_cpf;
        if (values.customer_email) customerData.customer_email = values.customer_email;
        if (values.customer_birthdate) customerData.customer_birthdate = values.customer_birthdate;
        if (isDelivery) {
          if (values.delivery_cep) customerData.delivery_cep = values.delivery_cep;
          if (values.delivery_street) customerData.delivery_street = values.delivery_street;
          if (values.delivery_number) customerData.delivery_number = values.delivery_number;
          if (values.delivery_complement) customerData.delivery_complement = values.delivery_complement;
          if (values.delivery_neighborhood) customerData.delivery_neighborhood = values.delivery_neighborhood;
          if (values.delivery_city) customerData.delivery_city = values.delivery_city;
          if (values.delivery_state) customerData.delivery_state = values.delivery_state.toUpperCase();
        }
        localStorage.setItem(`customer_data_${restaurantId}`, JSON.stringify(customerData));
      } catch { /* ignore storage errors */ }

      if (appliedCoupon?.coupon_id) {
        await supabase.rpc("use_coupon", { _coupon_id: appliedCoupon.coupon_id });
      }

      // Mark abandoned cart as recovered
      if (values.customer_phone && restaurantId) {
        supabase.from("abandoned_carts")
          .update({ recovered: true } as any)
          .eq("restaurant_id", restaurantId)
          .eq("customer_phone", values.customer_phone)
          .eq("recovered", false)
          .then(() => {});
      }

      const customerPhone = (isDelivery || isPickup) ? values.customer_phone : null;
      if (customerPhone) {
        try {
          const { data: loyaltyResult } = await supabase.rpc("increment_loyalty", {
            _restaurant_id: restaurantId!,
            _customer_phone: customerPhone,
          });
          const lr = loyaltyResult as any;
          if (lr?.earned_reward) {
            toast.success("🎉 Parabéns! Você ganhou uma recompensa!", {
              description: `Desconto de ${lr.discount_type === "percentage" ? lr.discount_value + "%" : "R$ " + lr.discount_value} no próximo pedido!`,
            });
          }
        } catch { /* ignore */ }
      }

      // Save to localStorage for "My Orders" quick access
      try {
        const storageKey = `recent_orders_${slugOrId}`;
        const existing = JSON.parse(localStorage.getItem(storageKey) || "[]");
        const newEntry = { orderId: data.id, orderNumber: data.order_number, slugOrId, createdAt: new Date().toISOString() };
        localStorage.setItem(storageKey, JSON.stringify([newEntry, ...existing].slice(0, 10)));
      } catch { /* ignore storage errors */ }

      const shouldGoToPix = wantsOnlinePix && paymentConfig?.provider === "pagarme";
      const shouldGoToCard = wantsOnlineCard && paymentConfig?.provider === "pagarme";

      if (shouldGoToPix) {
        setGeneratingPix(true);
        // Pré-gera o QR Code antes de navegar, evitando que a tela de PIX
        // mostre estado "expirado" enquanto a Edge Function ainda está processando.
        try {
          await supabase.functions.invoke("pagarme-create-pix-payment", {
            body: { order_id: data.id },
          });
        } catch (pixError) {
          // Falha silenciosa: a página do PIX vai tentar gerar de novo.
          console.warn("[checkout] falha ao pré-gerar PIX", pixError);
        }
        clearCart();
        navigate(`/menu/${slugOrId}/${isDineIn ? "mesa" : "delivery"}/pagamento/${data.id}`);
        return;
      }

      if (shouldGoToCard) {
        setGeneratingCard(true);
        clearCart();
        navigate(`/menu/${slugOrId}/${isDineIn ? "mesa" : "delivery"}/pagamento-cartao/${data.id}`);
        return;
      }

      clearCart();
      navigate(`/menu/${slugOrId}/pedido/${data.id}`);
    } catch (err: any) {
      toast.error("Erro ao enviar pedido", { description: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MenuThemeProvider value={{ primaryColor, secondaryColor }}>
    {(generatingPix || generatingCard) && (
      <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
        <div className="bg-card border border-border rounded-xl shadow-lg p-8 max-w-sm w-full text-center space-y-4">
          <Loader2 className="h-10 w-10 animate-spin mx-auto" style={{ color: primaryColor }} />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">
              {generatingPix ? "Gerando seu PIX..." : "Preparando pagamento seguro..."}
            </h2>
            <p className="text-sm text-muted-foreground">
              {generatingPix
                ? "Estamos criando o QR Code do seu pagamento. Não feche esta janela."
                : "Carregando o checkout do cartão. Não feche esta janela."}
            </p>
          </div>
        </div>
      </div>
    )}
    <div className="animate-fade-up min-h-screen pb-28" style={{ backgroundColor: "#fafafa", "--menu-primary": primaryColor } as React.CSSProperties}>
      <div className="max-w-lg mx-auto px-4 pt-4 space-y-5">
        <CheckoutScarcityTimer restaurantId={restaurantId} />
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="shrink-0 inline-flex items-center justify-center h-10 w-10 rounded-md text-gray-700 transition-colors"
            onMouseEnter={(e) => { e.currentTarget.style.color = primaryColor; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = ""; }}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-bold">Finalizar Pedido</h1>
        </div>

        {/* Minimum order warning */}
        {belowMinimum && (
          <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p className="text-sm">
              Pedido mínimo de <strong>{fmt(minimumOrder)}</strong>. Faltam {fmt(minimumOrder - subtotal)}.
            </p>
          </div>
        )}

        {/* Order Summary - Collapsible */}
        <Collapsible open={summaryOpen} onOpenChange={setSummaryOpen}>
          <CollapsibleTrigger asChild>
            <button className="w-full flex items-center justify-between p-3 rounded-lg bg-card border border-border hover:bg-gray-50 transition-colors">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium text-sm">{items.length} {items.length === 1 ? "item" : "itens"}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm" style={{ color: primaryColor }}>{fmt(subtotal)}</span>
                <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${summaryOpen ? "rotate-180" : ""}`} />
              </div>
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-2 p-3 rounded-lg bg-card border border-border space-y-2">
              {items.map((item) => {
                const optTotal = item.options.reduce((s, o) => s + o.price, 0);
                return (
                    <div key={item.id} className="space-y-0.5">
                    <div className="flex justify-between text-sm">
                      <span>{item.quantity}x {item.name}</span>
                      <span className="font-medium">{fmt((item.price + optTotal) * item.quantity)}</span>
                    </div>
                    {item.options.length > 0 && (() => {
                      const grouped = item.options.reduce((acc, o) => {
                        if (!acc[o.groupName]) acc[o.groupName] = [];
                        acc[o.groupName].push(o);
                        return acc;
                      }, {} as Record<string, typeof item.options>);
                      return Object.entries(grouped).map(([group, opts]) => (
                        <p key={group} className="text-xs text-muted-foreground pl-4">
                          <span className="font-medium">{group}:</span>{" "}
                          {opts.map(o => o.name + (o.price > 0 ? ` (+${fmt(o.price)})` : "")).join(", ")}
                        </p>
                      ));
                    })()}
                    {item.comboItems && item.comboItems.length > 0 && (
                      <p className="text-xs pl-4" style={{ color: primaryColor, opacity: 0.8 }}>Combo: {item.comboItems.map(c => c.name).join(", ")}</p>
                    )}
                    {item.notes && (
                      <p className="text-xs text-muted-foreground italic pl-4">Obs: {item.notes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </CollapsibleContent>
        </Collapsible>

        <UpsellSuggestions menuData={menuData ? { products: menuData.products, categories: menuData.categories } : null} />

        {/* Coupon */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Ticket className="h-4 w-4" />
            Cupom de Desconto
          </div>
          {appliedCoupon ? (
            <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-600" />
                <span className="font-mono font-bold text-sm">{couponCode.toUpperCase()}</span>
                <Badge variant="secondary" className="text-xs">
                  {appliedCoupon.discount_type === "percentage" ? `${appliedCoupon.discount_value}% OFF` : `${fmt(appliedCoupon.discount_value)} OFF`}
                </Badge>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleRemoveCoupon}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Input
                placeholder="Digite o código"
                value={couponCode}
                onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponError(""); }}
                className="font-mono menu-focus-ring"
                maxLength={20}
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                disabled={couponLoading || !couponCode.trim()}
                className="inline-flex items-center justify-center h-10 px-4 rounded-md border bg-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ borderColor: primaryColor, color: primaryColor }}
                onMouseEnter={(e) => { if (!e.currentTarget.disabled) e.currentTarget.style.backgroundColor = `${primaryColor}0d`; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "#ffffff"; }}
              >
                {couponLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aplicar"}
              </button>
            </div>
          )}
          {couponError && <p className="text-sm text-destructive">{couponError}</p>}
        </div>

        {/* Delivery Zone */}
        {hasZones && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <MapPin className="h-4 w-4" />
              Zona de Entrega
            </div>
            <div className="space-y-2">
              {deliveryZones.map((zone) => (
                <label
                  key={zone.name}
                  className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                    selectedZone === zone.name ? "bg-opacity-5" : "hover:bg-gray-50"
                  }`}
                  style={selectedZone === zone.name ? { borderColor: primaryColor, backgroundColor: `${primaryColor}0d` } : undefined}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="zone"
                      checked={selectedZone === zone.name}
                      onChange={() => handleZoneChange(zone.name)}
                      style={{ accentColor: primaryColor }}
                    />
                    <div>
                      <span className="font-medium text-sm">{zone.name}</span>
                      {zone.cep_ranges && zone.cep_ranges.length > 0 && (
                        <p className="text-xs text-muted-foreground">CEPs: {zone.cep_ranges.join(", ")}</p>
                      )}
                    </div>
                  </div>
                  <span className="font-medium text-sm">
                    {zone.fee > 0 ? fmt(zone.fee) : <Badge variant="secondary" className="text-xs">Grátis</Badge>}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Scheduling */}
        {schedulingEnabled && (isDelivery || isPickup) && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <CalendarClock className="h-4 w-4" />
              Agendar Pedido (opcional)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Data</Label>
                <Input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  min={new Date().toISOString().split("T")[0]}
                  max={(() => { const d = new Date(); d.setDate(d.getDate() + (schedulingConfig?.max_advance_days || 7)); return d.toISOString().split("T")[0]; })()}
                  className="menu-focus-ring"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Horário</Label>
                <Input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="menu-focus-ring"
                  disabled={!scheduledDate}
                />
              </div>
            </div>
            {scheduledDate && (
              <button type="button" onClick={() => { setScheduledDate(""); setScheduledTime(""); }} className="text-xs text-primary hover:underline">
                Remover agendamento (receber agora)
              </button>
            )}
          </div>
        )}

        <Separator />

        {/* Form */}
        <Form {...form}>
          <form ref={formRef} onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <p className="text-sm font-medium text-foreground">
              {isDelivery ? "Dados de Entrega" : isPickup ? "Dados para Retirada" : "Dados da Mesa"}
            </p>

            {(isDelivery || isPickup) && (
              <FormField control={form.control} name="customer_phone" render={({ field }) => (
                <FormItem>
                  <FormLabel>Telefone / WhatsApp *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="(11) 99999-9999"
                      className="menu-focus-ring"
                      {...field}
                      onChange={(e) => field.onChange(maskPhone(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            )}

            <FormField control={form.control} name="customer_cpf" render={({ field }) => (
              <FormItem>
                <FormLabel>
                  CPF {isOnlinePixSelected ? "*" : <span className="text-xs text-muted-foreground font-normal">(opcional, para nota fiscal)</span>}
                </FormLabel>
                <FormControl>
                  <Input
                    placeholder="000.000.000-00"
                    className="menu-focus-ring"
                    inputMode="numeric"
                    {...field}
                    value={field.value || ""}
                    onChange={(e) => field.onChange(maskCPF(e.target.value))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            {/* Campos extras só para cartão online — reduzem recusas por antifraude */}
            {isOnlineCardSelected && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-3">
                <p className="text-xs text-amber-900">
                  Para reduzir recusas no cartão, informe seu e-mail e data de nascimento (opcional).
                </p>
                <FormField control={form.control} name="customer_email" render={({ field }) => (
                  <FormItem>
                    <FormLabel>E-mail <span className="text-xs text-muted-foreground font-normal">(opcional)</span></FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="seu@email.com"
                        className="menu-focus-ring bg-white"
                        autoComplete="email"
                        {...field}
                        value={field.value || ""}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="customer_birthdate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data de nascimento <span className="text-xs text-muted-foreground font-normal">(opcional)</span></FormLabel>
                    <FormControl>
                      <Input
                        inputMode="numeric"
                        placeholder="DD/MM/AAAA"
                        className="menu-focus-ring bg-white"
                        maxLength={10}
                        {...field}
                        value={field.value || ""}
                        onChange={(e) => {
                          const d = e.target.value.replace(/\D/g, "").slice(0, 8);
                          let v = d;
                          if (d.length > 4) v = `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
                          else if (d.length > 2) v = `${d.slice(0, 2)}/${d.slice(2)}`;
                          field.onChange(v);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                {showLowAmountCardWarning && (
                  <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-100/60 rounded p-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      Pagamentos com cartão abaixo de <strong>R$ 10,00</strong> têm chance maior de recusa pela análise de segurança.
                      Considere usar PIX para valores baixos.
                    </span>
                  </div>
                )}
              </div>
            )}

            <FormField control={form.control} name="customer_name" render={({ field }) => (
              <FormItem>
                <FormLabel>Seu nome *</FormLabel>
                <FormControl><Input placeholder="Nome completo" className="menu-focus-ring" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            {isDelivery && (
              <>
                <FormField control={form.control} name="delivery_cep" render={({ field }) => (
                  <FormItem>
                    <FormLabel>CEP</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input
                          placeholder="00000-000"
                          className="menu-focus-ring"
                          {...field}
                          onChange={(e) => field.onChange(maskCEP(e.target.value))}
                        />
                        {cepLoading && <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />}
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <FormField control={form.control} name="delivery_street" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rua *</FormLabel>
                    <FormControl><Input placeholder="Nome da rua" className="menu-focus-ring" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <div className="grid grid-cols-2 gap-3">
                  <FormField control={form.control} name="delivery_number" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número *</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Nº" className="menu-focus-ring"
                          {...field}
                          ref={(el) => {
                            field.ref(el);
                            (numberInputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="delivery_complement" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Complemento</FormLabel>
                      <FormControl><Input placeholder="Apto, bloco..." className="menu-focus-ring" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>

                <FormField control={form.control} name="delivery_neighborhood" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bairro *</FormLabel>
                    <FormControl><Input placeholder="Bairro" className="menu-focus-ring" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <div className="grid grid-cols-3 gap-3">
                  <FormField control={form.control} name="delivery_city" render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Cidade{selectedPayment === "credit_card_online" ? " *" : ""}</FormLabel>
                      <FormControl><Input placeholder="Cidade" className="menu-focus-ring" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="delivery_state" render={({ field }) => (
                    <FormItem>
                      <FormLabel>UF{selectedPayment === "credit_card_online" ? " *" : ""}</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="UF"
                          maxLength={2}
                          className="menu-focus-ring uppercase"
                          {...field}
                          onChange={(e) => field.onChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </>
            )}

            {isDineIn && (
              <FormField control={form.control} name="table_number" render={({ field }) => (
                <FormItem>
                  <FormLabel>Número da mesa *</FormLabel>
                  <FormControl><Input placeholder="Ex: 5" className="menu-focus-ring" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            )}

            {(isDelivery || isPickup) && (
              <>
                <Separator />
                <FormField control={form.control} name="payment_method" render={({ field }) => {
                  const renderOption = ({ value, label }: { value: string; label: string }) => (
                    <label
                      key={value}
                      htmlFor={`pay-${value}`}
                      className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                        field.value === value ? "" : "hover:bg-gray-50"
                      }`}
                      style={field.value === value ? { borderColor: primaryColor, backgroundColor: `${primaryColor}0d` } : undefined}
                    >
                      <RadioGroupItem value={value} id={`pay-${value}`} className="sr-only" />
                      <span className="text-muted-foreground">{paymentIcons[value] || <Wallet className="h-4 w-4" />}</span>
                      <span className="block text-sm font-medium leading-tight">{label}</span>
                    </label>
                  );
                  return (
                    <FormItem>
                      <FormLabel>Forma de pagamento *</FormLabel>
                      <FormControl>
                        <RadioGroup onValueChange={field.onChange} value={field.value} className="space-y-4">
                          {onlinePayments.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-sm font-semibold text-foreground">Pague agora pelo aplicativo</p>
                              <div className="grid grid-cols-2 gap-2">
                                {onlinePayments.map(renderOption)}
                              </div>
                            </div>
                          )}
                          {offlinePayments.length > 0 && (
                            <div className="space-y-2">
                              <p className="text-sm font-semibold text-foreground">Pague na entrega</p>
                              <div className="grid grid-cols-2 gap-2">
                                {offlinePayments.map(renderOption)}
                              </div>
                            </div>
                          )}
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  );
                }} />

                {isCashSelected && (
                  <FormField control={form.control} name="change_for" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Troco para quanto? <span className="text-xs text-muted-foreground font-normal">(opcional)</span></FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          inputMode="decimal"
                          placeholder={`Ex: ${fmt(Math.ceil(totalAmount / 10) * 10)}`}
                          className="menu-focus-ring"
                          {...field}
                          value={field.value || ""}
                        />
                      </FormControl>
                      {(() => {
                        const raw = (field.value || "").toString().replace(/[^\d,.-]/g, "").replace(",", ".");
                        const v = parseFloat(raw);
                        if (!raw || isNaN(v) || v <= 0) {
                          return <p className="text-xs text-muted-foreground">Deixe vazio se não precisar de troco.</p>;
                        }
                        if (v < totalAmount) {
                          return <p className="text-xs text-destructive">Valor menor que o total ({fmt(totalAmount)}).</p>;
                        }
                        const change = v - totalAmount;
                        return <p className="text-xs text-emerald-600">Troco a devolver: <strong>{fmt(change)}</strong></p>;
                      })()}
                      <FormMessage />
                    </FormItem>
                  )} />
                )}

                {isOtherSelected && (
                  <FormField control={form.control} name="payment_other_note" render={({ field }) => {
                    const customLabel = restaurant?.custom_payment_method?.trim();
                    return (
                      <FormItem>
                        <FormLabel>
                          {customLabel ? `Como você vai pagar com ${customLabel}? *` : "Descreva como vai pagar *"}
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            rows={2}
                            maxLength={200}
                            placeholder={customLabel ? `Ex: vou pagar com ${customLabel} na entrega` : "Ex: ticket alimentação, vale-refeição, transferência..."}
                            className="menu-focus-ring"
                            {...field}
                            value={field.value || ""}
                          />
                        </FormControl>
                        <p className="text-xs text-muted-foreground">
                          Essa informação ajuda o restaurante a se preparar e evita ligações.
                        </p>
                        <FormMessage />
                      </FormItem>
                    );
                  }} />
                )}
              </>
            )}

            {/* Talheres — só em delivery/pickup e se o restaurante ativou */}
            {(isDelivery || isPickup) && (restaurant as any)?.cutlery_enabled && (
              <FormField
                control={form.control}
                name="cutlery_requested"
                render={({ field }) => {
                  const askQty = (restaurant as any)?.cutlery_ask_quantity !== false;
                  const wantsCutlery = field.value === "yes";
                  const qty = Number(form.watch("cutlery_quantity") || 1);
                  const setQty = (n: number) => form.setValue("cutlery_quantity", Math.min(20, Math.max(1, n)));
                  return (
                    <FormItem className="rounded-lg border border-border bg-card p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <UtensilsCrossed className="h-4 w-4" style={{ color: primaryColor }} />
                        <FormLabel className="m-0">Vai precisar de talheres?</FormLabel>
                      </div>
                      <FormControl>
                        <RadioGroup
                          value={field.value || ""}
                          onValueChange={field.onChange}
                          className="grid grid-cols-2 gap-2"
                        >
                          <Label
                            htmlFor="cutlery-yes"
                            className={`flex items-center gap-2 rounded-md border px-3 py-2.5 cursor-pointer text-sm transition-colors ${
                              field.value === "yes" ? "border-2" : "border-border hover:bg-muted/40"
                            }`}
                            style={field.value === "yes" ? { borderColor: primaryColor, backgroundColor: `${primaryColor}10` } : undefined}
                          >
                            <RadioGroupItem id="cutlery-yes" value="yes" />
                            Sim, preciso
                          </Label>
                          <Label
                            htmlFor="cutlery-no"
                            className={`flex items-center gap-2 rounded-md border px-3 py-2.5 cursor-pointer text-sm transition-colors ${
                              field.value === "no" ? "border-2" : "border-border hover:bg-muted/40"
                            }`}
                            style={field.value === "no" ? { borderColor: primaryColor, backgroundColor: `${primaryColor}10` } : undefined}
                          >
                            <RadioGroupItem id="cutlery-no" value="no" />
                            Não, obrigado
                          </Label>
                        </RadioGroup>
                      </FormControl>
                      {wantsCutlery && askQty && (
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <span className="text-sm text-muted-foreground">Quantos kits de talher?</span>
                          <div className="flex items-center gap-1 bg-muted/40 rounded-full px-1 py-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-full"
                              onClick={() => setQty(qty - 1)}
                              disabled={qty <= 1}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </Button>
                            <span className="text-sm font-semibold w-6 text-center tabular-nums">{qty}</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-full"
                              onClick={() => setQty(qty + 1)}
                              disabled={qty >= 20}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Ajuda o restaurante a preparar seu pedido sem desperdício.
                      </p>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            )}

            <FormField control={form.control} name="notes" render={({ field }) => (
              <FormItem>
                <FormLabel>Observações</FormLabel>
                <FormControl><Textarea placeholder="Alguma observação para o pedido?" rows={2} className="menu-focus-ring" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          </form>
        </Form>
      </div>

      {/* Sticky bottom bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border p-4 shadow-[0_-4px_20px_-4px_hsl(var(--foreground)/0.08)]">
        <div className="max-w-lg mx-auto">
          {/* Totals summary */}
          <div className="space-y-1 mb-3 text-sm">
            {discount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Desconto</span>
                <span>-{fmt(discount)}</span>
              </div>
            )}
            {isDelivery && deliveryFee > 0 && (
              <div className="flex justify-between text-muted-foreground">
                <span>Taxa de entrega</span>
                <span>{fmt(deliveryFee)}</span>
              </div>
            )}
          </div>
          <Button
            type="button"
            className="w-full h-12 text-base font-semibold text-white border-0"
            style={{ backgroundColor: primaryColor }}
            size="lg"
            disabled={submitting || belowMinimum}
            onClick={() => formRef.current?.requestSubmit()}
            onMouseEnter={(e) => { e.currentTarget.style.filter = "brightness(0.9)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.filter = ""; }}
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
            ) : null}
            {belowMinimum
              ? `Pedido mínimo: ${fmt(minimumOrder)}`
              : (
                <span className="flex items-center justify-between w-full">
                  <span>Confirmar Pedido</span>
                  <span>{fmt(totalAmount)}</span>
                </span>
              )
            }
          </Button>
        </div>
      </div>
    </div>

    </MenuThemeProvider>
  );
}
