## Diagnóstico

O erro **"Failed to copy Supabase resources (edge functions or schema) to the new project"** ocorre no passo em que a Lovable clona o backend gerenciado (Lovable Cloud) para o projeto novo. Não é um bug do seu código — é a etapa de provisionamento do Supabase que falhou.

Por que este projeto é mais propenso ao erro:

- **60+ Edge Functions** (`pagarme-*`, `whatsapp-*`, `mercadopago-*`, `superadmin-*`, `auth-email-hook`, `process-email-queue`, etc.), cada uma precisa ser recriada e deployada no destino.
- **Histórico longo de migrations** em `supabase/migrations/` que é reaplicado inteiro no schema novo.
- **`supabase/config.toml` com hook de auth email** (`auth-email-hook`) que exige que a função exista no momento do apply — se a ordem falhar, o remix aborta.
- **Dependências de segredos externos** (Pagar.me, Mercado Pago, Z-API, Meta, Lovable AI) que não são copiadas no remix e podem quebrar o passo de inicialização.
- Falha **transitória** do serviço de provisionamento também é comum.

Como o objetivo é **usar como template para um novo cliente**, o remix é de fato o caminho certo — só precisa passar da etapa de cópia.

## Plano de ação (sem mexer no código)

Como você escolheu apenas ser orientado, este plano é um roteiro para você executar na interface da Lovable. **Nenhum arquivo do projeto será alterado.**

### 1. Retentar o remix 2–3 vezes, espaçadas
Falhas de provisionamento nesse volume de Edge Functions costumam ser transitórias. Aguarde ~2 minutos entre tentativas.

- Se funcionar: siga para o passo 4.
- Se falhar de novo com a mesma mensagem: vá ao passo 2.

### 2. Tente o remix em horário de baixa demanda
Fim de tarde/noite no horário do Pacífico (madrugada no Brasil) costuma ter menos concorrência no provisionador. Se puder, tente entre 23h e 6h (horário de Brasília).

### 3. Abrir suporte da Lovable
Este erro específico exige acesso ao log interno de provisionamento, que não fica visível para nós no editor. Abra suporte com:

- **Print da tela** (o mesmo que você me enviou).
- **URL do projeto de origem** (o atual).
- **Horário aproximado das tentativas** (fuso).
- **Mensagem exata do erro**: "Failed to copy Supabase resources (edge functions or schema) to the new project."
- Mencione que o projeto tem **muitas Edge Functions e migrations** e que provavelmente é timeout/limite do passo de cópia — isso ajuda o time a olhar no lugar certo.

Canais: botão de ajuda no editor da Lovable ou `https://lovable.dev/support`.

### 4. Depois que o remix funcionar — checklist para virar template de cliente

O remix copia código, schema e functions, mas **não** copia segredos nem dados. No projeto remixado você vai precisar:

- **Reconfigurar segredos** (via Settings do novo projeto): `PAGARME_SECRET_KEY`, `PAGARME_PUBLIC_KEY`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PUBLIC_KEY`, `LOVABLE_API_KEY`, `META_APP_SECRET`, credenciais Z-API, `RESEND_API_KEY` (se usar), etc.
- **Reconectar o domínio de e-mail** (`notify.semarketize.com` ou outro por cliente) e reativar o `auth-email-hook`.
- **Criar o primeiro `super_admin`** no novo projeto (o remix não traz usuários).
- **Cadastrar o restaurante inicial** e refazer configurações de pagamento (Pagar.me/Mercado Pago) para o CNPJ do novo cliente.
- **Domínio publicado**: se o cliente terá domínio próprio, configure em Publish Settings do novo projeto.

## Se o suporte confirmar que é limite do projeto

Nesse caso, volte aqui e me diga — aí faz sentido eu preparar um plano de **versão slim para remix** (remover temporariamente Edge Functions e migrations não essenciais para o passo de cópia passar, depois reintroduzir). Isso mexe no projeto e por isso não estou propondo agora.

## Observação importante

Não recomendo tentar "consertar" isso mexendo em `supabase/config.toml`, migrations ou functions no projeto atual só para o remix passar — você arrisca quebrar produção sem garantia de resolver o provisionamento. O caminho seguro é: retentar → suporte → (se preciso) plano slim.
