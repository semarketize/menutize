

## Adicionar Security Headers

### O que são Security Headers

São cabeçalhos HTTP que instruem o navegador a aplicar proteções extras contra ataques como XSS, clickjacking, sniffing de MIME type e injeção de conteúdo. Não afetam a aparência nem o funcionamento da aplicação — apenas reforçam a segurança.

### Headers a adicionar

| Header | Valor | Proteção |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | Impede o navegador de adivinhar o tipo do arquivo (MIME sniffing) |
| `X-Frame-Options` | `DENY` | Bloqueia que seu site seja embutido em iframe de terceiros (clickjacking) |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Controla quais dados de URL são enviados em requisições externas |
| `X-XSS-Protection` | `1; mode=block` | Camada extra de proteção contra XSS em navegadores antigos |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | Desativa acesso a câmera, microfone e GPS (não usados pela aplicação) |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Força HTTPS por 2 anos |

### Alteração

**`vercel.json`** — Adicionar um bloco de headers global (`source: "/(.*)"`) com todos os security headers acima, mantendo o bloco existente de cache para assets.

### Impacto

- Zero impacto nas funcionalidades existentes
- Melhora significativa na nota de segurança (ex: securityheaders.com)
- Os headers são aplicados automaticamente a todas as respostas servidas pela Vercel

