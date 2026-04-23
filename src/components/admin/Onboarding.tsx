import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImageUpload } from "@/components/ImageUpload";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { maskPhone, maskCNPJ } from "@/lib/masks";
import { ArrowLeft, ArrowRight, Check, Loader2, Store, Image, MapPin, UtensilsCrossed, CreditCard } from "lucide-react";

const TOTAL_STEPS = 5;

const deliveryModeOptions = [
  { value: "delivery", label: "Apenas Delivery" },
  { value: "pickup", label: "Apenas Retirada" },
  { value: "dine_in", label: "Apenas Mesa" },
  { value: "both", label: "Delivery + Retirada" },
  { value: "delivery_pickup", label: "Delivery + Retirada" },
  { value: "pickup_dine_in", label: "Retirada + Mesa" },
  { value: "all", label: "Todos" },
] as const;

const paymentOptions = [
  { value: "pix", label: "PIX" },
  { value: "credit_card", label: "Cartão de Crédito" },
  { value: "debit_card", label: "Cartão de Débito" },
  { value: "cash", label: "Dinheiro" },
  { value: "other", label: "Outro" },
] as const;

const stepIcons = [Store, Image, MapPin, UtensilsCrossed, CreditCard];
const stepLabels = ["Dados Básicos", "Imagens", "Endereço", "Atendimento", "Pagamento"];

interface FormData {
  name: string;
  phone: string;
  description: string;
  cnpj: string;
  logo_url: string | null;
  banner_url: string | null;
  address: string;
  delivery_mode: string;
  delivery_time_min: number;
  delivery_time_max: number;
  pickup_time_min: number;
  pickup_time_max: number;
  total_tables: number;
  payment_methods: string[];
  minimum_order_value: number;
}

export function Onboarding() {
  const { saveRestaurant, isSaving } = useRestaurant();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [data, setData] = useState<FormData>({
    name: "",
    phone: "",
    description: "",
    cnpj: "",
    logo_url: null,
    banner_url: null,
    address: "",
    delivery_mode: "both",
    delivery_time_min: 30,
    delivery_time_max: 60,
    pickup_time_min: 15,
    pickup_time_max: 30,
    total_tables: 10,
    payment_methods: ["pix", "cash"],
    minimum_order_value: 0,
  });

  const update = (partial: Partial<FormData>) => setData((prev) => ({ ...prev, ...partial }));

  const canAdvance = () => {
    if (step === 1) return data.name.trim() !== "" && data.phone.trim() !== "";
    return true;
  };

  const handleFinish = async () => {
    await saveRestaurant({
      name: data.name,
      phone: data.phone,
      description: data.description || null,
      cnpj: data.cnpj || null,
      logo_url: data.logo_url,
      banner_url: data.banner_url,
      address: data.address || null,
      delivery_mode: data.delivery_mode as any,
      delivery_time_min: data.delivery_time_min,
      delivery_time_max: data.delivery_time_max,
      pickup_time_min: data.pickup_time_min,
      pickup_time_max: data.pickup_time_max,
      total_tables: data.total_tables,
      payment_methods: data.payment_methods as any,
      minimum_order_value: data.minimum_order_value,
    });
  };

  const progress = (step / TOTAL_STEPS) * 100;
  const onboardingAssetPrefix = useMemo(
    () => (user?.id ? `temp/${user.id}` : undefined),
    [user?.id],
  );

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold">Bem-vindo ao Menutize! 🎉</h1>
        <p className="text-muted-foreground">Vamos configurar seu restaurante em poucos passos.</p>
      </div>

      {/* Step indicators */}
      <div className="flex items-center justify-center gap-2 mb-2">
        {stepLabels.map((label, i) => {
          const Icon = stepIcons[i];
          const stepNum = i + 1;
          const isActive = stepNum === step;
          const isDone = stepNum < step;
          return (
            <div key={label} className="flex items-center gap-1">
              <div
                className={`flex items-center justify-center rounded-full w-8 h-8 text-xs font-bold transition-colors ${
                  isDone
                    ? "bg-primary text-primary-foreground"
                    : isActive
                    ? "bg-primary text-primary-foreground ring-2 ring-primary/30"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {isDone ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              </div>
              {i < TOTAL_STEPS - 1 && (
                <div className={`w-6 h-0.5 ${isDone ? "bg-primary" : "bg-muted"}`} />
              )}
            </div>
          );
        })}
      </div>
      <Progress value={progress} className="h-2" />

      <Card>
        <CardHeader>
          <CardTitle>
            Etapa {step} de {TOTAL_STEPS} — {stepLabels[step - 1]}
          </CardTitle>
          <CardDescription>
            {step === 1 && "Informações essenciais do seu restaurante"}
            {step === 2 && "Adicione logo e banner (opcional, pode pular)"}
            {step === 3 && "Onde seu restaurante está localizado?"}
            {step === 4 && "Como você atende seus clientes?"}
            {step === 5 && "Quais formas de pagamento você aceita?"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Step 1 - Basic data */}
          {step === 1 && (
            <>
              <div className="space-y-2">
                <Label>Nome do Restaurante *</Label>
                <Input
                  placeholder="Ex: Pizzaria do João"
                  value={data.name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Telefone / WhatsApp *</Label>
                <Input
                  placeholder="(11) 99999-9999"
                  value={data.phone}
                  onChange={(e) => update({ phone: maskPhone(e.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label>Descrição</Label>
                <Textarea
                  placeholder="Descreva seu restaurante..."
                  value={data.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>CNPJ</Label>
                <Input
                  placeholder="00.000.000/0000-00"
                  value={data.cnpj}
                  onChange={(e) => update({ cnpj: maskCNPJ(e.target.value) })}
                />
              </div>
            </>
          )}

          {/* Step 2 - Images */}
          {step === 2 && (
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label>Logo</Label>
                <ImageUpload
                  value={data.logo_url}
                  onChange={(url) => update({ logo_url: url })}
                  pathPrefix={onboardingAssetPrefix}
                  folder="logos"
                  label="Upload logo"
                  aspectRatio="1/1"
                  maxWidth={400}
                  hint="400×400px • Máx 1MB"
                />
              </div>
              <div className="space-y-2">
                <Label>Banner</Label>
                <ImageUpload
                  value={data.banner_url}
                  onChange={(url) => update({ banner_url: url })}
                  pathPrefix={onboardingAssetPrefix}
                  folder="banners"
                  label="Upload banner"
                  aspectRatio="16/9"
                  maxWidth={1200}
                  hint="1200×675px • Máx 1MB"
                />
              </div>
            </div>
          )}

          {/* Step 3 - Address */}
          {step === 3 && (
            <div className="space-y-2">
              <Label>Endereço completo</Label>
              <Input
                placeholder="Rua, número, bairro, cidade - UF"
                value={data.address}
                onChange={(e) => update({ address: e.target.value })}
              />
            </div>
          )}

          {/* Step 4 - Service */}
          {step === 4 && (
            <>
              <div className="space-y-2">
                <Label>Tipos de atendimento</Label>
                <Select value={data.delivery_mode} onValueChange={(v) => update({ delivery_mode: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {deliveryModeOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Entrega mín. (min)</Label>
                  <Input type="number" min="0" value={data.delivery_time_min} onChange={(e) => update({ delivery_time_min: Number(e.target.value) })} />
                </div>
                <div className="space-y-2">
                  <Label>Entrega máx. (min)</Label>
                  <Input type="number" min="0" value={data.delivery_time_max} onChange={(e) => update({ delivery_time_max: Number(e.target.value) })} />
                </div>
                <div className="space-y-2">
                  <Label>Retirada mín. (min)</Label>
                  <Input type="number" min="0" value={data.pickup_time_min} onChange={(e) => update({ pickup_time_min: Number(e.target.value) })} />
                </div>
                <div className="space-y-2">
                  <Label>Retirada máx. (min)</Label>
                  <Input type="number" min="0" value={data.pickup_time_max} onChange={(e) => update({ pickup_time_max: Number(e.target.value) })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Quantidade de mesas</Label>
                <Input type="number" min="0" value={data.total_tables} onChange={(e) => update({ total_tables: Number(e.target.value) })} />
              </div>
            </>
          )}

          {/* Step 5 - Payment */}
          {step === 5 && (
            <>
              <div className="space-y-3">
                <Label>Formas de pagamento aceitas</Label>
                <div className="grid grid-cols-2 gap-3">
                  {paymentOptions.map((opt) => (
                    <label key={opt.value} className="flex items-center space-x-3 rounded-lg border p-3 cursor-pointer hover:bg-accent/50 transition-colors">
                      <Checkbox
                        checked={data.payment_methods.includes(opt.value)}
                        onCheckedChange={(checked) => {
                          update({
                            payment_methods: checked
                              ? [...data.payment_methods, opt.value]
                              : data.payment_methods.filter((v) => v !== opt.value),
                          });
                        }}
                      />
                      <span className="text-sm font-normal">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Pedido mínimo (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={data.minimum_order_value}
                  onChange={(e) => update({ minimum_order_value: Number(e.target.value) })}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex justify-between">
        <Button variant="outline" onClick={() => setStep((s) => s - 1)} disabled={step === 1}>
          <ArrowLeft className="h-4 w-4 mr-2" /> Voltar
        </Button>
        {step < TOTAL_STEPS ? (
          <Button onClick={() => setStep((s) => s + 1)} disabled={!canAdvance()}>
            Próximo <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        ) : (
          <Button onClick={handleFinish} disabled={isSaving || !canAdvance()}>
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
            Finalizar
          </Button>
        )}
      </div>
    </div>
  );
}
