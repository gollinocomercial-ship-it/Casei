-- Cartão dentro do site, pelo PagBank (PagSeguro).
-- O navegador criptografa o cartão com a chave pública do PagBank (SDK oficial): número e CVV nunca
-- chegam abertos ao nosso servidor. A Edge Function "pagar-cartao" cobra o valor que o banco calculou
-- e, aprovado, confirma o pedido sozinha. A "pagbank-notificacao" recebe as mudanças que chegam depois
-- (análise antifraude, estorno) e consulta o PagBank antes de acreditar nelas.

-- ---------------------------------------------------------------- config

alter table public.config
    -- Chave pública do PagBank (gerada uma vez com o token da conta). Vazia: a opção de cartão some do site.
    add column pagbank_chave_publica text not null default '';

-- ---------------------------------------------------------------- pedidos

alter table public.pedidos
    add column pagbank_id text,                                 -- ORDE_... do PagBank
    add column pagamento_status text,                           -- PAID, DECLINED, IN_ANALYSIS, CANCELED...
    add column pagamento_mensagem text,                         -- motivo da recusa, para o painel
    add column tentativas_cartao smallint not null default 0;   -- contra teste de cartões roubados
create unique index pedidos_pagbank_idx on public.pedidos (pagbank_id) where pagbank_id is not null;

-- ---------------------------------------------------------------- baixa do pedido, separada da permissão

-- O mesmo trabalho do confirmar_pedido, sem checar quem chama. Só o servidor (service_role) executa:
-- o painel continua passando pelo confirmar_pedido, que exige admin.
create or replace function public.baixar_pedido(p_id uuid)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_status text;
    v_faltou text[] := '{}';
    v_linha record;
begin
    select status into v_status from public.pedidos where id = p_id for update;
    if v_status is null then raise exception 'Pedido não encontrado.' using errcode = 'P0001'; end if;
    if v_status <> 'pendente' then raise exception 'Só pedidos pendentes podem ser confirmados.' using errcode = 'P0001'; end if;

    for v_linha in
        select pi.item_id, pi.quantidade, i.nome, i.estoque
        from public.pedido_itens pi join public.itens i on i.id = pi.item_id
        where pi.pedido_id = p_id and i.modo = 'fixo'
        order by pi.item_id
        for update of i
    loop
        if v_linha.estoque < v_linha.quantidade then
            v_faltou := v_faltou || v_linha.nome;
        end if;
        update public.itens set estoque = greatest(estoque - v_linha.quantidade, 0) where id = v_linha.item_id;
    end loop;

    update public.pedidos
    set status = 'confirmado', confirmado_em = now(), sem_estoque = cardinality(v_faltou) > 0
    where id = p_id;

    return json_build_object('sem_estoque', v_faltou);
end;
$$;

create or replace function public.confirmar_pedido(p_id uuid)
returns json
language plpgsql security definer set search_path = ''
as $$
begin
    if not public.is_admin() then
        raise exception 'Sem permissão.' using errcode = '42501';
    end if;
    return public.baixar_pedido(p_id);
end;
$$;

revoke execute on function public.baixar_pedido(uuid) from public, anon, authenticated;
grant execute on function public.baixar_pedido(uuid) to service_role;

-- ---------------------------------------------------------------- criar_pedido: cartão depende da chave do PagBank

create or replace function public.criar_pedido(
    p_nome text,
    p_itens jsonb,
    p_recado text default null,
    p_anonimo boolean default false,
    p_papel text default 'linho',
    p_letra text default 'classica',
    p_metodo text default 'pix'
)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_nome text := btrim(coalesce(p_nome, ''));
    v_recado text := nullif(btrim(coalesce(p_recado, '')), '');
    v_metodo text := coalesce(p_metodo, 'pix');
    v_ip text;
    v_ip_hash text;
    v_pedido uuid;
    v_codigo text;
    v_total integer := 0;
    v_taxa numeric;
    v_linha record;
    v_valor integer;
    v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
    if char_length(v_nome) < 2 or char_length(v_nome) > 80 then
        raise exception 'Informe seu nome (2 a 80 letras).' using errcode = 'P0001';
    end if;
    if v_recado is not null and char_length(v_recado) > 500 then
        raise exception 'O recado pode ter até 500 caracteres.' using errcode = 'P0001';
    end if;
    if coalesce(p_papel, 'linho') not in ('linho', 'kraft', 'floral', 'noite')
       or coalesce(p_letra, 'classica') not in ('classica', 'manuscrita') then
        raise exception 'Estilo de recado inválido.' using errcode = 'P0001';
    end if;
    if v_metodo not in ('pix', 'cartao') then
        raise exception 'Forma de pagamento inválida.' using errcode = 'P0001';
    end if;
    if v_metodo = 'cartao' and (select pagbank_chave_publica from public.config where id = 1) = '' then
        raise exception 'O pagamento com cartão não está disponível agora.' using errcode = 'P0001';
    end if;
    if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 or jsonb_array_length(p_itens) > 30 then
        raise exception 'Carrinho inválido.' using errcode = 'P0001';
    end if;

    -- Contra flood: no máximo 8 pedidos por hora vindos do mesmo IP.
    v_ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1);
    v_ip_hash := case when v_ip = '' then null else encode(extensions.digest(v_ip, 'sha256'), 'hex') end;
    if v_ip_hash is not null and (
        select count(*) from public.pedidos where ip_hash = v_ip_hash and criado_em > now() - interval '1 hour'
    ) >= 8 then
        raise exception 'Muitos pedidos em pouco tempo. Tente de novo mais tarde.' using errcode = 'P0001';
    end if;

    loop
        v_codigo := 'PI';
        for i in 1..4 loop
            v_codigo := v_codigo || substr(v_alfabeto, 1 + floor(random() * length(v_alfabeto))::int, 1);
        end loop;
        exit when not exists (select 1 from public.pedidos where codigo = v_codigo);
    end loop;

    insert into public.pedidos (codigo, nome, total_centavos, recado, recado_anonimo, recado_papel, recado_letra, ip_hash, metodo)
    values (v_codigo, v_nome, 1, v_recado, coalesce(p_anonimo, false), coalesce(p_papel, 'linho'), coalesce(p_letra, 'classica'), v_ip_hash, v_metodo)
    returning id into v_pedido;

    for v_linha in
        select i.id, i.nome, i.modo, i.valor_centavos, i.estoque,
               sum(coalesce(e.quantidade, 1))::int as quantidade,
               sum(e.valor_centavos)::bigint as valor_livre
        from jsonb_to_recordset(p_itens) as e(item_id bigint, quantidade int, valor_centavos bigint)
        left join public.itens i on i.id = e.item_id and i.ativo
        group by i.id, i.nome, i.modo, i.valor_centavos, i.estoque
    loop
        if v_linha.id is null then
            raise exception 'Um dos presentes não está mais disponível. Atualize a página.' using errcode = 'P0001';
        end if;

        if v_linha.modo = 'contribuicao' then
            -- Valor do convidado: só confere os limites. O mínimo é o valor_centavos do item.
            if v_linha.valor_livre is null or v_linha.valor_livre < v_linha.valor_centavos or v_linha.valor_livre > 10000000 then
                raise exception 'Escolha um valor de pelo menos R$ % para "%".',
                    replace(to_char(v_linha.valor_centavos / 100.0, 'FM9999990.00'), '.', ','), v_linha.nome using errcode = 'P0001';
            end if;
            v_valor := v_linha.valor_livre::int;
            insert into public.pedido_itens (pedido_id, item_id, nome_item, quantidade, valor_unit_centavos)
            values (v_pedido, v_linha.id, v_linha.nome, 1, v_valor);
            v_total := v_total + v_valor;
            continue;
        end if;

        if v_linha.quantidade is null or v_linha.quantidade < 1 then
            raise exception 'Quantidade inválida.' using errcode = 'P0001';
        end if;
        if v_linha.quantidade > v_linha.estoque then
            raise exception '"%" já foi presenteado. Atualize a página.', v_linha.nome using errcode = 'P0001';
        end if;
        insert into public.pedido_itens (pedido_id, item_id, nome_item, quantidade, valor_unit_centavos)
        values (v_pedido, v_linha.id, v_linha.nome, v_linha.quantidade, v_linha.valor_centavos);
        v_total := v_total + v_linha.quantidade * v_linha.valor_centavos;
    end loop;

    -- No cartão, o total já inclui o acréscimo configurado (taxa do PagBank repassada, se o casal quiser).
    if v_metodo = 'cartao' then
        select taxa_cartao_pct into v_taxa from public.config where id = 1;
        v_total := round(v_total * (1 + coalesce(v_taxa, 0) / 100.0))::int;
    end if;

    update public.pedidos set total_centavos = v_total where id = v_pedido;

    return json_build_object('id', v_pedido, 'codigo', v_codigo, 'total_centavos', v_total);
end;
$$;
