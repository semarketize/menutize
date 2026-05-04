import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageUpload } from "@/components/ImageUpload";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Loader2, Save, Store, MapPin, CreditCard, Settings, Megaphone, CalendarClock, Palette, Gift, Printer, Sparkles, Globe, Images, Plug } from "lucide-react";
import { QrCode as QrCodeIcon } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/admin/PageHeader";
import { maskPhone, maskCNPJ } from "@/lib/masks";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WorkingHoursEditor } from "@/components/admin/WorkingHoursEditor";
import { RestaurantStatusControl } from "@/components/admin/RestaurantStatusControl";
import { DeliveryZonesEditor, type DeliveryZone } from "@/components/admin/DeliveryZonesEditor";
import { PrinterSettings } from "@/components/admin/PrinterSettings";
import { MenuBannersTab } from "@/components/admin/MenuBannersTab";
import type { WorkingHourSlot } from "@/lib/restaurant-hours";
import { PaymentSettingsPanel } from "@/components/admin/PaymentSettingsPanel";
import { lazy, Suspense } from "react";
import { KitchenAccessSettings } from "@/components/admin/KitchenAccessSettings";
import { IntegrationsMarketizeCard } from "@/components/admin/IntegrationsMarketizeCard";

// Carregamento sob demanda para não pesar o bundle de Configurações
const TableQRCodesPanel = lazy(() => import("./TableQRCodes"));
const WhatsAppConnectionPanel = lazy(() =>
  import("@/components/admin/whatsapp/WhatsAppConnectionPanel").then((m) => ({
    default: m.WhatsAppConnectionPanel,
  })),
);
const WhatsAppAutomaticMessages = lazy(() =>
  import("@/components/admin/whatsapp/WhatsAppAutomaticMessages").then((m) => ({
    default: m.WhatsAppAutomaticMessages,
  })),
);

const paymentOptions = [
  { value: "pix", label: "PIX" },
  { value: "credit_card", label: "Cartão de Crédito" },
  { value: "debit_card", label: "Cartão de Débito" },
  { value: "cash", label: "Dinheiro" },
  { value: "other", label: "Outro" },
] as const;

const deliveryModeOptions = [
  { value: "delivery", label: "Apenas Delivery" },
  { value: "pickup", label: "Apenas Retirada" },
  { value: "dine_in", label: "Apenas Mesa" },
  { value: "both", label: "Delivery + Retirada" },
  { value: "delivery_pickup", label: "Delivery + Retirada" },
  { value: "pickup_dine_in", label: "Retirada + Mesa" },
  { value: "all", label: "Todos" },
] as const;

const schema = z.object({
  name: z.string().min(1, "Nome obrigatório"),
  description: z.string().optional(),
  cnpj: z.string().optional(),
  phone: z.string().min(1, "Telefone obrigatório"),
  address: z.string().optional(),
  logo_url: z.string().nullable().optional(),
  banner_url: z.string().nullable().optional(),
  payment_methods: z.array(z.enum(["pix", "credit_card", "debit_card", "cash", "other"])).optional(),
  custom_payment_method: z.string().optional(),
  delivery_mode: z.enum(["delivery", "pickup", "dine_in", "both", "delivery_pickup", "pickup_dine_in", "all"]).optional(),
  minimum_order_value: z.coerce.number().min(0).optional(),
  delivery_time_min: z.coerce.number().min(0).optional(),
  delivery_time_max: z.coerce.number().min(0).optional(),
  pickup_time_min: z.coerce.number().min(0).optional(),
  pickup_time_max: z.coerce.number().min(0).optional(),
  total_tables: z.coerce.number().min(0).optional(),
  waiter_access_enabled: z.boolean().optional(),
  waiter_access_code: z.string().optional(),
  
  facebook_pixel_id: z.string().optional(),
  gtm_id: z.string().optional(),
  theme_primary_color: z.string().optional(),
  theme_secondary_color: z.string().optional(),
  theme_bg_color: z.string().optional(),
  sale_badge_use_secondary_color: z.boolean().optional(),
  loyalty_enabled: z.boolean().optional(),
  loyalty_orders_required: z.coerce.number().min(2).optional(),
  loyalty_discount_type: z.enum(["percentage", "fixed"]).optional(),
  loyalty_discount_value: z.coerce.number().min(0).optional(),
  cutlery_enabled: z.boolean().optional(),
  cutlery_ask_quantity: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

function RestaurantSkeleton() {
  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader title="Configurações" description="Gerencie as informações do seu restaurante">
        <Skeleton className="h-10 w-28 rounded-md" />
      </PageHeader>

      <div className="space-y-6">
        <div className="flex flex-wrap gap-2 rounded-md border border-border bg-card p-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-28 rounded-md" />
          ))}
        </div>

        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-40 rounded-md" />
            <Skeleton className="h-4 w-64 rounded-md" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full rounded-md" />
            <Skeleton className="h-24 w-full rounded-md" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Skeleton className="h-10 w-full rounded-md" />
              <Skeleton className="h-10 w-full rounded-md" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-28 rounded-md" />
            <Skeleton className="h-4 w-52 rounded-md" />
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Skeleton className="aspect-square w-full rounded-md" />
            <Skeleton className="aspect-[16/9] w-full rounded-md" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function Restaurant() {
  const { restaurant, isLoading, isSaving, saveRestaurant } = useRestaurant();
  const [workingHours, setWorkingHours] = useState<WorkingHourSlot[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [schedulingEnabled, setSchedulingEnabled] = useState(false);
  const [schedulingMaxDays, setSchedulingMaxDays] = useState(7);
  const [schedulingMinHours, setSchedulingMinHours] = useState(2);
  const [paymentSubTab, setPaymentSubTab] = useState<string>(() => {
    if (typeof window === "undefined") return "offline";
    return localStorage.getItem("admin:payment-subtab") || "offline";
  });
  useEffect(() => {
    try { localStorage.setItem("admin:payment-subtab", paymentSubTab); } catch { /* ignore */ }
  }, [paymentSubTab]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      description: "",
      cnpj: "",
      phone: "",
      address: "",
      logo_url: null,
      banner_url: null,
      payment_methods: ["pix", "cash"],
      custom_payment_method: "",
      delivery_mode: "both",
      minimum_order_value: 0,
      delivery_time_min: 30,
      delivery_time_max: 60,
      pickup_time_min: 15,
      pickup_time_max: 30,
      total_tables: 10,
      waiter_access_enabled: true,
      waiter_access_code: "",
      
      facebook_pixel_id: "",
      gtm_id: "",
      theme_primary_color: "#ea580c",
      theme_secondary_color: "#fb923c",
      theme_bg_color: "#fff7ed",
      sale_badge_use_secondary_color: false,
      loyalty_enabled: false,
      loyalty_orders_required: 10,
      loyalty_discount_type: "percentage" as const,
      loyalty_discount_value: 10,
      cutlery_enabled: true,
      cutlery_ask_quantity: true,
    },
  });

  useEffect(() => {
    if (restaurant) {
      form.reset({
        name: restaurant.name || "",
        description: restaurant.description || "",
        cnpj: restaurant.cnpj || "",
        phone: restaurant.phone || "",
        address: restaurant.address || "",
        logo_url: restaurant.logo_url,
        banner_url: restaurant.banner_url,
        payment_methods: (restaurant.payment_methods as FormValues["payment_methods"]) || ["pix", "cash"],
        custom_payment_method: restaurant.custom_payment_method || "",
        delivery_mode: (restaurant.delivery_mode as FormValues["delivery_mode"]) || "both",
        minimum_order_value: restaurant.minimum_order_value || 0,
        delivery_time_min: restaurant.delivery_time_min || 30,
        delivery_time_max: restaurant.delivery_time_max || 60,
        pickup_time_min: restaurant.pickup_time_min || 15,
        pickup_time_max: restaurant.pickup_time_max || 30,
        total_tables: restaurant.total_tables || 10,
        waiter_access_enabled: restaurant.waiter_access_enabled ?? true,
        waiter_access_code: restaurant.waiter_access_code || "",
        
        facebook_pixel_id: restaurant.facebook_pixel_id || "",
        gtm_id: restaurant.gtm_id || "",
        theme_primary_color: (restaurant as any).theme_primary_color || "#ea580c",
        theme_secondary_color: (restaurant as any).theme_secondary_color || "#fb923c",
        theme_bg_color: (restaurant as any).theme_bg_color || "#fff7ed",
        sale_badge_use_secondary_color: !!(restaurant as any).sale_badge_use_secondary_color,
        loyalty_enabled: (restaurant as any).loyalty_enabled || false,
        loyalty_orders_required: (restaurant as any).loyalty_orders_required || 10,
        loyalty_discount_type: (restaurant as any).loyalty_discount_type || "percentage",
        loyalty_discount_value: (restaurant as any).loyalty_discount_value || 10,
        cutlery_enabled: (restaurant as any).cutlery_enabled ?? true,
        cutlery_ask_quantity: (restaurant as any).cutlery_ask_quantity ?? true,
      });
      setWorkingHours((restaurant.working_hours as unknown as WorkingHourSlot[]) || []);
      setDeliveryZones((restaurant.delivery_zones as unknown as DeliveryZone[]) || []);
      const sc = (restaurant as any).scheduling_config as any;
      if (sc) {
        setSchedulingEnabled(sc.enabled ?? false);
        setSchedulingMaxDays(sc.max_advance_days ?? 7);
        setSchedulingMinHours(sc.min_advance_hours ?? 2);
      }
    }
  }, [restaurant]);

  const onSubmit = async (values: FormValues) => {
    await saveRestaurant({
      name: values.name,
      phone: values.phone,
      description: values.description || null,
      cnpj: values.cnpj || null,
      address: values.address || null,
      logo_url: values.logo_url || null,
      banner_url: values.banner_url || null,
      payment_methods: values.payment_methods || [],
      custom_payment_method: values.custom_payment_method || null,
      delivery_mode: values.delivery_mode || "both",
      minimum_order_value: values.minimum_order_value || 0,
      delivery_time_min: values.delivery_time_min || 30,
      delivery_time_max: values.delivery_time_max || 60,
      pickup_time_min: values.pickup_time_min || 15,
      pickup_time_max: values.pickup_time_max || 30,
      total_tables: values.total_tables || 10,
      waiter_access_enabled: values.waiter_access_enabled ?? true,
      waiter_access_code: values.waiter_access_code || null,
      
      facebook_pixel_id: values.facebook_pixel_id || null,
      gtm_id: values.gtm_id || null,
      working_hours: workingHours as unknown as any,
      delivery_zones: deliveryZones as unknown as any,
      theme_primary_color: values.theme_primary_color || "#ea580c",
      theme_secondary_color: values.theme_secondary_color || "#fb923c",
      theme_bg_color: values.theme_bg_color || "#fff7ed",
      sale_badge_use_secondary_color: values.sale_badge_use_secondary_color ?? false,
      loyalty_enabled: values.loyalty_enabled || false,
      loyalty_orders_required: values.loyalty_orders_required || 10,
      loyalty_discount_type: values.loyalty_discount_type || "percentage",
      loyalty_discount_value: values.loyalty_discount_value || 10,
      cutlery_enabled: values.cutlery_enabled ?? true,
      cutlery_ask_quantity: values.cutlery_ask_quantity ?? true,
      scheduling_config: {
        enabled: schedulingEnabled,
        min_advance_hours: schedulingMinHours,
        max_advance_days: schedulingMaxDays,
        slot_interval_minutes: 30,
      },
    } as any);
  };

  if (isLoading) {
    return <RestaurantSkeleton />;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader title="Configurações" description="Gerencie as informações do seu restaurante">
        <Button onClick={form.handleSubmit(onSubmit)} disabled={isSaving}>
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
          Salvar
        </Button>
      </PageHeader>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Tabs defaultValue="general" className="w-full">
            <TabsList className="w-full flex overflow-x-auto gap-1 justify-start">
              <TabsTrigger value="general" className="gap-1.5 shrink-0"><Store className="h-4 w-4" /> Geral</TabsTrigger>
              <TabsTrigger value="location" className="gap-1.5 shrink-0"><MapPin className="h-4 w-4" /> Local</TabsTrigger>
              <TabsTrigger value="payment" className="gap-1.5 shrink-0"><CreditCard className="h-4 w-4" /> Pagamento</TabsTrigger>
              <TabsTrigger value="operations" className="gap-1.5 shrink-0"><Settings className="h-4 w-4" /> Informações</TabsTrigger>
              <TabsTrigger value="hours" className="gap-1.5 shrink-0"><CalendarClock className="h-4 w-4" /> Horários</TabsTrigger>
              <TabsTrigger value="theme" className="gap-1.5 shrink-0"><Palette className="h-4 w-4" /> Tema</TabsTrigger>
              <TabsTrigger value="loyalty" className="gap-1.5 shrink-0"><Gift className="h-4 w-4" /> Fidelidade</TabsTrigger>
              <TabsTrigger value="printer" className="gap-1.5 shrink-0"><Printer className="h-4 w-4" /> Impressora</TabsTrigger>
              <TabsTrigger value="integrations" className="gap-1.5 shrink-0"><Megaphone className="h-4 w-4" /> Marketing</TabsTrigger>
              <TabsTrigger value="apps" className="gap-1.5 shrink-0"><Plug className="h-4 w-4" /> Integrações</TabsTrigger>
              <TabsTrigger value="banners" className="gap-1.5 shrink-0"><Images className="h-4 w-4" /> Banners</TabsTrigger>
              <TabsTrigger value="tables" className="gap-1.5 shrink-0"><QrCodeIcon className="h-4 w-4" /> Mesas & QR</TabsTrigger>
              <TabsTrigger value="whatsapp" className="gap-1.5 shrink-0"><WhatsAppIcon className="h-4 w-4" /> WhatsApp</TabsTrigger>
              <TabsTrigger value="domain" className="gap-1.5 shrink-0"><Globe className="h-4 w-4" /> Domínio</TabsTrigger>
            </TabsList>

            {/* GENERAL TAB */}
            <TabsContent value="general" className="space-y-6 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Dados Básicos</CardTitle>
                  <CardDescription>Informações do seu estabelecimento</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome do Restaurante *</FormLabel>
                      <FormControl><Input placeholder="Meu Restaurante" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="description" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descrição</FormLabel>
                      <FormControl><Textarea placeholder="Descreva seu restaurante..." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="cnpj" render={({ field }) => (
                      <FormItem>
                        <FormLabel>CNPJ</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="00.000.000/0000-00"
                            value={field.value || ""}
                            onChange={(e) => field.onChange(maskCNPJ(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="phone" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Telefone / WhatsApp *</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="(11) 99999-9999"
                            value={field.value || ""}
                            onChange={(e) => field.onChange(maskPhone(e.target.value))}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Imagens</CardTitle>
                  <CardDescription>Logo e banner do seu estabelecimento</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-6">
                    <FormField control={form.control} name="logo_url" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Logo</FormLabel>
                        <ImageUpload
                          value={field.value}
                          onChange={field.onChange}
                          folder="logos"
                          label="Upload logo"
                          aspectRatio="1/1"
                          maxWidth={400}
                          hint="400×400px • Máx 1MB"
                        />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="banner_url" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Banner</FormLabel>
                        <ImageUpload
                          value={field.value}
                          onChange={field.onChange}
                          folder="banners"
                          label="Upload banner"
                          aspectRatio="16/9"
                          maxWidth={1200}
                          hint="1200×675px • Máx 1MB"
                        />
                      </FormItem>
                    )} />
                  </div>
                </CardContent>
              </Card>

              <KitchenAccessSettings />
            </TabsContent>

            {/* LOCATION TAB */}
            <TabsContent value="location" className="space-y-6 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Endereço</CardTitle>
                </CardHeader>
                <CardContent>
                  <FormField control={form.control} name="address" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Endereço completo</FormLabel>
                      <FormControl><Input placeholder="Rua, número, bairro, cidade - UF" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </CardContent>
              </Card>

              <DeliveryZonesEditor value={deliveryZones} onChange={setDeliveryZones} />
            </TabsContent>

            {/* PAYMENT TAB */}
            <TabsContent value="payment" className="space-y-6 mt-6">
              <Tabs value={paymentSubTab} onValueChange={setPaymentSubTab} className="w-full">
                <TabsList className="w-full grid grid-cols-2">
                  <TabsTrigger value="offline">Pagamento na entrega</TabsTrigger>
                  <TabsTrigger value="online">Pagamento online</TabsTrigger>
                </TabsList>

                <TabsContent value="offline" className="space-y-6 mt-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Formas de pagamento na entrega</CardTitle>
                      <CardDescription>
                        Métodos que o cliente pode pagar diretamente ao receber o pedido (dinheiro, maquininha etc.).
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <FormField control={form.control} name="payment_methods" render={() => (
                        <FormItem>
                          <div className="grid grid-cols-2 gap-3">
                            {paymentOptions.map((option) => (
                              <FormField key={option.value} control={form.control} name="payment_methods" render={({ field }) => {
                                const isChecked = field.value?.includes(option.value);
                                const toggle = () => {
                                  const current = field.value || [];
                                  field.onChange(
                                    isChecked
                                      ? current.filter((v) => v !== option.value)
                                      : [...current, option.value]
                                  );
                                };
                                return (
                                  <FormItem
                                    className={`flex items-center space-x-3 space-y-0 rounded-lg border p-3 cursor-pointer transition-colors ${
                                      isChecked
                                        ? "border-primary bg-primary/10 ring-1 ring-primary"
                                        : "hover:bg-accent/50"
                                    }`}
                                    onClick={toggle}
                                  >
                                    <FormControl>
                                      <Checkbox
                                        checked={isChecked}
                                        onCheckedChange={toggle}
                                        onClick={(e) => e.stopPropagation()}
                                      />
                                    </FormControl>
                                    <FormLabel className={`font-normal cursor-pointer ${isChecked ? "font-medium text-foreground" : ""}`}>
                                      {option.label}
                                    </FormLabel>
                                  </FormItem>
                                );
                              }} />
                            ))}
                          </div>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="custom_payment_method" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Método personalizado</FormLabel>
                          <FormControl><Input placeholder="Ex: VR, Alelo..." {...field} /></FormControl>
                        </FormItem>
                      )} />
                      <Separator />
                      <FormField control={form.control} name="minimum_order_value" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Pedido mínimo (R$)</FormLabel>
                          <FormControl><Input type="number" step="0.01" min="0" {...field} /></FormControl>
                        </FormItem>
                      )} />
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="online" className="space-y-6 mt-6">
                  <PaymentSettingsPanel restaurantId={restaurant?.id} />
                </TabsContent>
              </Tabs>
            </TabsContent>

            {/* OPERATIONS TAB */}
            <TabsContent value="operations" className="space-y-6 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Modo de Atendimento</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField control={form.control} name="delivery_mode" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipos de atendimento</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {deliveryModeOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Tempos de Entrega / Retirada</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="delivery_time_min" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Entrega mín. (min)</FormLabel>
                        <FormControl><Input type="number" min="0" {...field} /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="delivery_time_max" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Entrega máx. (min)</FormLabel>
                        <FormControl><Input type="number" min="0" {...field} /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="pickup_time_min" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Retirada mín. (min)</FormLabel>
                        <FormControl><Input type="number" min="0" {...field} /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="pickup_time_max" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Retirada máx. (min)</FormLabel>
                        <FormControl><Input type="number" min="0" {...field} /></FormControl>
                      </FormItem>
                    )} />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Agendamento de Pedidos</CardTitle>
                  <CardDescription>Permite que o cliente agende data e horário para receber o pedido</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <Label>Ativar agendamento</Label>
                    <Switch checked={schedulingEnabled} onCheckedChange={setSchedulingEnabled} />
                  </div>
                  {schedulingEnabled && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label className="text-sm">Antecedência mínima (horas)</Label>
                        <Input type="number" min={1} value={schedulingMinHours} onChange={(e) => setSchedulingMinHours(Number(e.target.value) || 2)} />
                      </div>
                      <div>
                        <Label className="text-sm">Máximo de dias à frente</Label>
                        <Input type="number" min={1} max={30} value={schedulingMaxDays} onChange={(e) => setSchedulingMaxDays(Number(e.target.value) || 7)} />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Talheres</CardTitle>
                  <CardDescription>
                    Pergunta no fim do checkout (delivery e retirada) se o cliente precisa de talheres descartáveis.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField control={form.control} name="cutlery_enabled" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border border-border p-3">
                      <div className="space-y-0.5">
                        <FormLabel className="m-0">Perguntar sobre talheres</FormLabel>
                        <FormDescription className="text-xs">
                          Mostra a pergunta no checkout para pedidos de delivery e retirada. Não aparece em consumo no local.
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value ?? true} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )} />
                  {form.watch("cutlery_enabled") !== false && (
                    <FormField control={form.control} name="cutlery_ask_quantity" render={({ field }) => (
                      <FormItem className="flex items-center justify-between rounded-lg border border-border p-3">
                        <div className="space-y-0.5">
                          <FormLabel className="m-0">Perguntar a quantidade</FormLabel>
                          <FormDescription className="text-xs">
                            Quando ligado, o cliente escolhe quantos kits de talher quer (1 a 20). Desligado, aparece apenas “Sim/Não”.
                          </FormDescription>
                        </div>
                        <FormControl>
                          <Switch checked={field.value ?? true} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )} />
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Mesas & Modo Garçom</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField control={form.control} name="total_tables" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Quantidade de mesas</FormLabel>
                      <FormControl><Input type="number" min="0" {...field} /></FormControl>
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="waiter_access_enabled" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-4">
                      <div>
                        <FormLabel>Modo Garçom</FormLabel>
                        <FormDescription>Permite que garçons façam pedidos via código</FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )} />
                  {form.watch("waiter_access_enabled") && (
                    <FormField control={form.control} name="waiter_access_code" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Código de acesso do garçom</FormLabel>
                        <FormControl><Input placeholder="Ex: 1234" {...field} /></FormControl>
                      </FormItem>
                    )} />
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* HOURS TAB */}
            <TabsContent value="hours" className="space-y-6 mt-6">
              {restaurant && (
                <RestaurantStatusControl
                  restaurantId={restaurant.id}
                  workingHours={workingHours}
                  manuallyClosed={!!restaurant.manually_closed}
                  manuallyOpened={!!restaurant.manually_opened}
                />
              )}
              <WorkingHoursEditor value={workingHours} onChange={setWorkingHours} />
            </TabsContent>

            {/* THEME TAB */}
            <TabsContent value="theme" className="space-y-6 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Cores do Cardápio</CardTitle>
                  <CardDescription>Personalize as cores do seu cardápio público</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="theme_primary_color" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cor Primária</FormLabel>
                        <div className="flex items-center gap-2">
                          <input type="color" value={field.value || "#ea580c"} onChange={(e) => field.onChange(e.target.value)} className="h-10 w-10 rounded cursor-pointer border-0" />
                          <Input value={field.value || "#ea580c"} onChange={field.onChange} className="font-mono text-sm" />
                        </div>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="theme_secondary_color" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Cor Secundária</FormLabel>
                        <div className="flex items-center gap-2">
                          <input type="color" value={field.value || "#fb923c"} onChange={(e) => field.onChange(e.target.value)} className="h-10 w-10 rounded cursor-pointer border-0" />
                          <Input value={field.value || "#fb923c"} onChange={field.onChange} className="font-mono text-sm" />
                        </div>
                      </FormItem>
                    )} />
                  </div>
                  <div className="rounded-xl p-6 border" style={{ background: "#fafafa" }}>
                    <p className="text-sm font-medium mb-2" style={{ color: form.watch("theme_primary_color") || "#ea580c" }}>Preview do tema</p>
                    <div className="flex gap-2 flex-wrap">
                      <div className="rounded-full px-4 py-1.5 text-sm font-medium text-white" style={{ background: form.watch("theme_primary_color") || "#ea580c" }}>Botão primário</div>
                      <div className="rounded-full px-4 py-1.5 text-sm font-medium text-white" style={{ background: form.watch("theme_secondary_color") || "#fb923c" }}>Botão secundário</div>
                      <div
                        className="rounded-md px-2.5 py-1 text-xs font-bold uppercase text-white"
                        style={{ background: form.watch("sale_badge_use_secondary_color") ? (form.watch("theme_secondary_color") || "#fb923c") : "#dc2626" }}
                      >
                        Oferta
                      </div>
                    </div>
                  </div>
                  <FormField control={form.control} name="sale_badge_use_secondary_color" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-4">
                      <div className="space-y-0.5 pr-4">
                        <FormLabel className="text-base">Usar cor secundária no badge "Oferta"</FormLabel>
                        <FormDescription>
                          Por padrão o badge de promoção é vermelho. Ative para usar a cor secundária da sua marca.
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={!!field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )} />
                </CardContent>
              </Card>
            </TabsContent>

            {/* LOYALTY TAB */}
            <TabsContent value="loyalty" className="space-y-6 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Programa de Fidelidade</CardTitle>
                  <CardDescription>Recompense clientes recorrentes automaticamente</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField control={form.control} name="loyalty_enabled" render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-4">
                      <div>
                        <FormLabel>Ativar Programa de Fidelidade</FormLabel>
                        <FormDescription>Clientes acumulam pedidos e ganham desconto</FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )} />
                  {form.watch("loyalty_enabled") && (
                    <>
                      <FormField control={form.control} name="loyalty_orders_required" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Pedidos para ganhar recompensa</FormLabel>
                          <FormControl><Input type="number" min="2" {...field} /></FormControl>
                          <FormDescription>Após esse número de pedidos, o cliente ganha o desconto</FormDescription>
                        </FormItem>
                      )} />
                      <div className="grid grid-cols-2 gap-4">
                        <FormField control={form.control} name="loyalty_discount_type" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Tipo de desconto</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="percentage">Percentual (%)</SelectItem>
                                <SelectItem value="fixed">Valor fixo (R$)</SelectItem>
                              </SelectContent>
                            </Select>
                          </FormItem>
                        )} />
                        <FormField control={form.control} name="loyalty_discount_value" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Valor do desconto</FormLabel>
                            <FormControl><Input type="number" min="0" step="0.01" {...field} /></FormControl>
                          </FormItem>
                        )} />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* PRINTER TAB */}
            <TabsContent value="printer" className="mt-6">
              <PrinterSettings />
            </TabsContent>

            <TabsContent value="integrations" className="space-y-6 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Rastreamento</CardTitle>
                  <CardDescription>Facebook Pixel e Google Tag Manager</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField control={form.control} name="facebook_pixel_id" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Facebook Pixel ID</FormLabel>
                      <FormControl><Input placeholder="000000000000000" {...field} /></FormControl>
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="gtm_id" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Google Tag Manager ID</FormLabel>
                      <FormControl><Input placeholder="GTM-XXXXXXX" {...field} /></FormControl>
                    </FormItem>
                  )} />
                </CardContent>
              </Card>
            </TabsContent>

            {/* BANNERS TAB */}
            <TabsContent value="banners" className="space-y-6 mt-6">
              <MenuBannersTab />
            </TabsContent>

            {/* INTEGRAÇÕES (apps externos: Marketize) */}
            <TabsContent value="apps" className="space-y-6 mt-6">
              {restaurant?.id ? (
                <IntegrationsMarketizeCard restaurantId={restaurant.id} />
              ) : (
                <Skeleton className="h-72 w-full" />
              )}
            </TabsContent>

            {/* MESAS & QR CODES TAB — antes era /admin/qrcodes */}
            <TabsContent value="tables" className="space-y-6 mt-6">
              <Suspense fallback={<Skeleton className="h-96 w-full" />}>
                <TableQRCodesPanel />
              </Suspense>
            </TabsContent>

            {/* WHATSAPP TAB — conexão (QR/status) + mensagens automáticas */}
            <TabsContent value="whatsapp" className="space-y-6 mt-6">
              <Tabs defaultValue="connection" className="w-full">
                <TabsList className="w-full grid grid-cols-2">
                  <TabsTrigger value="connection">Conexão</TabsTrigger>
                  <TabsTrigger value="automatic">Mensagens automáticas</TabsTrigger>
                </TabsList>

                <TabsContent value="connection" className="space-y-6 mt-6">
                  <Suspense fallback={<Skeleton className="h-96 w-full" />}>
                    <WhatsAppConnectionPanel />
                  </Suspense>
                </TabsContent>

                <TabsContent value="automatic" className="space-y-6 mt-6">
                  {restaurant?.id ? (
                    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
                      <WhatsAppAutomaticMessages restaurantId={restaurant.id} />
                    </Suspense>
                  ) : (
                    <Skeleton className="h-96 w-full" />
                  )}
                </TabsContent>
              </Tabs>
            </TabsContent>

            {/* DOMAIN TAB */}
            <TabsContent value="domain" className="space-y-6 mt-6">
              <Card className="border-dashed border-primary/30 bg-primary/5">
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-primary/10 p-2.5 text-primary ring-1 ring-primary/20">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <CardTitle className="text-base">Domínio personalizado</CardTitle>
                        <Badge variant="secondary" className="text-[10px] h-5">Em breve</Badge>
                      </div>
                      <CardDescription>
                        Conecte seu próprio domínio (ex: cardapio.seurestaurante.com.br) ao seu cardápio.
                        Recurso em desenvolvimento — em breve disponível para todos os planos.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
              </Card>

              <Card className="opacity-70 pointer-events-none">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Globe className="h-4 w-4" />
                    Conectar domínio
                  </CardTitle>
                  <CardDescription>Prévia de como ficará o gerenciamento.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Seu domínio</Label>
                    <div className="flex gap-2">
                      <Input
                        placeholder="cardapio.seurestaurante.com.br"
                        disabled
                        className="flex-1"
                      />
                      <Button type="button" disabled variant="outline">
                        Verificar
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Após adicionar, mostraremos os registros DNS para você configurar no seu provedor.
                      O SSL é emitido automaticamente.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </form>
      </Form>
    </div>
  );
}
