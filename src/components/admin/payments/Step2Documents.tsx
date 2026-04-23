import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "@/components/ImageUpload";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ShieldCheck } from "lucide-react";

export interface Step2Values {
  identity_doc_url: string | null;
  identity_doc_back_url: string | null;
  address_proof_url: string | null;
  selfie_url: string | null;
  social_contract_url?: string | null;
  bank_account_proof_url?: string | null;
  revenue_proof_url?: string | null;
}

interface Props {
  legalType: "pf" | "pj";
  restaurantId: string;
  defaultValues?: Partial<Step2Values>;
  onBack: () => void;
  onNext: (values: Step2Values) => void;
}

function DocCard({
  title, hint, value, onChange, folder, restaurantId, optional,
}: {
  title: string; hint: React.ReactNode; value: string | null;
  onChange: (v: string | null) => void; folder: string; restaurantId: string; optional?: boolean;
}) {
  return (
    <Card>
      <CardContent className="space-y-2 pt-5">
        <div className="flex items-baseline justify-between gap-2">
          <Label className="text-sm font-medium">{title}</Label>
          {optional && <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Opcional</span>}
        </div>
        <p className="text-xs text-muted-foreground leading-snug">{hint}</p>
        <ImageUpload
          value={value}
          onChange={onChange}
          folder={folder}
          pathPrefix={restaurantId}
          aspectRatio="4/3"
          label="Enviar arquivo"
          hint="JPG/PNG até 1MB"
        />
      </CardContent>
    </Card>
  );
}

export function Step2Documents({ legalType, restaurantId, defaultValues, onBack, onNext }: Props) {
  const [identity, setIdentity] = useState<string | null>(defaultValues?.identity_doc_url ?? null);
  const [identityBack, setIdentityBack] = useState<string | null>(defaultValues?.identity_doc_back_url ?? null);
  const [addressProof, setAddressProof] = useState<string | null>(defaultValues?.address_proof_url ?? null);
  const [selfie, setSelfie] = useState<string | null>(defaultValues?.selfie_url ?? null);
  const [socialContract, setSocialContract] = useState<string | null>(defaultValues?.social_contract_url ?? null);
  const [bankProof, setBankProof] = useState<string | null>(defaultValues?.bank_account_proof_url ?? null);
  const [revenueProof, setRevenueProof] = useState<string | null>(defaultValues?.revenue_proof_url ?? null);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!identity) return setError("Envie a frente do documento de identidade.");
    if (!identityBack) return setError("Envie o verso do documento de identidade.");
    if (!selfie) return setError("Envie a selfie segurando o documento.");
    if (!addressProof) return setError("Envie o comprovante de endereço.");
    if (legalType === "pj" && !socialContract) return setError("Envie o contrato social ou Certificado MEI.");
    if (!bankProof) return setError("Envie o comprovante da conta bancária.");
    setError(null);
    onNext({
      identity_doc_url: identity,
      identity_doc_back_url: identityBack,
      address_proof_url: addressProof,
      selfie_url: selfie,
      social_contract_url: socialContract,
      bank_account_proof_url: bankProof,
      revenue_proof_url: revenueProof,
    });
  };

  const folder = "payment-docs";

  return (
    <div className="space-y-4">
      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertDescription className="text-xs">
          Tire fotos nítidas, sem reflexos e com todas as bordas visíveis. Os documentos são armazenados de forma criptografada e usados exclusivamente para validação cadastral. Aceitamos JPG ou PNG, até 1MB cada.
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 md:grid-cols-2">
        <DocCard
          title={legalType === "pf" ? "Identidade — Frente" : "Identidade do sócio responsável — Frente"}
          hint="RG, CNH ou RNE. Mostre a foto e os dados pessoais legíveis. Não cubra com dedos nem reflexos."
          value={identity} onChange={setIdentity} folder={folder} restaurantId={restaurantId}
        />
        <DocCard
          title={legalType === "pf" ? "Identidade — Verso" : "Identidade do sócio responsável — Verso"}
          hint="Verso do mesmo documento da frente. Para CNH, mostre a parte com a assinatura."
          value={identityBack} onChange={setIdentityBack} folder={folder} restaurantId={restaurantId}
        />
        <DocCard
          title="Selfie segurando o documento"
          hint="Tire uma selfie segurando o mesmo documento aberto ao lado do rosto. Boa iluminação, sem óculos escuros, rosto e documento totalmente visíveis."
          value={selfie} onChange={setSelfie} folder={folder} restaurantId={restaurantId}
        />
        <DocCard
          title="Comprovante de endereço"
          hint="Conta de luz, água, telefone, internet ou gás emitida nos últimos 90 dias. Precisa estar no nome do titular ou ser possível comprovar relação (ex.: cônjuge)."
          value={addressProof} onChange={setAddressProof} folder={folder} restaurantId={restaurantId}
        />
        {legalType === "pj" && (
          <DocCard
            title="Contrato social ou Certificado MEI"
            hint="Última alteração consolidada do contrato social, ou Certificado de Condição de Microempreendedor Individual atualizado (baixe em gov.br/mei)."
            value={socialContract} onChange={setSocialContract} folder={folder} restaurantId={restaurantId}
          />
        )}
        <DocCard
          title="Comprovante da conta bancária"
          hint="Print/foto do extrato bancário, cartão da conta ou tela do app, mostrando: nome do titular, banco, agência e número da conta."
          value={bankProof} onChange={setBankProof} folder={folder} restaurantId={restaurantId}
        />
        <DocCard
          optional
          title="Comprovante de faturamento"
          hint="Extrato bancário recente, faturamento contábil ou comprovante de vendas dos últimos meses. Acelera a aprovação se você tem faturamento elevado."
          value={revenueProof} onChange={setRevenueProof} folder={folder} restaurantId={restaurantId}
        />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>Voltar</Button>
        <Button type="button" onClick={submit}>Enviar solicitação</Button>
      </div>
    </div>
  );
}