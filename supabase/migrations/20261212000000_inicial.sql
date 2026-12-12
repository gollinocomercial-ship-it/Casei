-- Lista de presentes Pedro Miguel & Isabella Fedrigo
-- Pix estático direto na conta do casal. Pedido nasce "pendente"; o casal confere o extrato
-- e confirma no painel. Só a confirmação baixa o estoque. Pendentes não reservam nada.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tabelas

create table public.config (
    id smallint primary key default 1 check (id = 1),
    noivo text not null default 'Pedro Miguel',
    noiva text not null default 'Isabella Fedrigo',
    data_casamento timestamptz,
    chave_pix text not null default '',
    tipo_chave text not null default 'cpf' check (tipo_chave in ('cpf', 'cnpj', 'telefone', 'email', 'aleatoria')),
    nome_recebedor text not null default '',  -- como aparece no Pix (até 25 letras, sem acento)
    cidade_recebedor text not null default '', -- até 15 letras
    frase_capa text not null default 'Com carinho, para começar a nossa casa.',
    destino_viagem text not null default '',   -- destino da lua de mel, mostrado no mapa
    item_viagem_id bigint,                     -- qual presente é a cota da lua de mel
    musica_url text,                           -- música ambiente opcional (começa desligada)
    -- Nossa história: [{ "data": "2019", "titulo": "...", "texto": "...", "imagem_url": null }]
    historia jsonb not null default '[]' check (jsonb_typeof(historia) = 'array')
);
insert into public.config (id) values (1);

create table public.itens (
    id bigint generated always as identity primary key,
    nome text not null check (char_length(nome) between 1 and 80),
    descricao text not null default '' check (char_length(descricao) <= 300),
    valor_centavos integer not null check (valor_centavos between 100 and 10000000),
    estoque integer not null default 1 check (estoque >= 0),
    imagem_url text,
    ativo boolean not null default true,
    ordem integer not null default 0,
    criado_em timestamptz not null default now()
);

alter table public.config
    add constraint config_item_viagem_fk foreign key (item_viagem_id) references public.itens (id) on delete set null;

create table public.pedidos (
    id uuid primary key default gen_random_uuid(),
    codigo text not null unique,
    nome text not null check (char_length(nome) between 2 and 80),
    total_centavos integer not null check (total_centavos > 0),
    status text not null default 'pendente' check (status in ('pendente', 'confirmado', 'cancelado')),
    recado text check (char_length(recado) <= 500),
    recado_anonimo boolean not null default false,
    recado_visivel boolean not null default true,
    recado_papel text not null default 'linho' check (recado_papel in ('linho', 'kraft', 'floral', 'noite')),
    recado_letra text not null default 'classica' check (recado_letra in ('classica', 'manuscrita')),
    sem_estoque boolean not null default false, -- confirmado quando o estoque já não dava
    ip_hash text,
    criado_em timestamptz not null default now(),
    confirmado_em timestamptz
);
create index pedidos_status_idx on public.pedidos (status, criado_em desc);
create index pedidos_ip_idx on public.pedidos (ip_hash, criado_em);

create table public.pedido_itens (
    pedido_id uuid not null references public.pedidos (id) on delete cascade,
    item_id bigint not null references public.itens (id),
    nome_item text not null,
    quantidade integer not null check (quantidade between 1 and 50),
    valor_unit_centavos integer not null,
    primary key (pedido_id, item_id)
);
create index pedido_itens_item_idx on public.pedido_itens (item_id);

create table public.admins (
    user_id uuid primary key references auth.users (id) on delete cascade
);

-- ---------------------------------------------------------------- permissões

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

alter table public.config enable row level security;
alter table public.itens enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_itens enable row level security;
alter table public.admins enable row level security;

create policy config_leitura on public.config for select using (true);
create policy config_admin on public.config for update using ((select public.is_admin())) with check ((select public.is_admin()));

create policy itens_leitura on public.itens for select using (ativo or (select public.is_admin()));
create policy itens_admin on public.itens for all using ((select public.is_admin())) with check ((select public.is_admin()));

-- Convidado nunca lê nem grava pedidos direto: só pelas funções abaixo.
create policy pedidos_admin on public.pedidos for all using ((select public.is_admin())) with check ((select public.is_admin()));
create policy pedido_itens_admin on public.pedido_itens for all using ((select public.is_admin())) with check ((select public.is_admin()));
create policy admins_leitura on public.admins for select using (user_id = auth.uid());

-- ---------------------------------------------------------------- convidado

-- Recebe [{ "item_id": 1, "quantidade": 2 }, ...]. Preço e total saem do banco, nunca do navegador.
create or replace function public.criar_pedido(
    p_nome text,
    p_itens jsonb,
    p_recado text default null,
    p_anonimo boolean default false,
    p_papel text default 'linho',
    p_letra text default 'classica'
)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_nome text := btrim(coalesce(p_nome, ''));
    v_recado text := nullif(btrim(coalesce(p_recado, '')), '');
    v_ip text;
    v_ip_hash text;
    v_pedido uuid;
    v_codigo text;
    v_total integer := 0;
    v_linha record;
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

    insert into public.pedidos (codigo, nome, total_centavos, recado, recado_anonimo, recado_papel, recado_letra, ip_hash)
    values (v_codigo, v_nome, 1, v_recado, coalesce(p_anonimo, false), coalesce(p_papel, 'linho'), coalesce(p_letra, 'classica'), v_ip_hash)
    returning id into v_pedido;

    for v_linha in
        select i.id, i.nome, i.valor_centavos, i.estoque, sum(e.quantidade)::int as quantidade
        from jsonb_to_recordset(p_itens) as e(item_id bigint, quantidade int)
        left join public.itens i on i.id = e.item_id and i.ativo
        group by i.id, i.nome, i.valor_centavos, i.estoque
    loop
        if v_linha.id is null then
            raise exception 'Um dos presentes não está mais disponível. Atualize a página.' using errcode = 'P0001';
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

    update public.pedidos set total_centavos = v_total where id = v_pedido;

    return json_build_object('id', v_pedido, 'codigo', v_codigo, 'total_centavos', v_total);
end;
$$;

-- Mural público: só recados de pedidos confirmados; anônimo não expõe o nome.
create or replace function public.listar_mural()
returns table (id uuid, autor text, recado text, data timestamptz, papel text, letra text)
language sql stable security definer set search_path = ''
as $$
    select p.id,
           case when p.recado_anonimo then null else p.nome end,
           p.recado,
           p.confirmado_em,
           p.recado_papel,
           p.recado_letra
    from public.pedidos p
    where p.status = 'confirmado' and p.recado is not null and p.recado_visivel
    order by p.confirmado_em desc
    limit 200
$$;

-- Mapa da lua de mel: quantas cotas já foram confirmadas e quantas ainda restam.
create or replace function public.progresso_viagem()
returns json
language sql stable security definer set search_path = ''
as $$
    select json_build_object(
        'vendidas', coalesce((
            select sum(pi.quantidade)
            from public.pedido_itens pi
            join public.pedidos p on p.id = pi.pedido_id
            where pi.item_id = c.item_viagem_id and p.status = 'confirmado'
        ), 0),
        'restantes', coalesce(i.estoque, 0)
    )
    from public.config c
    left join public.itens i on i.id = c.item_viagem_id and i.ativo
    where c.id = 1
$$;

-- ---------------------------------------------------------------- painel do casal

-- Confirma e baixa o estoque. Se o estoque já não dava (dois pagaram o último item),
-- confirma mesmo assim, deixa em 0 e marca sem_estoque para o painel avisar.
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
        where pi.pedido_id = p_id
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

-- Cancela um pedido. Se já estava confirmado, devolve o estoque.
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
        where pi.pedido_id = p_id and pi.item_id = i.id;
    end if;

    update public.pedidos set status = 'cancelado', confirmado_em = null, sem_estoque = false where id = p_id;
end;
$$;

-- Funções só para quem deve chamar.
revoke execute on function public.criar_pedido(text, jsonb, text, boolean, text, text) from public;
revoke execute on function public.listar_mural() from public;
revoke execute on function public.confirmar_pedido(uuid) from public, anon;
revoke execute on function public.cancelar_pedido(uuid) from public, anon;
revoke execute on function public.progresso_viagem() from public;
grant execute on function public.criar_pedido(text, jsonb, text, boolean, text, text) to anon, authenticated;
grant execute on function public.progresso_viagem() to anon, authenticated;
grant execute on function public.listar_mural() to anon, authenticated;
grant execute on function public.confirmar_pedido(uuid) to authenticated;
grant execute on function public.cancelar_pedido(uuid) to authenticated;

-- Painel recebe pedidos novos em tempo real.
alter publication supabase_realtime add table public.pedidos;

-- ---------------------------------------------------------------- fotos dos presentes

insert into storage.buckets (id, name, public) values ('presentes', 'presentes', true)
on conflict (id) do nothing;

create policy presentes_upload on storage.objects for insert to authenticated
    with check (bucket_id = 'presentes' and (select public.is_admin()));
create policy presentes_update on storage.objects for update to authenticated
    using (bucket_id = 'presentes' and (select public.is_admin()));
create policy presentes_delete on storage.objects for delete to authenticated
    using (bucket_id = 'presentes' and (select public.is_admin()));
