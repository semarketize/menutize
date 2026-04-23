## Paridade 100% com o formulário oficial "Criar Recebedor" da Pagar.me

Refatorar o `RequestActivationWizard` para que o restaurante preencha **exatamente os mesmos campos** que a Pagar.me exige no painel oficial — para que você (super admin), ao receber a solicitação, tenha tudo o que precisa para criar o recebedor sem ter que voltar a pedir nada para o cliente. Cada campo virá explicado para o lojista entender o que é.

### Wizard novo — fluxo dinâmico por tipo de pessoa

**PJ (6 passos):**
1. Tipo de empresa + dados cadastrais
2. Endereço da empresa
3. Sócios (1..N, com sócio responsável marcado)
4. Conta bancária
5. Antecipação e transferências
6. Documentos (anexos)

**PF (5 passos):**
1. Dados pessoais (CPF, nome, nascimento, mãe, ocupação, contato)
2. Endereço residencial
3. Conta bancária
4. Antecipação e transferências
5. Documentos (anexos)

### Campos espelhando o form da Pagar.me

**Empresa (PJ)** — adicionados/ajustados:
- Tipo societário (MEI/EI/LTDA/EIRELI/SA/Outro), data de fundação real, nome fantasia obrigatório
- Faturamento mensal **e** anual reais
- Site/URL (opcional)
- Telefone separado em DDD + número + tipo (celular/fixo) via novo `PhoneFieldGroup`

**Sócios (PJ)** — novo `PartnerListEditor`:
- Lista de 1..N sócios; checkbox "Este é o sócio responsável pela conta" obrigatório em um deles
- Por sócio: nome completo, CPF, nascimento, nome da mãe, e-mail, telefone (DDD/número/tipo), ocupação, % de participação, endereço residencial completo (independente do endereço da empresa)

**Pessoa Física (PF)** — campos completos do form oficial:
- CPF, nome completo, data de nascimento real, nome da mãe, ocupação profissional, e-mail, telefone (DDD/número/tipo), endereço residencial, faturamento mensal estimado

**Endereço** (empresa e pessoal):
- CEP com auto-preenchimento ViaCEP, rua, número, complemento, bairro, cidade, UF, ponto de referência (opcional, sem placeholder "N/A")

**Conta bancária** (`Step3BankAccount` ampliado):
- Banco (lista atual + busca), agência + dígito, conta + dígito, **tipo** (corrente / poupança / corrente conjunta / poupança conjunta — 4 opções da Pagar.me)
- Nome do titular, CPF/CNPJ do titular
- Validação muda de bloqueio para **aviso amarelo** quando o documento do titular difere do principal (a Pagar.me aceita conta de terceiros em casos específicos — manter campo flexível, marcar discrepância no detalhe pro super admin)

**Antecipação e transferências** — novo `AntecipationTransferStep`:
- Antecipação automática? (sim/não)
- Volume mínimo de antecipação (R$)
- Frequência de antecipação (diária/semanal/mensal)
- Frequência de transferência (diária/semanal/mensal) + dia da semana/mês
- Antecipa apenas o necessário para transferência? (toggle)

**Documentos (`Step2Documents`)** — anexos com explicação clara de cada um:
- **Documento de identidade — frente** (RG ou CNH; mostrar exemplo, indicar legibilidade)
- **Documento de identidade — verso**
- **Selfie segurando o documento** (com instruções: rosto e doc visíveis, mesma iluminação, sem cobrir dados)
- **Comprovante de endereço** (até 90 dias; conta de luz/água/telefone/internet)
- **Contrato social ou MEI** (PJ; última alteração consolidada)
- **Comprovante da conta bancária** (extrato/print do app com nome, banco, agência e conta — novo campo)
- **Comprovante de faturamento** (opcional: extrato, faturamento contábil)
- Cada upload com: descrição do que aceitar, exemplo de formato, tamanho máx 1MB

### Detalhe no super admin (`SuperPaymentActivations.tsx`)

Reorganizar as seções para espelhar visualmente os blocos do form da Pagar.me — assim, ao ler de cima a baixo, você preenche o painel oficial na mesma ordem:

1. **Bloco 1 — Tipo de cadastro** (PF/PJ + documento)
2. **Bloco 2 — Dados cadastrais** (empresa OU pessoa)
3. **Bloco 3 — Endereço**
4. **Bloco 4 — Sócios** (lista expandível, sócio responsável destacado)
5. **Bloco 5 — Conta bancária** (badge amarelo se titular ≠ principal)
6. **Bloco 6 — Antecipação/transferências**
7. **Bloco 7 — Documentos** (com botão "Abrir" via signed URL — já existe)

Cada bloco ganha um botão **"Copiar bloco"** que copia só aquele bloco em texto formatado pronto para colar nos campos correspondentes. Continua existindo o **"Copiar JSON resumo"** geral.

### Banco

Sem migração nova. A coluna `payload` (jsonb) em `payment_activation_requests` absorve a estrutura expandida. Adicionamos `payload.version = 2` para diferenciar formato novo do antigo, e o detalhe no super admin renderiza ambos com fallback gracioso.

### Arquivos

**Novos:**
- `src/components/admin/payments/PhoneFieldGroup.tsx`
- `src/components/admin/payments/PartnerListEditor.tsx`
- `src/components/admin/payments/AntecipationTransferStep.tsx`

**Alterados:**
- `src/components/admin/payments/RequestActivationWizard.tsx` — fluxo dinâmico PF (5) / PJ (6), inclui novos passos e campos
- `src/components/admin/payments/Step2Documents.tsx` — anexos com explicação detalhada + comprovante de conta + comprovante de faturamento
- `src/components/admin/payments/Step3BankAccount.tsx` — 4 tipos de conta, validação por aviso
- `src/pages/superadmin/SuperPaymentActivations.tsx` — blocos reorganizados, botão "Copiar bloco" por seção, render de sócios em lista, badge de discrepância

### Fora de escopo

- Migração para coluna nova ou tabela separada de sócios — fica tudo em jsonb por enquanto.
- Webhook automático Pagar.me → marcar `linked` (você cola o `rp_` manualmente).
- Notificação por e-mail/WhatsApp ao restaurante quando aprovado/rejeitado.

### Resultado prático

O lojista preenche um único formulário **fiel** ao que a Pagar.me pede. Você abre o detalhe no painel super admin, copia bloco por bloco para o painel da Pagar.me, cria o recebedor sem ida-e-volta, cola o `rp_…` e a conta dele fica ativa. Sem mais "esqueceu de mandar X".