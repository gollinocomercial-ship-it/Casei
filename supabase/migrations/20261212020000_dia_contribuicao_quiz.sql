-- Informações do dia, perguntas frequentes, presentes por contribuição (valor livre ou vaquinha) e quiz.

-- ---------------------------------------------------------------- config: dia e perguntas

alter table public.config
    -- Programação: [{ "horario": "16h", "titulo": "Cerimônia", "local": "Igreja ...", "endereco": "Rua ..., Cidade" }]
    add column eventos jsonb not null default '[]'
        check (jsonb_typeof(eventos) = 'array' and jsonb_array_length(eventos) <= 6),
    add column traje text not null default '' check (char_length(traje) <= 300),
    -- Paleta sugerida para o traje: ["#8a9a7b", ...]
    add column traje_cores jsonb not null default '[]'
        check (jsonb_typeof(traje_cores) = 'array' and jsonb_array_length(traje_cores) <= 6),
    -- Perguntas frequentes: [{ "pergunta": "...", "resposta": "..." }]
    add column faq jsonb not null default '[]'
        check (jsonb_typeof(faq) = 'array' and jsonb_array_length(faq) <= 20);

-- ---------------------------------------------------------------- itens por contribuição
-- modo 'fixo': preço e estoque, como sempre.
-- modo 'contribuicao': o convidado escolhe o valor. valor_centavos passa a ser o mínimo aceito.
--   Com meta_centavos é uma vaquinha (barra de progresso); sem meta é valor livre.
--   Estoque não se aplica: confirmar e cancelar não mexem nele. Passar da meta é permitido
--   (o dinheiro já caiu na conta); o site só mostra "meta atingida".

alter table public.itens
    add column modo text not null default 'fixo' check (modo in ('fixo', 'contribuicao')),
    add column meta_centavos integer check (meta_centavos between 100 and 10000000),
    -- Valores sugeridos: [{ "rotulo": "Um jantar", "valor_centavos": 15000 }]
    add column sugestoes jsonb not null default '[]'
        check (jsonb_typeof(sugestoes) = 'array' and jsonb_array_length(sugestoes) <= 6);

-- Progresso público das contribuições: percentual e número de pessoas, nunca quanto cada um deu.
create or replace function public.progresso_contribuicoes()
returns table (item_id bigint, arrecadado_centavos bigint, pessoas integer, aguardando integer)
language sql stable security definer set search_path = ''
as $$
    select i.id,
           coalesce(sum(pi.valor_unit_centavos) filter (where p.status = 'confirmado'), 0)::bigint,
           (count(*) filter (where p.status = 'confirmado'))::int,
           (count(*) filter (where p.status = 'pendente'))::int
    from public.itens i
    left join public.pedido_itens pi on pi.item_id = i.id
    left join public.pedidos p on p.id = pi.pedido_id
    where i.ativo and i.modo = 'contribuicao'
    group by i.id
$$;

-- ---------------------------------------------------------------- criar_pedido com valor livre
-- p_itens: [{ "item_id": 1, "quantidade": 2 }] para fixos e [{ "item_id": 7, "valor_centavos": 15000 }] para contribuição.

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
    if v_metodo = 'cartao' and (select link_cartao from public.config where id = 1) = '' then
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

    -- No cartão, o total já inclui o acréscimo configurado: é o valor exato que o convidado digita no link.
    if v_metodo = 'cartao' then
        select taxa_cartao_pct into v_taxa from public.config where id = 1;
        v_total := round(v_total * (1 + coalesce(v_taxa, 0) / 100.0))::int;
    end if;

    update public.pedidos set total_centavos = v_total where id = v_pedido;

    return json_build_object('id', v_pedido, 'codigo', v_codigo, 'total_centavos', v_total);
end;
$$;

-- ---------------------------------------------------------------- confirmar e cancelar ignoram contribuições no estoque

create or replace function public.confirmar_pedido(p_id uuid)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_status text;
    v_faltou text[] := '{}';
    v_linha record;
begin
    if not public.is_admin() then
        raise exception 'Sem permissão.' using errcode = '42501';
    end if;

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

create or replace function public.cancelar_pedido(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
    v_status text;
begin
    if not public.is_admin() then
        raise exception 'Sem permissão.' using errcode = '42501';
    end if;

    select status into v_status from public.pedidos where id = p_id for update;
    if v_status is null then raise exception 'Pedido não encontrado.' using errcode = 'P0001'; end if;
    if v_status = 'cancelado' then return; end if;

    if v_status = 'confirmado' then
        update public.itens i set estoque = i.estoque + pi.quantidade
        from public.pedido_itens pi
        where pi.pedido_id = p_id and pi.item_id = i.id and i.modo = 'fixo';
    end if;

    update public.pedidos set status = 'cancelado', confirmado_em = null, sem_estoque = false where id = p_id;
end;
$$;

-- ---------------------------------------------------------------- quiz
-- Gabarito só o painel lê. O convidado recebe as perguntas sem a resposta e, ao enviar,
-- só a nota total: nunca qual pergunta acertou.

create table public.quiz_perguntas (
    id bigint generated always as identity primary key,
    pergunta text not null check (char_length(pergunta) between 1 and 160),
    opcoes jsonb not null check (jsonb_typeof(opcoes) = 'array' and jsonb_array_length(opcoes) between 2 and 5),
    correta smallint not null check (correta >= 0),
    ordem integer not null default 0,
    check (correta < jsonb_array_length(opcoes))
);

create table public.quiz_tentativas (
    id uuid primary key default gen_random_uuid(),
    nome text not null check (char_length(nome) between 2 and 40),
    acertos integer not null,
    total integer not null,
    oculto boolean not null default false,  -- os noivos escondem nomes indevidos do ranking
    ip_hash text,
    criado_em timestamptz not null default now()
);
create index quiz_tentativas_ranking_idx on public.quiz_tentativas (acertos desc, criado_em);
create unique index quiz_tentativas_nome_idx on public.quiz_tentativas (lower(nome));

alter table public.quiz_perguntas enable row level security;
alter table public.quiz_tentativas enable row level security;
create policy quiz_perguntas_admin on public.quiz_perguntas for all using ((select public.is_admin())) with check ((select public.is_admin()));
create policy quiz_tentativas_admin on public.quiz_tentativas for all using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.listar_quiz()
returns table (id bigint, pergunta text, opcoes jsonb)
language sql stable security definer set search_path = ''
as $$
    select q.id, q.pergunta, q.opcoes from public.quiz_perguntas q order by q.ordem, q.id
$$;

-- p_respostas: { "<id da pergunta>": <índice da opção>, ... }. Devolve só acertos e total.
create or replace function public.responder_quiz(p_nome text, p_respostas jsonb)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_nome text := btrim(coalesce(p_nome, ''));
    v_ip text;
    v_ip_hash text;
    v_total integer;
    v_acertos integer;
begin
    if char_length(v_nome) < 2 or char_length(v_nome) > 40 then
        raise exception 'Informe seu nome (2 a 40 letras).' using errcode = 'P0001';
    end if;
    if jsonb_typeof(p_respostas) <> 'object' then
        raise exception 'Respostas inválidas.' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.quiz_tentativas where lower(nome) = lower(v_nome)) then
        raise exception 'Alguém já respondeu com esse nome. Use seu nome e sobrenome.' using errcode = 'P0001';
    end if;

    -- Folgado de propósito: uma mesa inteira pode estar no mesmo Wi-Fi.
    v_ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1);
    v_ip_hash := case when v_ip = '' then null else encode(extensions.digest(v_ip, 'sha256'), 'hex') end;
    if v_ip_hash is not null and (
        select count(*) from public.quiz_tentativas where ip_hash = v_ip_hash and criado_em > now() - interval '1 hour'
    ) >= 15 then
        raise exception 'Muitas respostas daqui em pouco tempo. Tente mais tarde.' using errcode = 'P0001';
    end if;

    select count(*), count(*) filter (where (p_respostas ->> q.id::text) = q.correta::text)
    into v_total, v_acertos
    from public.quiz_perguntas q;

    if v_total = 0 then
        raise exception 'O quiz ainda não tem perguntas.' using errcode = 'P0001';
    end if;

    insert into public.quiz_tentativas (nome, acertos, total, ip_hash) values (v_nome, v_acertos, v_total, v_ip_hash);
    return json_build_object('acertos', v_acertos, 'total', v_total);
end;
$$;

create or replace function public.ranking_quiz()
returns table (nome text, acertos integer, total integer)
language sql stable security definer set search_path = ''
as $$
    select t.nome, t.acertos, t.total
    from public.quiz_tentativas t
    where not t.oculto
    order by t.acertos desc, t.criado_em
    limit 10
$$;

revoke execute on function public.progresso_contribuicoes() from public;
revoke execute on function public.listar_quiz() from public;
revoke execute on function public.responder_quiz(text, jsonb) from public;
revoke execute on function public.ranking_quiz() from public;
grant execute on function public.progresso_contribuicoes() to anon, authenticated;
grant execute on function public.listar_quiz() to anon, authenticated;
grant execute on function public.responder_quiz(text, jsonb) to anon, authenticated;
grant execute on function public.ranking_quiz() to anon, authenticated;
