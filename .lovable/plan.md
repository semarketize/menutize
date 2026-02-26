

## Problema Identificado

Sua conta (`fazemarcola@gmail.com`, ID: `e9fcfe1e-339f-4fa5-8a73-77b2b0fbcfd4`) nao tem a role `admin` na tabela `user_roles`. A chamada `has_role()` retorna `false`, e o `AdminLayout` redireciona para `/`.

## Plano

1. **Inserir role admin** para seu usuario via migration SQL:
   ```sql
   INSERT INTO public.user_roles (user_id, role)
   VALUES ('e9fcfe1e-339f-4fa5-8a73-77b2b0fbcfd4', 'admin');
   ```

2. **Corrigir o RLS policies** - As policies atuais usam `RESTRICTIVE` (permissive: No). Isso significa que TODAS as policies precisam passar para permitir acesso. Para as tabelas publicas (categories, products, restaurants, orders), as policies de leitura publica devem ser `PERMISSIVE` para que usuarios nao-autenticados tambem possam ler. Vou alterar as policies para usar `PERMISSIVE` onde apropriado.

3. **Fazer logout/login** apos a migration para que o painel admin funcione.

