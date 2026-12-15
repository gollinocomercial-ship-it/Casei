-- Mural de fotos da festa.
-- No dia do casamento o convidado tira uma foto pelo site e ela vai direto para o mural, sem aprovação.
-- O navegador reduz a foto (1600 px) e gera uma miniatura (480 px); as duas sobem direto para o bucket
-- público "festa", e o registro_foto_festa põe a foto no mural. Os noivos removem pelo painel.
-- Fora da janela da festa o banco recusa o envio, não só a tela.

-- ---------------------------------------------------------------- config

alter table public.config
    -- Abre a câmera fora do dia da festa, para os noivos testarem. Desligada, vale só a janela da festa.
    add column fotos_festa_liberada boolean not null default false;

-- Janela da festa: do começo do dia do casamento até o meio-dia do dia seguinte, no horário de Brasília.
create or replace function public.festa_aberta()
returns boolean
language sql stable security definer set search_path = ''
as $$
    select coalesce(bool_or(
        c.fotos_festa_liberada
        or (
            c.data_casamento is not null
            and now() >= (date_trunc('day', c.data_casamento at time zone 'America/Sao_Paulo')) at time zone 'America/Sao_Paulo'
            and now() < (date_trunc('day', c.data_casamento at time zone 'America/Sao_Paulo') + interval '1 day 12 hours') at time zone 'America/Sao_Paulo'
        )
    ), false)
    from public.config c
    where c.id = 1
$$;

-- ---------------------------------------------------------------- tabela

create table public.fotos_festa (
    id uuid primary key default gen_random_uuid(),
    -- Nome do arquivo no bucket; a miniatura é o mesmo nome com "-p" antes do ".jpg".
    caminho text not null unique check (caminho ~ '^[0-9a-f-]{36}\.jpg$'),
    autor text check (autor is null or char_length(autor) between 1 and 60),
    criado_em timestamptz not null default now()
);
create index fotos_festa_criado_idx on public.fotos_festa (criado_em desc);

alter table public.fotos_festa enable row level security;
create policy fotos_festa_admin on public.fotos_festa for all
    using ((select public.is_admin())) with check ((select public.is_admin()));

-- Painel vê as fotos chegando em tempo real.
alter publication supabase_realtime add table public.fotos_festa;

-- ---------------------------------------------------------------- arquivos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('festa', 'festa', true, 6291456, array['image/jpeg'])
on conflict (id) do update
    set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Qualquer um envia, só na raiz, só com nome de uuid e só com a festa aberta. Sem política de update:
-- ninguém sobrescreve a foto de outro.
create policy festa_envio on storage.objects for insert to anon, authenticated
    with check (
        bucket_id = 'festa'
        and name ~ '^[0-9a-f-]{36}(-p)?\.jpg$'
        and (select public.festa_aberta())
    );
create policy festa_remocao on storage.objects for delete to authenticated
    using (bucket_id = 'festa' and (select public.is_admin()));

-- ---------------------------------------------------------------- funções

-- Põe no mural uma foto que já subiu para o bucket.
create or replace function public.registrar_foto_festa(p_caminho text, p_autor text)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
    v_autor text := nullif(btrim(coalesce(p_autor, '')), '');
    v_linha public.fotos_festa;
begin
    if not public.festa_aberta() then
        raise exception 'O mural de fotos só abre no dia da festa.' using errcode = 'P0001';
    end if;
    if p_caminho is null or p_caminho !~ '^[0-9a-f-]{36}\.jpg$' then
        raise exception 'Foto inválida.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from storage.objects where bucket_id = 'festa' and name = p_caminho) then
        raise exception 'A foto não chegou. Tente de novo.' using errcode = 'P0001';
    end if;
    -- Freio contra robô: a festa inteira não manda 60 fotos no mesmo minuto.
    if (select count(*) from public.fotos_festa where criado_em > now() - interval '1 minute') >= 60 then
        raise exception 'Muitas fotos chegando agora. Espere um instante e tente de novo.' using errcode = 'P0001';
    end if;

    insert into public.fotos_festa (caminho, autor)
    values (p_caminho, left(v_autor, 60))
    on conflict (caminho) do nothing
    returning * into v_linha;
    if v_linha.id is null then
        select * into v_linha from public.fotos_festa where caminho = p_caminho;
    end if;

    return json_build_object('id', v_linha.id, 'caminho', v_linha.caminho, 'autor', v_linha.autor, 'criado_em', v_linha.criado_em);
end;
$$;

-- O que o site precisa: se a câmera está aberta e as fotos mais recentes.
create or replace function public.mural_festa()
returns json
language sql stable security definer set search_path = ''
as $$
    select json_build_object(
        'aberta', public.festa_aberta(),
        'fotos', coalesce((
            select json_agg(f order by f.criado_em desc)
            from (
                select id, caminho, autor, criado_em
                from public.fotos_festa
                order by criado_em desc
                limit 600
            ) f
        ), '[]'::json)
    )
$$;

grant execute on function public.festa_aberta() to anon, authenticated;
grant execute on function public.registrar_foto_festa(text, text) to anon, authenticated;
grant execute on function public.mural_festa() to anon, authenticated;
