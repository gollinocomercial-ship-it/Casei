-- Dados de teste e demonstração (os mesmos do modo demonstração do site, mais pedidos no painel).
-- ATENÇÃO: apaga presentes, pedidos e quiz antes de inserir. Rodar só em banco de teste,
-- nunca depois que os convidados começarem a presentear.

begin;

delete from public.pedido_itens;
delete from public.pedidos;
update public.config set item_viagem_id = null where id = 1;
delete from public.itens;
delete from public.quiz_tentativas;
delete from public.quiz_perguntas;

-- ---------------------------------------------------------------- config

update public.config set
    noivo = 'Pedro Miguel',
    noiva = 'Isabella Fedrigo',
    data_casamento = '2027-05-22T16:00:00-03:00',
    chave_pix = 'pedroeisa@exemplo.com',   -- trocar pela chave real antes de divulgar
    tipo_chave = 'email',
    nome_recebedor = 'Pedro Miguel',
    cidade_recebedor = 'Sao Paulo',
    frase_capa = 'Com carinho, para começar a nossa casa.',
    destino_viagem = 'Ilhas gregas',
    pagbank_chave_publica = '',            -- vazio: cartão some do site até configurar o PagBank
    taxa_cartao_pct = 0,
    historia = '[
        {"data": "2018", "titulo": "O primeiro oi", "texto": "Um aniversário de amigos em comum, uma conversa que não acabou mais.", "imagem_url": "/fotos/historia-1.svg"},
        {"data": "2019", "titulo": "O primeiro encontro", "texto": "Um café que virou jantar, que virou caminhada até tarde.", "imagem_url": "/fotos/historia-2.svg"},
        {"data": "2022", "titulo": "A primeira casa", "texto": "Uma sala pequena, muitas plantas e um sofá que mal passou pela porta.", "imagem_url": "/fotos/historia-3.svg"},
        {"data": "2025", "titulo": "O pedido", "texto": "No fim de tarde preferido dela, com um anel escondido no bolso do casaco.", "imagem_url": "/fotos/historia-4.svg"}
    ]',
    ensaio = '[
        {"imagem_url": "/fotos/ensaio-1.svg", "titulo": "Retrato do casal"},
        {"imagem_url": "/fotos/ensaio-2.svg", "titulo": "Mãos e alianças"},
        {"imagem_url": "/fotos/ensaio-3.svg", "titulo": "Rindo juntos"},
        {"imagem_url": "/fotos/ensaio-4.svg", "titulo": "Paisagem do ensaio"}
    ]',
    eventos = '[
        {"horario": "16h", "titulo": "Cerimônia", "local": "Capela Nossa Senhora do Carmo", "endereco": "Rua das Flores, 120, São Paulo, SP"},
        {"horario": "18h", "titulo": "Recepção", "local": "Casa Jardim", "endereco": "Avenida das Palmeiras, 455, São Paulo, SP"}
    ]',
    traje = 'Passeio completo. A cerimônia é ao ar livre: sapatos de salto fino afundam na grama.',
    traje_cores = '["#8a9a7b", "#c9b48f", "#d8c3c0", "#6f7f93"]',
    faq = '[
        {"pergunta": "Posso levar acompanhante?", "resposta": "Os convites são nominais. Se o seu veio com acompanhante, o nome dele já está no convite."},
        {"pergunta": "Crianças são bem-vindas?", "resposta": "Sim! Teremos um espaço com monitoras durante a festa."},
        {"pergunta": "Tem estacionamento?", "resposta": "Sim, com manobrista no local da recepção, sem custo para os convidados."},
        {"pergunta": "Até quando dá para escolher um presente?", "resposta": "A lista fica aberta até o dia do casamento."}
    ]'
where id = 1;

-- ---------------------------------------------------------------- presentes
-- Estoque inicial: os pedidos confirmados abaixo baixam o estoque pelo caminho normal (baixar_pedido).

insert into public.itens (id, nome, descricao, valor_centavos, estoque, imagem_url, ordem, modo, meta_centavos, sugestoes)
overriding system value values
    (1, 'Jogo de copos de cristal', 'Seis copos para os brindes de todo dia.', 12000, 2, '/fotos/presente-1.svg', 0, 'fixo', null, '[]'),
    (2, 'Jogo de panelas', 'Antiaderente, cinco peças, para o primeiro jantar em casa.', 68000, 1, '/fotos/presente-2.svg', 1, 'fixo', null, '[]'),
    (3, 'Jogo de cama queen', 'Percal 400 fios, em tom areia.', 42000, 1, '/fotos/presente-3.svg', 2, 'fixo', null, '[]'),
    (4, 'Cafeteira expresso', 'Para as manhãs começarem bem.', 89000, 1, '/fotos/presente-4.svg', 3, 'fixo', null, '[]'),
    (5, 'Aparelho de jantar', 'Porcelana branca, 30 peças.', 54000, 1, '/fotos/presente-5.svg', 4, 'fixo', null, '[]'),
    (6, 'Jantar na lua de mel', 'Uma noite especial durante a viagem.', 25000, 6, '/fotos/presente-6.svg', 5, 'fixo', null, '[]'),
    (7, 'Passeio de barco', 'Um fim de tarde no mar, na lua de mel.', 38000, 2, '/fotos/presente-7.svg', 6, 'fixo', null, '[]'),
    (8, 'Taças de vinho', 'Quatro taças para as noites a dois.', 16000, 1, '/fotos/presente-8.svg', 7, 'fixo', null, '[]'),
    (9, 'Cota da lua de mel', 'Ajude na viagem com o valor que quiser multiplicar.', 10000, 20, '/fotos/presente-9.svg', 8, 'fixo', null, '[]'),
    (10, 'Geladeira nova', 'A grande da casa nova. Cada um ajuda com quanto quiser.', 5000, 1, null, 10, 'contribuicao', 450000,
        '[{"rotulo": "Uma prateleira", "valor_centavos": 10000}, {"rotulo": "Uma gaveta", "valor_centavos": 25000}, {"rotulo": "A porta", "valor_centavos": 50000}]'),
    (11, 'Contribuição livre', 'Para quem prefere escolher o valor. Vira o que a casa precisar.', 2000, 1, null, 11, 'contribuicao', null,
        '[{"rotulo": "Um café da manhã", "valor_centavos": 8000}, {"rotulo": "Um jantar", "valor_centavos": 15000}, {"rotulo": "Um passeio", "valor_centavos": 30000}]');

select setval(pg_get_serial_sequence('public.itens', 'id'), 11);
update public.config set item_viagem_id = 9 where id = 1;

-- ---------------------------------------------------------------- pedidos

-- p_itens: [[item_id, quantidade_ou_valor], ...]. Para contribuição o segundo número é o valor em centavos.
create function pg_temp.pedido(
    p_codigo text, p_nome text, p_status text, p_metodo text, p_horas_atras numeric,
    p_itens jsonb, p_recado text default null, p_anonimo boolean default false,
    p_papel text default 'linho', p_letra text default 'classica', p_agradecido boolean default false
) returns void language plpgsql as $$
declare
    v_id uuid;
    v_quando timestamptz := now() - make_interval(secs => p_horas_atras * 3600);
    v_linha jsonb;
    v_item public.itens;
    v_total integer := 0;
begin
    insert into public.pedidos (codigo, nome, total_centavos, status, recado, recado_anonimo, recado_papel, recado_letra, metodo, criado_em)
    values (p_codigo, p_nome, 1, 'pendente', p_recado, p_anonimo, p_papel, p_letra, p_metodo, v_quando)
    returning id into v_id;

    for v_linha in select * from jsonb_array_elements(p_itens) loop
        select * into v_item from public.itens where id = (v_linha ->> 0)::bigint;
        if v_item.modo = 'contribuicao' then
            insert into public.pedido_itens values (v_id, v_item.id, v_item.nome, 1, (v_linha ->> 1)::int);
            v_total := v_total + (v_linha ->> 1)::int;
        else
            insert into public.pedido_itens values (v_id, v_item.id, v_item.nome, (v_linha ->> 1)::int, v_item.valor_centavos);
            v_total := v_total + (v_linha ->> 1)::int * v_item.valor_centavos;
        end if;
    end loop;
    update public.pedidos set total_centavos = v_total where id = v_id;

    if p_status = 'confirmado' then
        perform public.baixar_pedido(v_id);
        update public.pedidos
        set confirmado_em = v_quando + interval '3 hours', agradecido = p_agradecido,
            pagbank_id = case when p_metodo = 'cartao' then 'ORDE_TESTE_' || p_codigo end,
            pagamento_status = case when p_metodo = 'cartao' then 'PAID' end
        where id = v_id;
    elsif p_status = 'cancelado' then
        update public.pedidos set status = 'cancelado' where id = v_id;
    end if;
end;
$$;

-- Confirmados, com recado no mural
select pg_temp.pedido('PIVC4K', 'Vó Cida', 'confirmado', 'pix', 400, '[[3, 1]]',
    'Meus netos queridos, que Deus abençoe essa união. O segredo é paciência e muito café na mesa.', false, 'noite', 'classica', true);
select pg_temp.pedido('PITL7M', 'Tia Lúcia', 'confirmado', 'pix', 330, '[[1, 1], [9, 2]]',
    'Que a casa de vocês seja sempre cheia de risadas e de gente querida.', false, 'linho', 'classica', true);
select pg_temp.pedido('PIRC2P', 'Rafa e Camila', 'confirmado', 'cartao', 280, '[[7, 1]]',
    'Mal podemos esperar pela festa. Amamos vocês!', false, 'floral', 'manuscrita', true);
select pg_temp.pedido('PIAN9X', 'Marina Souza', 'confirmado', 'pix', 240, '[[6, 1], [9, 1]]',
    'Felicidades ao casal mais bonito! Contem comigo para os jantares.', true, 'kraft', 'manuscrita');
select pg_temp.pedido('PIBR3T', 'Bruno', 'confirmado', 'pix', 200, '[[10, 50000]]',
    'Isa, cuida bem dele. Pedro, você ganhou na loteria!', false, 'linho', 'manuscrita');
select pg_temp.pedido('PITF8H', 'Turma da faculdade', 'confirmado', 'pix', 160, '[[2, 1], [9, 3]]',
    'De colegas de sala a padrinhos de coração. Que venham muitos anos de parceria, viagens e casa cheia de amigos. Vocês merecem tudo de mais bonito.', false, 'kraft', 'classica');
select pg_temp.pedido('PIAN5R', 'Helena Prado', 'confirmado', 'cartao', 120, '[[10, 100000]]',
    'Que o amor de vocês seja leve como uma tarde de domingo.', true, 'floral', 'classica');
select pg_temp.pedido('PIJM6W', 'Ju e Marcos', 'confirmado', 'pix', 90, '[[8, 1]]',
    'Brindaremos com as taças novas!', false, 'noite', 'manuscrita');
select pg_temp.pedido('PIED2Z', 'Padrinho Edu', 'confirmado', 'pix', 30, '[[6, 1], [10, 25000]]',
    'Acabei de ver o mural e não resisti. Viva os noivos!', false, 'linho', 'manuscrita');

-- Confirmados sem recado
select pg_temp.pedido('PICR4B', 'Carlos Fedrigo', 'confirmado', 'pix', 300, '[[10, 75000], [9, 1]]');
select pg_temp.pedido('PIMA7Q', 'Mariana Alves', 'confirmado', 'pix', 60, '[[11, 15000]]');

-- Pendentes: para mostrar a confirmação no painel
select pg_temp.pedido('PIGU3N', 'Gustavo Lima', 'pendente', 'pix', 5, '[[4, 1]]',
    'Para o café de todo dia do casal. Parabéns!', false, 'kraft', 'classica');
select pg_temp.pedido('PIBE8D', 'Beatriz Nogueira', 'pendente', 'pix', 2, '[[10, 30000]]',
    'Contribuindo com a geladeira! Muitas felicidades.', false, 'floral', 'manuscrita');
select pg_temp.pedido('PIFE5K', 'Fernanda e Paulo', 'pendente', 'pix', 0.5, '[[5, 1], [6, 1]]');
select pg_temp.pedido('PILU2A', 'Lucas Martins', 'pendente', 'pix', 26, '[[11, 8000]]');

-- Cancelado: quem desistiu antes de pagar
select pg_temp.pedido('PIXX9C', 'André Costa', 'cancelado', 'pix', 100, '[[7, 1]]');

-- ---------------------------------------------------------------- quiz

insert into public.quiz_perguntas (pergunta, opcoes, correta, ordem) values
    ('Onde foi o primeiro encontro?', '["Num café", "No cinema", "Numa festa", "Na faculdade"]', 0, 1),
    ('Quem disse "eu te amo" primeiro?', '["Pedro", "Isabella", "Os dois juntos"]', 1, 2),
    ('Qual é a comida preferida do casal?', '["Pizza", "Sushi", "Massa", "Churrasco"]', 2, 3),
    ('Quantas plantas tem a sala deles?', '["3", "7", "12", "Perderam a conta"]', 3, 4);

insert into public.quiz_tentativas (nome, acertos, total, criado_em) values
    ('Vó Cida', 4, 4, now() - interval '5 days'),
    ('Rafa', 3, 4, now() - interval '4 days'),
    ('Tia Lúcia', 3, 4, now() - interval '3 days'),
    ('Bruno', 2, 4, now() - interval '2 days'),
    ('Camila', 1, 4, now() - interval '1 day');

commit;
