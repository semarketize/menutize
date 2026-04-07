import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Loader2, ArrowLeft, Ticket, Check, X, MapPin, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { maskPhone, maskCEP } from "@/lib/masks";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const deliverySchema = z.object({
  customer_name: z.string().trim().min(1, "Nome obrigatório").max(100),
  customer_phone: z.string().trim().min(8, "Telefone inválido").max(20),
  delivery_address: z.string().trim().min(5, "Endereço obrigatório").max(300),
  delivery_cep: z.string().trim().max(10).optional(),
  payment_method: z.enum(["pix", "credit_card", "debit_card", "cash", "other"]),
  notes: z.string().max(500).optional(),
});

const pickupSchema = z.object({
  customer_name: z.string().trim().min(1, "Nome obrigatório").max(100),
  customer_phone: z.string().trim().min(8, "Telefone inválido").max(20),
  payment_method: z.enum(["pix", "credit_card", "debit_card", "cash", "other"]),
  notes: z.string().max(500).optional(),
});

const dineInSchema = z.object({
  customer_name: z.string().trim().min(1, "Nome obrigatório").max(100),
  table_number: z.string().trim().min(1, "Mesa obrigatória").max(10),
  notes: z.string().max(500).optional(),
});

const paymentLabels: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão de Crédito",
  debit_card: "Cartão de Débito",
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
  const { toast } = useToast();
  const { items, subtotal, orderType, tableNumber, clearCart, restaurantId } = useCart();
  const [submitting, setSubmitting] = useState(false);

  // Coupon state
  const [couponCode, setCouponCode] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    coupon_id: string;
    discount: number;
    discount_type: string;
    discount_value: number;
  } | null>(null);
  const [couponError, setCouponError] = useState("");

  // Delivery fee state
  const [deliveryFee, setDeliveryFee] = useState<number>(0);
  const [selectedZone, setSelectedZone] = useState<string>("");

  const tableFromUrl = tableNumber || "";
  const isDelivery = orderType === "delivery";
  const isPickup = orderType === "pickup";
  const isDineIn = orderType === "dine_in";
  const schema = isDelivery ? deliverySchema : isDineIn ? dineInSchema : pickupSchema;

  // Fetch restaurant for delivery zones, payment methods, and minimum order
  const { data: restaurant } = useQuery({
    queryKey: ["checkout-restaurant", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("delivery_zones, payment_methods, custom_payment_method, minimum_order_value")
        .eq("id", restaurantId!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!restaurantId,
  });

  const deliveryZones = ((restaurant?.delivery_zones as any[]) || []) as DeliveryZone[];
  const hasZones = isDelivery && deliveryZones.length > 0;

  // Filter payment methods based on restaurant config
  const restaurantPaymentMethods = (restaurant?.payment_methods as string[] | null) || Object.keys(paymentLabels);
  const availablePayments = restaurantPaymentMethods.map((method) => ({
    value: method,
    label: method === "other" && restaurant?.custom_payment_method
      ? restaurant.custom_payment_method
      : paymentLabels[method] || method,
  }));

  // Minimum order validation
  const minimumOrder = restaurant?.minimum_order_value || 0;
  const belowMinimum = isDelivery && minimumOrder > 0 && subtotal < minimumOrder;

  const discount = appliedCoupon?.discount || 0;
  const totalAmount = Math.max(0, subtotal - discount + (isDelivery ? deliveryFee : 0));

  const form = useForm<any>({
    resolver: zodResolver(schema),
    defaultValues: isDelivery
      ? { customer_name: "", customer_phone: "", delivery_address: "", delivery_cep: "", payment_method: availablePayments[0]?.value || "pix", notes: "" }
      : isPickup
        ? { customer_name: "", customer_phone: "", payment_method: availablePayments[0]?.value || "pix", notes: "" }
        : { customer_name: "", table_number: tableFromUrl, notes: "" },
  });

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
    } catch (err: any) {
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

  if (items.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="py-10 text-center space-y-4">
            <p className="text-muted-foreground">Seu carrinho está vazio.</p>
            <Button variant="outline" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-4 w-4 mr-2" /> Voltar ao cardápio
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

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

      if (isDelivery) {
        orderData.customer_phone = values.customer_phone;
        orderData.delivery_address = values.delivery_address;
        orderData.delivery_cep = values.delivery_cep || null;
        orderData.payment_method = values.payment_method;
      } else if (isPickup) {
        orderData.customer_phone = values.customer_phone;
        orderData.payment_method = values.payment_method;
      } else {
        orderData.table_number = values.table_number;
      }

      const { data, error } = await supabase
        .from("orders")
        .insert(orderData)
        .select("id, order_number")
        .single();

      if (error) throw error;

      // Increment coupon usage
      if (appliedCoupon?.coupon_id) {
        await supabase.rpc("use_coupon", { _coupon_id: appliedCoupon.coupon_id });
      }

      // Increment loyalty if customer has phone
      const customerPhone = isDelivery ? values.customer_phone : null;
      if (customerPhone) {
        try {
          const { data: loyaltyResult } = await supabase.rpc("increment_loyalty", {
            _restaurant_id: restaurantId!,
            _customer_phone: customerPhone,
          });
          const lr = loyaltyResult as any;
          if (lr?.earned_reward) {
            toast({
              title: "🎉 Parabéns! Você ganhou uma recompensa!",
              description: `Desconto de ${lr.discount_type === "percentage" ? lr.discount_value + "%" : "R$ " + lr.discount_value} no próximo pedido!`,
            });
          }
        } catch {}
      }

      clearCart();
      navigate(`/menu/${slugOrId}/pedido/${data.id}`);
    } catch (err: any) {
      toast({ title: "Erro ao enviar pedido", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-lg mx-auto space-y-4">
        <Button variant="ghost" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
        </Button>

        <h1 className="text-2xl font-bold">Finalizar Pedido</h1>

        {/* Minimum order warning */}
        {belowMinimum && (
          <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p className="text-sm">
              Pedido mínimo de <strong>{fmt(minimumOrder)}</strong>. Faltam {fmt(minimumOrder - subtotal)}.
            </p>
          </div>
        )}

        {/* Order Summary */}
        <Card>
          <CardHeader><CardTitle className="text-base">Resumo</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {items.map((item) => {
              const optTotal = item.options.reduce((s, o) => s + o.price, 0);
              return (
                <div key={item.id} className="space-y-0.5">
                  <div className="flex justify-between text-sm">
                    <span>{item.quantity}x {item.name}
                      {item.options.length > 0 && <span className="text-muted-foreground"> ({item.options.map(o => o.name).join(", ")})</span>}
                    </span>
                    <span className="font-medium">{fmt((item.price + optTotal) * item.quantity)}</span>
                  </div>
                  {item.comboItems && item.comboItems.length > 0 && (
                    <p className="text-xs text-orange-600 pl-4">Combo: {item.comboItems.map(c => c.name).join(", ")}</p>
                  )}
                  {item.notes && (
                    <p className="text-xs text-muted-foreground italic pl-4">Obs: {item.notes}</p>
                  )}
                </div>
              );
            })}
            <Separator />
            <div className="flex justify-between text-sm">
              <span>Subtotal</span>
              <span>{fmt(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-sm text-emerald-600">
                <span>Desconto (cupom)</span>
                <span>-{fmt(discount)}</span>
              </div>
            )}
            {deliveryFee > 0 && (
              <div className="flex justify-between text-sm">
                <span>Taxa de entrega</span>
                <span>{fmt(deliveryFee)}</span>
              </div>
            )}
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span className="text-primary">{fmt(totalAmount)}</span>
            </div>
          </CardContent>
        </Card>

        {/* Coupon */}
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Ticket className="h-4 w-4" /> Cupom de Desconto</CardTitle></CardHeader>
          <CardContent>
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
                  className="font-mono"
                  maxLength={20}
                />
                <Button variant="outline" onClick={handleApplyCoupon} disabled={couponLoading || !couponCode.trim()}>
                  {couponLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aplicar"}
                </Button>
              </div>
            )}
            {couponError && <p className="text-sm text-destructive mt-2">{couponError}</p>}
          </CardContent>
        </Card>

        {/* Delivery Zone Selector */}
        {hasZones && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><MapPin className="h-4 w-4" /> Zona de Entrega</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {deliveryZones.map((zone) => (
                <label
                  key={zone.name}
                  className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors ${
                    selectedZone === zone.name ? "border-primary bg-primary/5" : "hover:bg-accent/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="zone"
                      checked={selectedZone === zone.name}
                      onChange={() => handleZoneChange(zone.name)}
                      className="accent-primary"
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
            </CardContent>
          </Card>
        )}

        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {isDelivery ? "Dados de Entrega" : isPickup ? "Dados para Retirada" : "Dados da Mesa"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="customer_name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Seu nome *</FormLabel>
                    <FormControl><Input placeholder="Nome completo" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                {(isDelivery || isPickup) && (
                  <FormField control={form.control} name="customer_phone" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Telefone / WhatsApp *</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="(11) 99999-9999"
                          {...field}
                          onChange={(e) => field.onChange(maskPhone(e.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}

                {isDelivery && (
                  <>
                    <FormField control={form.control} name="delivery_address" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Endereço completo *</FormLabel>
                        <FormControl><Input placeholder="Rua, número, complemento, bairro" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="delivery_cep" render={({ field }) => (
                      <FormItem>
                        <FormLabel>CEP</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="00000-000"
                            {...field}
                            onChange={(e) => field.onChange(maskCEP(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </>
                )}

                {(isDelivery || isPickup) && (
                  <FormField control={form.control} name="payment_method" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Forma de pagamento *</FormLabel>
                      <FormControl>
                        <RadioGroup onValueChange={field.onChange} value={field.value} className="space-y-2">
                          {availablePayments.map(({ value, label }) => (
                            <div key={value} className="flex items-center gap-2">
                              <RadioGroupItem value={value} id={`pay-${value}`} />
                              <Label htmlFor={`pay-${value}`} className="font-normal cursor-pointer">{label}</Label>
                            </div>
                          ))}
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}

                {isDineIn && (
                  <FormField control={form.control} name="table_number" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número da mesa *</FormLabel>
                      <FormControl><Input placeholder="Ex: 5" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  )} />
                )}

                <FormField control={form.control} name="notes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Observações</FormLabel>
                    <FormControl><Textarea placeholder="Alguma observação para o pedido?" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <Button type="submit" className="w-full" size="lg" disabled={submitting || belowMinimum}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  {belowMinimum ? `Pedido mínimo: ${fmt(minimumOrder)}` : "Enviar Pedido"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
