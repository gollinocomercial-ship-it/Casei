# Cartão pelo PagBank

O convidado digita o cartão no site. O SDK do PagBank criptografa os dados no navegador, e só o texto cifrado chega à função `pagar-cartao`. A função cobra o valor gravado no banco e, se o pagamento for aprovado, confirma o pedido sozinha: o presente sai da lista e o recado entra no mural. A função `pagbank-notificacao` recebe as mudanças que chegam depois, como a saída da análise antifraude ou um estorno.

## Configurar (uma vez)

1. Crie a conta PagBank no CNPJ do MEI e gere o **token**: Minha conta → Integrações. Comece pelo sandbox (https://dev.pagbank.uol.com.br).
2. Aplique a migração `20261213000000_cartao_pagbank.sql` com `supabase db push`.
3. Guarde os segredos e publique as funções:

   ```sh
   supabase secrets set PAGBANK_TOKEN=seu-token PAGBANK_AMBIENTE=sandbox
   supabase functions deploy pagar-cartao
   supabase functions deploy pagbank-notificacao --no-verify-jwt
   ```

   `--no-verify-jwt` é obrigatório na notificação, porque o PagBank não envia login. Ela não confia no conteúdo do aviso: consulta o pedido direto na API do PagBank.
4. Gere a **chave pública** de cartão (uma vez só, com o token):

   ```sh
   curl -X POST https://sandbox.api.pagseguro.com/public-keys \
     -H "Authorization: Bearer SEU_TOKEN" -H "Content-Type: application/json" \
     -d '{"type":"card"}'
   ```

   Cole o valor de `public_key` no painel, em Configurações → Cartão de crédito. Sem essa chave, a opção de cartão não aparece no site.
5. Teste no sandbox com os cartões de teste do PagBank. Depois troque para `PAGBANK_AMBIENTE=producao`, gere o token e a chave pública de produção (a URL é `api.pagseguro.com`) e faça um pagamento real de valor baixo.

## Proteções

- O valor sai do banco (`criar_pedido`) e nunca do navegador.
- São no máximo 5 tentativas de cartão por pedido, para barrar quem testa cartões roubados, além do limite de pedidos por IP.
- Um pedido pago ou em análise não é cobrado de novo.
- O site não guarda o número nem o CVV do cartão.
