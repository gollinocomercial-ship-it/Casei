-- Confirmação de presença (RSVP) e "onde eu sento".
-- Os noivos cadastram os convites (um por família ou casal) com os nomes de quem vai e a mesa.
-- Caminho principal: o link do convite (/?convite=K7P2QX), mandado no WhatsApp, abre o convite e
-- deixa responder e mudar a resposta quantas vezes quiser.
-- Plano B: quem perdeu o link busca pelo nome e sobrenome. A busca só deixa responder um convite
-- ainda sem resposta e mostra os outros nomes do convite abreviados ("Ana S."); para mudar uma
-- resposta é preciso o link. Restrição alimentar e mensagem nunca aparecem na busca.

create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------- config

alter table public.config
    -- Último dia para responder (horário de Brasília). Vazio: aberto até a festa.
    add column presenca_ate date,
    -- Mostra a mesa antes do dia da festa (no dia ela aparece sozinha).
    add column mesas_visiveis boolean not null default false;

-- ---------------------------------------------------------------- tabelas

-- "José  Antônio" → "jose antonio": sem acento, minúsculo, espaços simples.
create or replace function public.nome_busca(p text)
returns text
language sql stable set search_path = ''
as $$ select btrim(regexp_replace(lower(extensions.unaccent(coalesce(p, ''))), '\s+', ' ', 'g')) $$;

create table public.convites (
    id uuid primary key default gen_random_uuid(),
    codigo text not null unique check (codigo ~ '^[A-Z2-9]{6}$'),
    rotulo text not null default '' check (char_length(rotulo) <= 80), -- "Família Souza"; vazio: os nomes
    mesa text check (mesa is null or char_length(mesa) between 1 and 30),
    mensagem text check (char_length(mensagem) <= 500),
    respondido_em timestamptz,
    criado_em timestamptz not null default now()
);

create table public.convidados (
    id uuid primary key default gen_random_uuid(),
    convite_id uuid not null references public.convites (id) on delete cascade,
    nome text not null check (char_length(btrim(nome)) between 2 and 80),
    nome_busca text not null default '',
    presenca boolean, -- null: sem resposta
    restricao text check (char_length(restricao) <= 120),
    ordem smallint not null default 0
);
create index convidados_convite_idx on public.convidados (convite_id, ordem);
create index convidados_busca_idx on public.convidados (nome_busca);

create or replace function public.convidados_normaliza()
returns trigger
language plpgsql set search_path = ''
as $$
begin
    new.nome := btrim(regexp_replace(new.nome, '\s+', ' ', 'g'));
    new.nome_busca := public.nome_busca(new.nome);
    return new;
end;
$$;
create trigger convidados_normaliza before insert or update of nome on public.convidados
    for each row execute function public.convidados_normaliza();

-- Cada resposta fica guardada, para os noivos verem o que mudou.
create table public.convite_respostas (
    id bigint generated always as identity primary key,
    convite_id uuid not null references public.convites (id) on delete cascade,
    dados jsonb not null,
    via text not null check (via in ('link', 'busca')),
    criado_em timestamptz not null default now()
);
create index convite_respostas_idx on public.convite_respostas (convite_id, criado_em desc);

-- Freio de busca e de códigos errados, por IP. Só conta chamadas que não terminam em erro
-- (um erro desfaz a transação inteira, contagem junto).
create table public.presenca_tentativas (
    ip_hash text not null,
    criado_em timestamptz not null default now()
);
create index presenca_tentativas_idx on public.presenca_tentativas (ip_hash, criado_em);

alter table public.convites enable row level security;
alter table public.convidados enable row level security;
alter table public.convite_respostas enable row level security;
alter table public.presenca_tentativas enable row level security;
create policy convites_admin on public.convites for all using ((select public.is_admin())) with check ((select public.is_admin()));
create policy convidados_admin on public.convidados for all using ((select public.is_admin())) with check ((select public.is_admin()));
create policy convite_respostas_admin on public.convite_respostas for select using ((select public.is_admin()));
-- presenca_tentativas: ninguém lê nem grava direto.

-- Painel vê as respostas chegando.
alter publication supabase_realtime add table public.convites;

-- ---------------------------------------------------------------- apoio

create or replace function public.presenca_ip()
returns text
language sql stable set search_path = ''
as $$
    select nullif(encode(extensions.digest(
        split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), 'sha256'), 'hex'),
        encode(extensions.digest('', 'sha256'), 'hex'))
$$;

-- Conta uma tentativa e recusa passado o limite da hora.
create or replace function public.presenca_freio(p_limite int)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
    v_ip text := public.presenca_ip();
begin
    if v_ip is null then return; end if;
    if (select count(*) from public.presenca_tentativas where ip_hash = v_ip and criado_em > now() - interval '1 hour') >= p_limite then
        raise exception 'Muitas tentativas daqui em pouco tempo. Tente de novo mais tarde ou fale com os noivos.' using errcode = 'P0001';
    end if;
    insert into public.presenca_tentativas (ip_hash) values (v_ip);
    delete from public.presenca_tentativas where criado_em < now() - interval '1 day';
end;
$$;

create or replace function public.presenca_aberta()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select coalesce((
        select c.presenca_ate is null or (now() at time zone 'America/Sao_Paulo')::date <= c.presenca_ate
        from public.config c where c.id = 1
    ), true)
$$;

create or replace function public.mesas_abertas()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select mesas_visiveis from public.config where id = 1), false) or public.festa_aberta() $$;

-- O site só mostra a seção de presença quando há convites cadastrados.
create or replace function public.presenca_ativa()
returns json
language sql stable security definer set search_path = ''
as $$
    select json_build_object(
        'ativa', exists (select 1 from public.convites),
        'aberta', public.presenca_aberta(),
        'mesas', public.mesas_abertas()
    )
$$;

-- "Ana Souza" → "Ana S."
create or replace function public.nome_curto(p text)
returns text
language sql immutable set search_path = ''
as $$
    select case when position(' ' in p) = 0 then p
                else split_part(p, ' ', 1) || ' ' || left(split_part(p, ' ', array_length(string_to_array(p, ' '), 1)), 1) || '.' end
$$;

-- ---------------------------------------------------------------- convidado

-- Convite completo, para quem tem o link.
create or replace function public.ler_convite(p_codigo text)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_convite public.convites;
begin
    select * into v_convite from public.convites where codigo = upper(btrim(coalesce(p_codigo, '')));
    -- Código errado volta null em vez de erro: um erro desfaria a contagem do freio.
    if v_convite.id is null then
        perform public.presenca_freio(30);
        return null;
    end if;
    return json_build_object(
        'codigo', v_convite.codigo,
        'rotulo', v_convite.rotulo,
        'mensagem', v_convite.mensagem,
        'respondido', v_convite.respondido_em is not null,
        'mesa', case when public.mesas_abertas() then v_convite.mesa end,
        'aberta', public.presenca_aberta(),
        'pode_editar', true,
        'pessoas', coalesce((
            select json_agg(json_build_object('id', g.id, 'nome', g.nome, 'presenca', g.presenca, 'restricao', g.restricao) order by g.ordem, g.nome)
            from public.convidados g where g.convite_id = v_convite.id
        ), '[]'::json)
    );
end;
$$;

-- Busca pelo nome e sobrenome (sem acento, em qualquer ordem, palavras inteiras).
-- Devolve no máximo 3 convites. Só o nome buscado aparece inteiro; os outros, abreviados.
-- Convite já respondido volta sem código nem ids, e sem dizer quem vai: mudar exige o link.
create or replace function public.buscar_convite(p_nome text)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_busca text := public.nome_busca(p_nome);
    v_partes text[];
    v_resultado json;
begin
    v_partes := string_to_array(v_busca, ' ');
    if coalesce(array_length(v_partes, 1), 0) < 2 or char_length(replace(v_busca, ' ', '')) < 5 then
        raise exception 'Escreva seu nome e sobrenome, como no convite.' using errcode = 'P0001';
    end if;
    perform public.presenca_freio(20);

    with achados as (
        select distinct g.convite_id
        from public.convidados g
        where split_part(g.nome_busca, ' ', 1) = v_partes[1]
          and (select bool_and((' ' || g.nome_busca || ' ') like ('% ' || p || ' %')) from unnest(v_partes) p)
        limit 4
    )
    select json_agg(json_build_object(
        'codigo', case when c.respondido_em is null then c.codigo end,
        'respondido', c.respondido_em is not null,
        'pessoas', (
            select json_agg(json_build_object(
                'id', case when c.respondido_em is null then g.id end,
                'nome', case when split_part(g.nome_busca, ' ', 1) = v_partes[1]
                               and (select bool_and((' ' || g.nome_busca || ' ') like ('% ' || p || ' %')) from unnest(v_partes) p)
                             then g.nome else public.nome_curto(g.nome) end
            ) order by g.ordem, g.nome)
            from public.convidados g where g.convite_id = c.id
        )
    ))
    into v_resultado
    from public.convites c
    where c.id in (select convite_id from achados);

    if v_resultado is null then
        return json_build_object('convites', '[]'::json, 'muitos', false, 'aberta', public.presenca_aberta());
    end if;
    -- Nome comum demais: não lista nada, pede o link.
    if json_array_length(v_resultado) > 3 then
        return json_build_object('convites', '[]'::json, 'muitos', true, 'aberta', public.presenca_aberta());
    end if;
    return json_build_object('convites', v_resultado, 'muitos', false, 'aberta', public.presenca_aberta());
end;
$$;

-- p_pessoas: [{ "id": "...", "presenca": true, "restricao": "vegetariano" }, ...]
-- Pela busca (p_via 'busca') só responde convite sem resposta.
create or replace function public.responder_convite(p_codigo text, p_pessoas jsonb, p_mensagem text default null, p_via text default 'link')
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_convite public.convites;
    v_mensagem text := nullif(btrim(coalesce(p_mensagem, '')), '');
    v_linha record;
    v_vem int;
begin
    if coalesce(p_via, 'link') not in ('link', 'busca') then
        raise exception 'Pedido inválido.' using errcode = 'P0001';
    end if;
    select * into v_convite from public.convites where codigo = upper(btrim(coalesce(p_codigo, ''))) for update;
    if v_convite.id is null then
        perform public.presenca_freio(30);
        return json_build_object('erro', 'Não encontramos esse convite. Atualize a página.');
    end if;
    if not public.presenca_aberta() then
        raise exception 'O prazo para confirmar já passou. Fale com os noivos.' using errcode = 'P0001';
    end if;
    if p_via = 'busca' and v_convite.respondido_em is not null then
        raise exception 'Esse convite já foi respondido. Para mudar, use o link do convite ou fale com os noivos.' using errcode = 'P0001';
    end if;
    if v_mensagem is not null and char_length(v_mensagem) > 500 then
        raise exception 'A mensagem pode ter até 500 caracteres.' using errcode = 'P0001';
    end if;
    if jsonb_typeof(p_pessoas) <> 'array' or jsonb_array_length(p_pessoas) = 0 then
        raise exception 'Responda por pelo menos uma pessoa.' using errcode = 'P0001';
    end if;

    for v_linha in select * from jsonb_to_recordset(p_pessoas) as e(id uuid, presenca boolean, restricao text) loop
        if v_linha.presenca is null then
            raise exception 'Marque se cada pessoa vai ou não.' using errcode = 'P0001';
        end if;
        if char_length(coalesce(v_linha.restricao, '')) > 120 then
            raise exception 'A restrição alimentar pode ter até 120 caracteres.' using errcode = 'P0001';
        end if;
        update public.convidados
        set presenca = v_linha.presenca,
            restricao = case when v_linha.presenca then nullif(btrim(coalesce(v_linha.restricao, '')), '') end
        where id = v_linha.id and convite_id = v_convite.id;
        if not found then
            raise exception 'Essa pessoa não está no convite. Atualize a página.' using errcode = 'P0001';
        end if;
    end loop;

    if exists (select 1 from public.convidados where convite_id = v_convite.id and presenca is null) then
        raise exception 'Responda por todas as pessoas do convite.' using errcode = 'P0001';
    end if;

    update public.convites set mensagem = v_mensagem, respondido_em = now() where id = v_convite.id;
    insert into public.convite_respostas (convite_id, dados, via)
    values (v_convite.id, jsonb_build_object('pessoas', p_pessoas, 'mensagem', v_mensagem), p_via);

    select count(*) filter (where presenca) into v_vem from public.convidados where convite_id = v_convite.id;
    return json_build_object('vem', v_vem);
end;
$$;

-- "Onde eu sento": nome e sobrenome → mesa. Só com as mesas liberadas (no dia, ou antes se os noivos quiserem).
create or replace function public.onde_sento(p_nome text)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_busca text := public.nome_busca(p_nome);
    v_partes text[];
    v_resultado json;
begin
    if not public.mesas_abertas() then
        raise exception 'As mesas aparecem aqui no dia da festa.' using errcode = 'P0001';
    end if;
    v_partes := string_to_array(v_busca, ' ');
    if coalesce(array_length(v_partes, 1), 0) < 2 then
        raise exception 'Escreva seu nome e sobrenome.' using errcode = 'P0001';
    end if;
    perform public.presenca_freio(40);

    select json_agg(json_build_object('nome', g.nome, 'mesa', c.mesa) order by g.nome)
    into v_resultado
    from (
        select g.* from public.convidados g
        where split_part(g.nome_busca, ' ', 1) = v_partes[1]
          and (select bool_and((' ' || g.nome_busca || ' ') like ('% ' || p || ' %')) from unnest(v_partes) p)
        limit 5
    ) g
    join public.convites c on c.id = g.convite_id;

    return coalesce(v_resultado, '[]'::json);
end;
$$;

revoke execute on function public.presenca_freio(int) from public, anon, authenticated;
revoke execute on function public.ler_convite(text) from public;
revoke execute on function public.buscar_convite(text) from public;
revoke execute on function public.responder_convite(text, jsonb, text, text) from public;
revoke execute on function public.onde_sento(text) from public;
revoke execute on function public.presenca_aberta() from public;
revoke execute on function public.mesas_abertas() from public;
revoke execute on function public.presenca_ativa() from public;
grant execute on function public.ler_convite(text) to anon, authenticated;
grant execute on function public.buscar_convite(text) to anon, authenticated;
grant execute on function public.responder_convite(text, jsonb, text, text) to anon, authenticated;
grant execute on function public.onde_sento(text) to anon, authenticated;
grant execute on function public.presenca_aberta() to anon, authenticated;
grant execute on function public.mesas_abertas() to anon, authenticated;
grant execute on function public.presenca_ativa() to anon, authenticated;

-- ---------------------------------------------------------------- painel

-- Cria um convite com os nomes. Gera o código.
create or replace function public.criar_convite(p_rotulo text, p_nomes text[], p_mesa text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
    v_id uuid;
    v_codigo text;
    v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_nomes text[];
begin
    if not public.is_admin() then
        raise exception 'Sem permissão.' using errcode = '42501';
    end if;
    select array_agg(btrim(n)) into v_nomes from unnest(p_nomes) n where char_length(btrim(n)) >= 2;
    if coalesce(array_length(v_nomes, 1), 0) = 0 then
        raise exception 'O convite precisa de pelo menos um nome.' using errcode = 'P0001';
    end if;
    loop
        v_codigo := '';
        for i in 1..6 loop
            v_codigo := v_codigo || substr(v_alfabeto, 1 + floor(random() * length(v_alfabeto))::int, 1);
        end loop;
        exit when not exists (select 1 from public.convites where codigo = v_codigo);
    end loop;
    insert into public.convites (codigo, rotulo, mesa)
    values (v_codigo, left(btrim(coalesce(p_rotulo, '')), 80), nullif(btrim(coalesce(p_mesa, '')), ''))
    returning id into v_id;
    insert into public.convidados (convite_id, nome, ordem)
    select v_id, n, (o - 1)::smallint from unnest(v_nomes) with ordinality as t(n, o);
    return v_id;
end;
$$;

revoke execute on function public.criar_convite(text, text[], text) from public, anon;
grant execute on function public.criar_convite(text, text[], text) to authenticated;
