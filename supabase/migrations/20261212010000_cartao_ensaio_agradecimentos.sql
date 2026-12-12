-- Cartão por link de pagamento, fotos do ensaio (pasta) e checklist de agradecimentos.
-- Cartão: link de valor aberto gerado pela maquininha/app (MEI). O convidado paga o total
-- mostrado no site e cola o código do pedido na descrição. Confirmação continua manual.

-- ---------------------------------------------------------------- config

alter table public.config
    add column link_cartao text not null default '',          -- vazio: a opção de cartão não aparece
    add column taxa_cartao_pct numeric(4, 2) not null default 0
        check (taxa_cartao_pct between 0 and 20),               -- acréscimo repassado ao convidado (0 = o casal absorve)
    add column whatsapp text not null default '',              -- só dígitos com DDI, ex.: 5511999999999
    -- Ensaio na pasta: até 4 fotos [{ "imagem_url": "...", "titulo": "..." }]
    add column ensaio jsonb not null default '[]'
        check (jsonb_typeof(ensaio) = 'array' and jsonb_array_length(ensaio) <= 4);

-- ---------------------------------------------------------------- pedidos

alter table public.pedidos
    add column metodo text not null default 'pix' check (metodo in ('pix', 'cartao')),
    add column agradecido boolean not null default false;

-- ---------------------------------------------------------------- criar_pedido com método

drop function public.criar_pedido(text, jsonb, text, boolean, text, text);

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

    -- No cartão, o total já inclui o acréscimo configurado: é o valor exato que o convidado digita no link.
    if v_metodo = 'cartao' then
        select taxa_cartao_pct into v_taxa from public.config where id = 1;
        v_total := round(v_total * (1 + coalesce(v_taxa, 0) / 100.0))::int;
    end if;

    update public.pedidos set total_centavos = v_total where id = v_pedido;

    return json_build_object('id', v_pedido, 'codigo', v_codigo, 'total_centavos', v_total);
end;
$$;

revoke execute on function public.criar_pedido(text, jsonb, text, boolean, text, text, text) from public;
grant execute on function public.criar_pedido(text, jsonb, text, boolean, text, text, text) to anon, authenticated;
