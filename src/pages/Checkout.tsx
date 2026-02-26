import { useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { Loader2, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const deliverySchema = z.object({
  customer_name: z.string().trim().min(1, "Nome obrigatório").max(100),
  customer_phone: z.string().trim().min(8, "Telefone inválido").max(20),
  delivery_address: z.string().trim().min(5, "Endereço obrigatório").max(300),
  delivery_cep: z.string().trim().max(10).optional(),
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

export default function Checkout() {
  const { restaurantId } = useParams<{ restaurantId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { items, subtotal, orderType, tableNumber, clearCart } = useCart();
  const [submitting, setSubmitting] = useState(false);

  const tableFromUrl = searchParams.get("mesa") || tableNumber || "";
  const isDelivery = orderType === "delivery";
  const schema = isDelivery ? deliverySchema : dineInSchema;

  const form = useForm<any>({
    resolver: zodResolver(schema),
    defaultValues: isDelivery
      ? { customer_name: "", customer_phone: "", delivery_address: "", delivery_cep: "", payment_method: "pix", notes: "" }
      : { customer_name: "", table_number: tableFromUrl, notes: "" },
  });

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
    setSubmitting(true);
    try {
      const orderItems = items.map((i) => ({
        productId: i.productId,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
        options: i.options,
      }));

      const orderData: any = {
        restaurant_id: restaurantId!,
        order_type: orderType === "delivery" ? "delivery" : "dine_in",
        items: orderItems,
        subtotal,
        total_amount: subtotal,
        customer_name: values.customer_name,
        notes: values.notes || null,
        status: "pending",
      };

      if (isDelivery) {
        orderData.customer_phone = values.customer_phone;
        orderData.delivery_address = values.delivery_address;
        orderData.delivery_cep = values.delivery_cep || null;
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

      clearCart();
      navigate(`/menu/${restaurantId}/pedido/${data.id}`);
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

        {/* Order Summary */}
        <Card>
          <CardHeader><CardTitle className="text-base">Resumo</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {items.map((item) => {
              const optTotal = item.options.reduce((s, o) => s + o.price, 0);
              return (
                <div key={item.id} className="flex justify-between text-sm">
                  <span>{item.quantity}x {item.name}
                    {item.options.length > 0 && <span className="text-muted-foreground"> ({item.options.map(o => o.name).join(", ")})</span>}
                  </span>
                  <span className="font-medium">{fmt((item.price + optTotal) * item.quantity)}</span>
                </div>
              );
            })}
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span className="text-primary">{fmt(subtotal)}</span>
            </div>
          </CardContent>
        </Card>

        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{isDelivery ? "Dados de Entrega" : "Dados da Mesa"}</CardTitle>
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

                {isDelivery ? (
                  <>
                    <FormField control={form.control} name="customer_phone" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Telefone / WhatsApp *</FormLabel>
                        <FormControl><Input placeholder="(11) 99999-9999" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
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
                        <FormControl><Input placeholder="00000-000" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="payment_method" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Forma de pagamento *</FormLabel>
                        <FormControl>
                          <RadioGroup onValueChange={field.onChange} value={field.value} className="space-y-2">
                            {Object.entries(paymentLabels).map(([val, label]) => (
                              <div key={val} className="flex items-center gap-2">
                                <RadioGroupItem value={val} id={`pay-${val}`} />
                                <Label htmlFor={`pay-${val}`} className="font-normal cursor-pointer">{label}</Label>
                              </div>
                            ))}
                          </RadioGroup>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </>
                ) : (
                  <FormField control={form.control} name="table_number" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Número da mesa *</FormLabel>
                      <FormControl><Input placeholder="Ex: 5" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                )}

                <FormField control={form.control} name="notes" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Observações</FormLabel>
                    <FormControl><Textarea placeholder="Alguma observação para o pedido?" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Enviar Pedido
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
