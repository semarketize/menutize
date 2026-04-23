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
}

interface Props {
  legalType: "pf" | "pj";
  restaurantId: string;
  defaultValues?: Partial<Step2Values>;
  onBack: () => void;
  onNext: (values: Step2Values) => void;
}

export function Step2Documents({ legalType, restaurantId, defaultValues, onBack, onNext }: Props) {
  const [identity, setIdentity] = useState<string | null>(defaultValues?.identity_doc_url ?? null);
  const [identityBack, setIdentityBack] = useState<string | null>(defaultValues?.identity_doc_back_url ?? null);
  const [addressProof, setAddressProof] = useState<string | null>(defaultValues?.address_proof_url ?? null);
  const [selfie, setSelfie] = useState<string | null>(defaultValues?.selfie_url ?? null);
  const [socialContract, setSocialContract] = useState<string | null>(defaultValues?.social_contract_url ?? null);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (!identity) return setError("Envie a frente do documento do titular.");
    if (!identityBack) return setError("Envie o verso do documento do titular.");
    if (!addressProof) return setError("Envie o comprovante de endereço.");
    if (!selfie) return setError("Envie a selfie com o documento.");
    if (legalType === "pj" && !socialContract) return setError("Envie o contrato social.");
    setError(null);
    onNext({
      identity_doc_url: identity,
      identity_doc_back_url: identityBack,
      address_proof_url: addressProof,
      selfie_url: selfie,
      social_contract_url: socialContract,
    });
  };

  const folder = "payment-docs";

  return (
    <div className="space-y-4">
      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertDescription>
          Os documentos são enviados de forma criptografada para análise da Pagar.me. Aceitamos JPG, PNG ou foto do documento.
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-2 pt-5">
            <Label className="text-sm font-medium">{legalType === "pf" ? "RG ou CNH — Frente" : "Documento do sócio (frente)"}</Label>
            <ImageUpload
              value={identity}
              onChange={setIdentity}
              folder={folder}
              pathPrefix={restaurantId}
              aspectRatio="4/3"
              label="Enviar frente"
              hint="JPG/PNG até 1MB"
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 pt-5">
            <Label className="text-sm font-medium">{legalType === "pf" ? "RG ou CNH — Verso" : "Documento do sócio (verso)"}</Label>
            <ImageUpload
              value={identityBack}
              onChange={setIdentityBack}
              folder={folder}
              pathPrefix={restaurantId}
              aspectRatio="4/3"
              label="Enviar verso"
              hint="JPG/PNG até 1MB"
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 pt-5">
            <Label className="text-sm font-medium">Comprovante de endereço (até 90 dias)</Label>
            <ImageUpload
              value={addressProof}
              onChange={setAddressProof}
              folder={folder}
              pathPrefix={restaurantId}
              aspectRatio="4/3"
              label="Enviar comprovante"
              hint="Conta de luz, água ou telefone"
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-2 pt-5">
            <Label className="text-sm font-medium">Selfie segurando documento</Label>
            <ImageUpload
              value={selfie}
              onChange={setSelfie}
              folder={folder}
              pathPrefix={restaurantId}
              aspectRatio="4/3"
              label="Enviar selfie"
              hint="Rosto e documento visíveis"
            />
          </CardContent>
        </Card>

        {legalType === "pj" && (
          <Card>
            <CardContent className="space-y-2 pt-5">
              <Label className="text-sm font-medium">Contrato social ou MEI</Label>
              <ImageUpload
                value={socialContract}
                onChange={setSocialContract}
                folder={folder}
                pathPrefix={restaurantId}
                aspectRatio="4/3"
                label="Enviar contrato social"
                hint="Última alteração consolidada"
              />
            </CardContent>
          </Card>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>Voltar</Button>
        <Button type="button" onClick={submit}>Avançar</Button>
      </div>
    </div>
  );
}