## Objetivo
Garantir que nenhum arquivo `.env` ou material sensível (chaves, tokens, certificados) seja versionado no GitHub.

## Diagnóstico
- `.gitignore` atual **não** ignora `.env` nem variantes (`.env.local`, `.env.production`, etc.).
- Existe um `.env` no projeto contendo **apenas** variáveis públicas geradas automaticamente pelo Lovable Cloud:
  - `VITE_SUPABASE_PROJECT_ID`
  - `VITE_SUPABASE_PUBLISHABLE_KEY` (chave pública/anon — segura por design)
  - `VITE_SUPABASE_URL`
- Nenhum segredo real (service role, Pagar.me secret, Mercado Pago access token, etc.) foi encontrado em arquivos versionados — todos vivem em **Lovable Cloud → Secrets** e só são lidos por Edge Functions no servidor.
- Conclusão: o risco hoje é **baixo**, mas adicionar as regras é boa higiene para impedir que um futuro `.env.local` com segredo real vaze.

## Mudanças propostas (apenas em `.gitignore`)
Acrescentar, ao final do arquivo, um bloco dedicado:

```gitignore
# Environment & secrets
.env
.env.*
!.env.example
*.pem
*.key
*.pfx
*.p12
*.cer
*.crt
secrets.json
.secrets/
.credentials
service-account*.json
gcp-key*.json
firebase-adminsdk*.json
```

Notas:
- A exceção `!.env.example` permite manter um arquivo de template (caso seja criado no futuro) versionado.
- Padrões de chaves cobrem os formatos mais comuns (PEM, PFX/PKCS12, certificados, JSONs de service account).
- O `.env` que existe hoje continuará no working tree, **não será removido**, apenas deixará de ser rastreado em commits futuros se ainda não estiver indexado. Caso o GitHub já tenha o arquivo versionado, será necessário um `git rm --cached .env` posterior — comando que **não é executado por mim**, e que sinalizo abaixo.

## O que eu NÃO vou alterar
- `.env` em si (gerado automaticamente pelo Lovable; nunca deve ser editado manualmente).
- Qualquer arquivo de código ou configuração de build.
- Nenhum segredo no Lovable Cloud.

## Ação manual recomendada (você executa)
Se ao olhar seu repositório no GitHub o arquivo `.env` aparecer lá:
1. Clone o repo localmente.
2. Rode: `git rm --cached .env` e dê commit.
3. Faça push. Isso remove o arquivo do histórico futuro mantendo-o local.
4. (Opcional, mais agressivo) Use `git filter-repo` para limpar o histórico antigo se quiser apagar versões anteriores do `.env` já versionadas.

Como o `.env` atual só contém a chave **publicável** (anon key), mesmo que ela tenha sido exposta, **não é um incidente de segurança**. Mas se quiser zerar dúvidas, posso te orientar a rodar `rotate_api_keys` depois.

## Verificação pós-mudança
- Reabrir `.gitignore` e conferir o bloco adicionado.
- Confirmar que `git status` (executado por você localmente) deixa de mostrar `.env` como rastreável após `git rm --cached`.
