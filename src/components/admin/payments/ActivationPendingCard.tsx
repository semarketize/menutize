import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Clock, XCircle, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

interface Props {
  status:
    | "pending"
    | "in_creation"
    | "linked"
    | "rejected"
    | "linked_in_affiliation"
    | "linked_active";
  rejectionReason?: string | null;
  notesAdmin?: string | null;
  createdAt?: string | null;
  /** Quando vinculado, usado para calcular "vinculado há X horas" e dispensar o card de sucesso por restaurante. */
  linkedAt?: string | null;
  /** Status bruto retornado pela Pagar.me (registration / affiliation). Mostrado como dica no card de afiliação. */
  pagarmeStatus?: string | null;
  /** Identificador do restaurante para chave do localStorage de dispensa. */
  restaurantId?: string | null;
}

const ACK_KEY_PREFIX = "payment-activation-ack:";

function formatRelativeFromNow(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!isFinite(t)) return null;
  const diffMs = Date.now() - t;
  if (diffMs < 0) return null;
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return `há ${mins} min`;
  }
  if (hours < 48) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  return `há ${days} dia${days > 1 ? "s" : ""}`;
}

export function ActivationPendingCard({
  status,
  rejectionReason,
  notesAdmin,
  createdAt,
  linkedAt,
  pagarmeStatus,
  restaurantId,
}: Props) {
  const ackKey = restaurantId ? `${ACK_KEY_PREFIX}${restaurantId}` : null;
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined" || !ackKey) return false;
    return window.localStorage.getItem(ackKey) === "1";
  });

  // Re-checa quando o restaurante muda (caso o componente seja reusado).
  useEffect(() => {
    if (typeof window === "undefined" || !ackKey) return;
    setDismissed(window.localStorage.getItem(ackKey) === "1");
  }, [ackKey]);

  if (status === "linked_active" && dismissed) return null;

  const config = {
    pending: {
      icon: Clock,
      title: "Recebemos seu cadastro",
      description:
        "Em até 1 dia útil nossa equipe cria sua conta na Pagar.me. Depois disso, a Pagar.me ainda valida em até 72h para liberar 100%. Você verá cada etapa atualizada aqui.",
      tone: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
      badge: "Em análise",
    },
    in_creation: {
      icon: Loader2,
      title: "Criando sua conta",
      description:
        "Nossa equipe está criando seu cadastro na Pagar.me agora. Em seguida começa a validação final da Pagar.me (até 72h).",
      tone: "border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200",
      badge: "Em criação",
    },
    linked: {
      icon: CheckCircle2,
      title: "Conta vinculada!",
      description:
        "Seu pagamento online já está ativo. Você pode habilitar PIX e cartão acima.",
      tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
      badge: "Ativo",
    },
    linked_in_affiliation: {
      icon: Clock,
      title: "Conta criada — em validação final na Pagar.me",
      description:
        "Você já pode aceitar PIX e cartão online. A liberação de saques depende da Pagar.me e pode levar até 72h. Avisaremos aqui assim que mudar.",
      tone: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
      badge: "Validação final",
    },
    linked_active: {
      icon: ShieldCheck,
      title: "Tudo pronto!",
      description:
        "Pagamento online ativo, PIX e cartão liberados, saques disponíveis. Boas vendas!",
      tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
      badge: "100% liberado",
    },
    rejected: {
      icon: XCircle,
      title: "Solicitação recusada",
      description: rejectionReason || "Revise os dados e envie uma nova solicitação.",
      tone: "border-destructive/30 bg-destructive/10 text-destructive",
      badge: "Rejeitado",
    },
  } as const;

  const c = config[status];
  const Icon = c.icon;
  const linkedRelative =
    status === "linked_in_affiliation" || status === "linked_active"
      ? formatRelativeFromNow(linkedAt)
      : null;

  return (
    <Card className={c.tone}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Icon className={`h-5 w-5 mt-1 ${status === "in_creation" ? "animate-spin" : ""}`} />
            <div>
              <CardTitle className="text-base">{c.title}</CardTitle>
              <CardDescription className="mt-1 text-current opacity-80">{c.description}</CardDescription>
            </div>
          </div>
          <Badge variant="secondary">{c.badge}</Badge>
        </div>
      </CardHeader>
      {(notesAdmin || createdAt || linkedRelative || status === "linked_active") && (
        <CardContent className="space-y-2 text-xs opacity-80">
          {createdAt && status !== "linked_active" && (
            <p>Enviado em {new Date(createdAt).toLocaleString("pt-BR")}</p>
          )}
          {linkedRelative && status === "linked_in_affiliation" && (
            <p>
              Vinculado {linkedRelative}
              {pagarmeStatus ? (
                <>
                  {" "}
                  • status atual na Pagar.me: <strong>{pagarmeStatus}</strong>
                </>
              ) : null}
            </p>
          )}
          {notesAdmin && (
            <p>
              <strong>Mensagem da equipe:</strong> {notesAdmin}
            </p>
          )}
          {status === "linked_active" && ackKey && (
            <div className="pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="bg-white/60 border-emerald-300"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.localStorage.setItem(ackKey, "1");
                  }
                  setDismissed(true);
                }}
              >
                OK, entendi
              </Button>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}