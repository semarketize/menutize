import { useState } from "react";
import { FileText, ChevronRight, CreditCard, Search, MessageCircle, Globe, Building2, ListOrdered, Utensils } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ASAAS_VS_PAGARME_DOC } from "@/docs/asaas-vs-pagarme";
import { AUTOMACOES_WHATSAPP_API_DOC } from "@/docs/automacoes-whatsapp-api";
import { DOMINIO_PERSONALIZADO_DOC } from "@/docs/dominio-personalizado";
import { MULTI_ESTABELECIMENTO_DOC } from "@/docs/multi-estabelecimento";
import { ROADMAP_PRIORIDADES_DOC } from "@/docs/roadmap-prioridades";
import { INTEGRACAO_IFOOD_DOC } from "@/docs/integracao-ifood";

type Doc = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: "planejamento" | "em-andamento" | "implementado" | "arquivado";
  updatedAt: string;
  icon: typeof FileText;
  content: string;
};

const DOCS: Doc[] = [
  {
    id: "roadmap-prioridades",
    title: "🎯 Roadmap Priorizado — Próximas Implementações",
    description:
      "Ordem de execução recomendada dos 4 projetos estratégicos por urgência × impacto × esforço. Comece pela Asaas.",
    category: "Estratégia",
    status: "em-andamento",
    updatedAt: "2026-04-17",
    icon: ListOrdered,
    content: ROADMAP_PRIORIDADES_DOC,
  },
  {
    id: "asaas-vs-pagarme",
    title: "Estratégia de Pagamento Online + Split (Asaas vs Pagar.me)",
    description:
      "Análise comparativa profunda, decisão final por Asaas, modelo multi-tenant, wizard de onboarding e roadmap de implementação em 4 fases.",
    category: "Pagamentos",
    status: "planejamento",
    updatedAt: "2026-04-17",
    icon: CreditCard,
    content: ASAAS_VS_PAGARME_DOC,
  },
  {
    id: "automacoes-whatsapp-api",
    title: "Automações via WhatsApp Cloud API",
    description:
      "Migração das automações de CRM (hoje wa.me manuais) para a API oficial da Meta, com fila, tracking de entrega e chat bidirecional. Roadmap em 4 fases.",
    category: "Automações",
    status: "planejamento",
    updatedAt: "2026-04-17",
    icon: MessageCircle,
    content: AUTOMACOES_WHATSAPP_API_DOC,
  },
  {
    id: "dominio-personalizado",
    title: "Domínio Personalizado por Restaurante",
    description:
      "Permitir que cada restaurante conecte um domínio próprio (raiz ou subdomínio) ao cardápio, com SSL automático via Cloudflare for SaaS. Roadmap em 3 fases.",
    category: "Infraestrutura",
    status: "planejamento",
    updatedAt: "2026-04-17",
    icon: Globe,
    content: DOMINIO_PERSONALIZADO_DOC,
  },
  {
    id: "multi-estabelecimento",
    title: "Multi-Estabelecimento (Redes / Franquias)",
    description:
      "Suporte a redes/franquias: 1 organização → N estabelecimentos com cardápio, equipe, fidelidade e CRM unificados ou independentes. Roadmap em 4 fases.",
    category: "Arquitetura",
    status: "planejamento",
    updatedAt: "2026-04-17",
    icon: Building2,
    content: MULTI_ESTABELECIMENTO_DOC,
  },
  {
    id: "integracao-ifood",
    title: "Integração com iFood (cardápio + pedidos)",
    description:
      "Sincronização bidirecional com iFood: receber pedidos via polling de eventos, publicar cardápio via Catalog API e unificar KDS/relatórios. Roadmap em 5 fases (após homologação).",
    category: "Integrações",
    status: "planejamento",
    updatedAt: "2026-04-17",
    icon: Utensils,
    content: INTEGRACAO_IFOOD_DOC,
  },
];

const STATUS_LABELS: Record<Doc["status"], { label: string; variant: "default" | "secondary" | "outline" }> = {
  planejamento: { label: "Planejamento", variant: "secondary" },
  "em-andamento": { label: "Em andamento", variant: "default" },
  implementado: { label: "Implementado", variant: "outline" },
  arquivado: { label: "Arquivado", variant: "outline" },
};

export default function SuperDocs() {
  const [selectedId, setSelectedId] = useState<string>(DOCS[0]?.id ?? "");
  const [search, setSearch] = useState("");

  const filtered = DOCS.filter(
    (d) =>
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.description.toLowerCase().includes(search.toLowerCase()) ||
      d.category.toLowerCase().includes(search.toLowerCase()),
  );

  const selected = DOCS.find((d) => d.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Documentação</h1>
        <p className="text-muted-foreground mt-1">
          Planos de implementação, decisões técnicas e documentos estratégicos da plataforma.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6">
        {/* Lista lateral */}
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Documentos</CardTitle>
            <CardDescription>{DOCS.length} arquivo(s)</CardDescription>
            <div className="relative mt-2">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9"
              />
            </div>
          </CardHeader>
          <CardContent className="p-2">
            <ScrollArea className="h-[60vh]">
              <div className="space-y-1">
                {filtered.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-6 px-3">
                    Nenhum documento encontrado.
                  </p>
                )}
                {filtered.map((doc) => {
                  const Icon = doc.icon;
                  const active = doc.id === selectedId;
                  return (
                    <button
                      key={doc.id}
                      onClick={() => setSelectedId(doc.id)}
                      className={`w-full text-left p-3 rounded-md transition-colors group ${
                        active
                          ? "bg-primary/10 border border-primary/20"
                          : "hover:bg-accent border border-transparent"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <Icon
                          className={`h-4 w-4 mt-0.5 shrink-0 ${
                            active ? "text-primary" : "text-muted-foreground"
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <p
                            className={`text-sm font-medium leading-tight truncate ${
                              active ? "text-primary" : ""
                            }`}
                          >
                            {doc.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                              {doc.category}
                            </Badge>
                            <Badge
                              variant={STATUS_LABELS[doc.status].variant}
                              className="text-[10px] h-4 px-1.5"
                            >
                              {STATUS_LABELS[doc.status].label}
                            </Badge>
                          </div>
                        </div>
                        <ChevronRight
                          className={`h-4 w-4 shrink-0 transition-transform ${
                            active ? "text-primary translate-x-0.5" : "text-muted-foreground/40"
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Conteúdo */}
        <Card>
          {selected ? (
            <>
              <CardHeader>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <Badge variant="outline">{selected.category}</Badge>
                      <Badge variant={STATUS_LABELS[selected.status].variant}>
                        {STATUS_LABELS[selected.status].label}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        Atualizado em {new Date(selected.updatedAt).toLocaleDateString("pt-BR")}
                      </span>
                    </div>
                    <CardTitle className="text-2xl">{selected.title}</CardTitle>
                    <CardDescription className="mt-2">{selected.description}</CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const blob = new Blob([selected.content], { type: "text/markdown" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${selected.id}.md`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Baixar .md
                  </Button>
                </div>
              </CardHeader>
              <Separator />
              <CardContent className="pt-6">
                <article className="prose prose-sm dark:prose-invert max-w-none prose-headings:font-semibold prose-h1:text-2xl prose-h2:text-xl prose-h3:text-base prose-h2:mt-8 prose-h3:mt-6 prose-table:text-sm prose-pre:bg-muted prose-pre:text-foreground prose-code:text-foreground prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none">
                  <MarkdownRenderer content={selected.content} />
                </article>
              </CardContent>
            </>
          ) : (
            <CardContent className="py-20 text-center">
              <FileText className="h-12 w-12 mx-auto text-muted-foreground/40 mb-3" />
              <p className="text-muted-foreground">Selecione um documento à esquerda</p>
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}

/**
 * Renderizador simples de markdown — sem dependência externa.
 * Cobre headings, listas, tabelas, code blocks, inline code, bold, italic, links e parágrafos.
 */
function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.split("\n");
  const out: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  const inline = (text: string): React.ReactNode => {
    // code inline
    const parts: React.ReactNode[] = [];
    let remaining = text;
    let idx = 0;
    while (remaining.length) {
      const codeMatch = remaining.match(/`([^`]+)`/);
      const boldMatch = remaining.match(/\*\*([^*]+)\*\*/);
      const linkMatch = remaining.match(/\[([^\]]+)\]\(([^)]+)\)/);

      const candidates = [
        { match: codeMatch, type: "code" as const },
        { match: boldMatch, type: "bold" as const },
        { match: linkMatch, type: "link" as const },
      ].filter((c) => c.match);

      if (!candidates.length) {
        parts.push(remaining);
        break;
      }
      candidates.sort((a, b) => (a.match!.index ?? 0) - (b.match!.index ?? 0));
      const first = candidates[0];
      const m = first.match!;
      const start = m.index ?? 0;
      if (start > 0) parts.push(remaining.slice(0, start));
      if (first.type === "code") {
        parts.push(
          <code key={`i${idx++}`} className="bg-muted px-1 py-0.5 rounded text-xs font-mono">
            {m[1]}
          </code>,
        );
      } else if (first.type === "bold") {
        parts.push(<strong key={`i${idx++}`}>{m[1]}</strong>);
      } else if (first.type === "link") {
        parts.push(
          <a
            key={`i${idx++}`}
            href={m[2]}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            {m[1]}
          </a>,
        );
      }
      remaining = remaining.slice(start + m[0].length);
    }
    return parts;
  };

  while (i < lines.length) {
    const line = lines[i];

    // Code block
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      out.push(
        <pre
          key={key++}
          className="bg-muted border border-border rounded-md p-3 overflow-x-auto text-xs my-3"
        >
          <code className={`language-${lang}`}>{buf.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    // Headings
    if (line.startsWith("### ")) {
      out.push(
        <h3 key={key++} className="text-base font-semibold mt-6 mb-2">
          {inline(line.slice(4))}
        </h3>,
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      out.push(
        <h2 key={key++} className="text-xl font-semibold mt-8 mb-3 pb-1 border-b border-border">
          {inline(line.slice(3))}
        </h2>,
      );
      i++;
      continue;
    }
    if (line.startsWith("# ")) {
      out.push(
        <h1 key={key++} className="text-2xl font-bold mt-6 mb-3">
          {inline(line.slice(2))}
        </h1>,
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^---+\s*$/.test(line)) {
      out.push(<hr key={key++} className="my-6 border-border" />);
      i++;
      continue;
    }

    // Table
    if (line.includes("|") && lines[i + 1]?.match(/^\s*\|?[\s\-:|]+\|?\s*$/)) {
      const headers = line
        .split("|")
        .map((c) => c.trim())
        .filter(Boolean);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|")) {
        const cells = lines[i]
          .split("|")
          .map((c) => c.trim())
          .filter((_, idx, arr) => !(idx === 0 && arr[0] === "") && !(idx === arr.length - 1 && arr[arr.length - 1] === ""));
        rows.push(cells);
        i++;
      }
      out.push(
        <div key={key++} className="overflow-x-auto my-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                {headers.map((h, idx) => (
                  <th key={idx} className="text-left px-3 py-2 font-semibold">
                    {inline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b border-border last:border-0">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 align-top">
                      {inline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Lists
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      out.push(
        <ul key={key++} className="list-disc pl-6 space-y-1 my-3">
          {items.map((it, idx) => (
            <li key={idx}>{inline(it)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      out.push(
        <ol key={key++} className="list-decimal pl-6 space-y-1 my-3">
          {items.map((it, idx) => (
            <li key={idx}>{inline(it)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) {
        buf.push(lines[i].slice(2));
        i++;
      }
      out.push(
        <blockquote
          key={key++}
          className="border-l-4 border-primary/40 pl-4 py-1 my-3 text-muted-foreground italic"
        >
          {inline(buf.join(" "))}
        </blockquote>,
      );
      continue;
    }

    // Empty line
    if (line.trim() === "") {
      i++;
      continue;
    }

    // Paragraph
    out.push(
      <p key={key++} className="my-3 leading-relaxed">
        {inline(line)}
      </p>,
    );
    i++;
  }

  return <>{out}</>;
}
