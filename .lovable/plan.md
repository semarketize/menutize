

## Configuração para Deploy na Vercel

### O que precisa ser feito

Como o projeto é uma SPA (Single Page Application) com React Router, a Vercel precisa de um arquivo de configuração para redirecionar todas as rotas para `index.html`. Sem isso, qualquer rota diferente de `/` retorna 404.

### Plano

**1. Criar `vercel.json` na raiz do projeto**

Arquivo de configuração com rewrite rule para SPA:
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

**2. Passos na Vercel (manual, feito por você)**

1. Acesse [vercel.com](https://vercel.com) e conecte o repositório Git do projeto
2. Na configuração do projeto:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Aponte o domínio `menutize.minhavitrinedigital.com.br`:
   - Na Vercel: **Settings → Domains → Add** → digite o domínio
   - No seu provedor DNS: crie um **CNAME** apontando para `cname.vercel-dns.com`
   - Remova qualquer registro A/CNAME antigo conflitante para esse subdomínio
4. A Vercel provisiona SSL automaticamente após verificação DNS

### Detalhe técnico

O único arquivo a criar no código é o `vercel.json`. Todo o resto é configuração externa na plataforma Vercel e no provedor DNS.

