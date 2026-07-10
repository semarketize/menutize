
## Objetivo

Permitir que cada restaurante conecte o **próprio domínio** (ex: `cardapio.pizzariadojoao.com.br` ou `pizzariadojoao.com.br`) ao cardápio público, com SSL automático, sem alterar o painel admin nem o backend.

Já existe roteiro em `src/docs/dominio-personalizado.ts` — este plano executa esse roadmap com escolhas técnicas fixadas.

---

## Arquitetura escolhida

- **Provedor de SSL/Custom Hostname:** Cloudflare for SaaS (plano Free, até 100 hostnames — grátis).
- **Origem:** o próprio Lovable Hosting já entrega o SPA. Cloudflare fica na frente como proxy TLS e roteia por `Host` header para a origem `menutize.minhavitrinedigital.com.br`.
- **Resolução do restaurante:** feita no **frontend** (React), lendo `window.location.hostname` e consultando `restaurants_public` por hostname. Sem SSR, sem middleware — mantém a stack Vite atual intacta.
- **Painel admin:** continua em `menutize.minhavitrinedigital.com.br/admin`. Domínio próprio serve **apenas o cardápio público** (rota `/`).

---

## Backend — o que vou criar

### 1. Tabela `restaurant_domains`
```
restaurant_id, hostname (único), status (pending|verifying|active|failed|offline),
verification_token, ssl_issued_at, last_verified_at, error_message, is_primary
```
+ RLS: admin do restaurante gerencia os seus; público pode ler `hostname → restaurant_id` (para o resolver do frontend).

### 2. Edge Functions
- `custom-domain-add` — valida hostname, cria row `pending`, chama Cloudflare API criando o Custom Hostname, devolve as instruções DNS (CNAME + TXT de verificação).
- `custom-domain-verify` — chamada pelo botão "Verificar agora" no painel. Consulta status na API do Cloudflare, atualiza `status`.
- `custom-domain-remove` — desativa no Cloudflare e apaga a row.
- `custom-domain-cron` (diário) — reverifica os `active` e marca `offline` se DNS quebrou; alerta o admin.

Todas guardam o `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ZONE_ID` como secrets.

### 3. View pública `restaurant_domains_public`
Exposta ao `anon`, só devolve `hostname, restaurant_id, is_primary` de domínios `active`. Cache no cliente por 5 min via React Query.

---

## Frontend — o que vou criar

### 1. Resolver de hostname (`src/lib/custom-domain-resolver.ts`)
No boot do app: se `hostname` não é o domínio da plataforma nem `localhost`, consulta a view pública, obtém o `restaurant_id/slug` e renderiza direto o `PublicMenu` desse restaurante. Se não encontrar, mostra tela "Domínio não configurado".

### 2. Página `Configurações → Domínio` (dentro do painel admin)
- Input do hostname + botão "Conectar domínio".
- Card com instruções DNS copiáveis (CNAME + TXT).
- Status em tempo real: `pending → verifying → active` (com Realtime).
- Botão "Verificar agora" e "Remover domínio".
- Aviso claro: "O painel admin continua em menutize.minhavitrinedigital.com.br".

### 3. SEO
- `<link rel="canonical">` apontando para o domínio próprio quando existe.
- Redirect 301 de `/menu/<slug>` → `https://dominio-do-cliente/` quando o restaurante tem domínio ativo primário.

---

## Passo a passo para VOCÊ (fora do código) — feito uma única vez

Você vai fazer isso **1 vez, para toda a plataforma**. Depois, cada novo cliente só configura DNS (passo do cliente, mais abaixo).

### Etapa A — Criar conta Cloudflare (5 min, grátis)
1. Vá em `https://dash.cloudflare.com/sign-up` e crie uma conta com o email da sua empresa.
2. Confirme o email.

### Etapa B — Adicionar o domínio da plataforma no Cloudflare (10 min)
Precisamos de **um domínio seu** no Cloudflare para servir como "zone fallback" do SaaS. Use `minhavitrinedigital.com.br` (o que já está em produção).
1. No dashboard Cloudflare, clique **Add a site**.
2. Digite `minhavitrinedigital.com.br` → **Continue** → escolha o plano **Free**.
3. Cloudflare vai listar os DNS records atuais. Confirme que aparecem `menutize` e outros que você já usa. Clique **Continue**.
4. Cloudflare mostra 2 nameservers (algo como `xxx.ns.cloudflare.com`). **Copie-os.**
5. Vá no seu registrador de domínio (onde você comprou o `.com.br` — provavelmente Registro.br ou Hostinger) e substitua os nameservers atuais pelos que o Cloudflare deu. **Salve.**
6. Aguarde até 24h (geralmente propaga em ~1h). Cloudflare vai enviar email quando estiver ativo.

> **Atenção:** durante a propagação o site continua funcionando normalmente. Cloudflare apenas passa a responder pelo DNS.

### Etapa C — Ativar Cloudflare for SaaS (5 min, grátis até 100 hostnames)
1. Com o domínio ativo no Cloudflare, entre nele no dashboard.
2. Menu lateral → **SSL/TLS → Custom Hostnames**.
3. Clique **Enable Cloudflare for SaaS**. Aceite os termos (é grátis).
4. Em **Fallback Origin**, digite: `menutize.minhavitrinedigital.com.br` → **Add Fallback Origin**.
5. Cloudflare vai pedir para você criar um CNAME de validação. Como o domínio já está no Cloudflare, ele cria sozinho — só clique **Confirm**.
6. Espere até aparecer status **Active** no Fallback Origin (leva de 15 min a 2h).

### Etapa D — Criar API Token do Cloudflare (5 min)
1. Canto superior direito → **My Profile → API Tokens → Create Token**.
2. Template **"Custom token"** com estas permissões:
   - Zone → **SSL and Certificates** → Edit
   - Zone → **Zone Settings** → Read
   - Zone → **DNS** → Edit
   - Zone Resources → Include → Specific zone → `minhavitrinedigital.com.br`
3. **Continue → Create Token**. Copie o token (só aparece 1 vez).
4. No mesmo domínio no Cloudflare, no menu lateral **Overview**, copie o **Zone ID** (canto direito da tela).

### Etapa E — Salvar credenciais no Lovable (2 min)
Me devolva aqui no chat só uma frase: *"prontos"*. Eu vou abrir o formulário seguro pedindo:
- `CLOUDFLARE_API_TOKEN` (o token da Etapa D)
- `CLOUDFLARE_ZONE_ID` (o Zone ID da Etapa D)

**Não cole aqui no chat.** O formulário guarda de forma segura.

### Etapa F — Ativar a funcionalidade
Depois que os secrets estiverem salvos, eu executo a migration, subo as Edge Functions e a tela nova. Você testa conectando um domínio de teste seu.

---

## Passo a passo para O CLIENTE do restaurante (depois de tudo pronto)

Isso é o que vai virar tutorial dentro do painel. Fluxo real:

1. Cliente compra um domínio (Registro.br, Hostinger, GoDaddy — onde quiser). Ex: `pizzariadojoao.com.br`.
2. Cliente entra em **Configurações → Domínio** no painel dele.
3. Digita `cardapio.pizzariadojoao.com.br` (recomendamos subdomínio, mais simples).
4. Tela mostra:
   ```
   No seu provedor de domínio, crie este registro:
   Tipo: CNAME
   Nome: cardapio
   Valor: menutize-saas.minhavitrinedigital.com.br
   TTL: automático

   E este registro de verificação:
   Tipo: TXT
   Nome: _cf-custom-hostname.cardapio
   Valor: <token gerado>
   ```
5. Cliente entra no provedor do domínio e cria os 2 registros (interface de cada provedor tem prints no tutorial da tela).
6. Volta no painel, clica **Verificar agora**. Em 30s–5min o status vira **Ativo**.
7. Pronto: `https://cardapio.pizzariadojoao.com.br` já abre o cardápio com SSL.

Para **domínio raiz** (`pizzariadojoao.com.br` sem `cardapio.`), o CNAME não funciona em todos os provedores. Nesse caso o tutorial pede `ALIAS/ANAME` ou o cliente aponta os nameservers do domínio para o Cloudflare (Fase 2 do roadmap).

---

## Custos

| Item | Custo |
|---|---|
| Cloudflare Free (até 100 domínios de cliente) | **R$ 0** |
| Cloudflare for SaaS >100 domínios | R$ 2/domínio/mês (só se passar de 100) |
| Domínio do cliente | pago pelo cliente (~R$ 40/ano no Registro.br) |
| Infraestrutura Lovable atual | inalterada |

Para os seus 4–10 clientes iniciais: **R$ 0 de custo adicional**.

---

## O que NÃO muda

- Painel admin continua em `menutize.minhavitrinedigital.com.br/admin`.
- Backend (Supabase), edge functions, pagamentos, WhatsApp — tudo igual.
- URL `/menu/<slug>` continua funcionando (retrocompatibilidade).
- Slugs amigáveis continuam existindo.
- Todo cliente que **não** quiser domínio próprio segue usando `menutize.minhavitrinedigital.com.br/menu/<slug>` normalmente.

---

## Fases (o que entrego agora × depois)

**Fase 1 (esta implementação):**
- Subdomínios via CNAME (o caso 95% dos clientes vai querer).
- Painel Configurações → Domínio funcional.
- SSL automático.
- Cron de re-verificação diária.

**Fase 2 (depois, quando pedirem):**
- Suporte a domínio raiz (`pizzariadojoao.com.br` sem subdomínio).
- Múltiplos domínios por restaurante.
- Redirect www ↔ root configurável.

**Fase 3 (opcional, futuro):**
- Compra de domínio direto no painel (integração com registrar).

---

## Riscos conhecidos e como mitigo

| Risco | Mitigação |
|---|---|
| Cliente configura DNS errado | Instruções copiáveis + botão "Verificar" com retry + mensagem de erro específica (o Cloudflare devolve o motivo). |
| Cliente apaga o DNS depois | Cron diário marca `offline` e envia email/notificação. |
| Cliente exceder 100 domínios (limite do plano Free) | Alerta interno quando chegarmos a 80. Migrar para Enterprise SaaS (R$ 2/domínio) — trivial, não requer refactor. |
| Cliente quer email no domínio (`pedidos@pizzariadojoao.com.br`) | Fora do escopo. Cloudflare não interfere nos MX — cliente configura email onde quiser. |
| SEO duplicado (cardápio em 2 URLs) | `rel=canonical` para o domínio próprio + 301 de `/menu/<slug>`. |

---

## Ordem de execução (quando aprovar)

1. Migration da tabela + view + RLS + grants.
2. 4 Edge Functions.
3. Resolver de hostname no frontend (`src/lib/custom-domain-resolver.ts` + hook no `App.tsx`).
4. Página `Configurações → Domínio` no admin.
5. `rel=canonical` e redirect 301 no `PublicMenu`.
6. Documentação in-app (tutorial passo-a-passo dentro da tela, com prints de provedores comuns).

Antes do passo 2, vou pedir os 2 secrets (`CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ZONE_ID`). Sem eles, as Edge Functions não sobem.

---

**Confirma que posso começar?** Se sim, avise quando terminar as Etapas A–D acima (Cloudflare configurado + token gerado) — aí eu abro o formulário de secrets e emendo a implementação.
