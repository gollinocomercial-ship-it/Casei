import { createClient } from "@supabase/supabase-js";
import type { TipoChave } from "./pix";

export type Item = {
    id: number;
    nome: string;
    descricao: string;
    valor_centavos: number;
    estoque: number;
    imagem_url: string | null;
    ativo: boolean;
    ordem: number;
    // contribuicao: o convidado escolhe o valor; valor_centavos vira o mínimo. Com meta é vaquinha.
    modo: "fixo" | "contribuicao";
    meta_centavos: number | null;
    sugestoes: Sugestao[];
};

export type Sugestao = { rotulo: string; valor_centavos: number };
export type Evento = { horario: string; titulo: string; local: string; endereco: string };
export type Pergunta = { pergunta: string; resposta: string };
export type ProgressoContribuicao = { item_id: number; arrecadado_centavos: number; pessoas: number; aguardando: number };
export type PerguntaQuiz = { id: number; pergunta: string; opcoes: string[] };
export type PosicaoQuiz = { nome: string; acertos: number; total: number };

export type Config = {
    noivo: string;
    noiva: string;
    data_casamento: string | null;
    chave_pix: string;
    tipo_chave: TipoChave;
    nome_recebedor: string;
    cidade_recebedor: string;
    frase_capa: string;
    destino_viagem: string;
    item_viagem_id: number | null;
    musica_url: string | null;
    historia: Momento[];
    link_cartao: string;
    // Chave pública do PagBank: com ela o cartão é pago dentro do site. Vazia, a opção de cartão some.
    pagbank_chave_publica: string;
    taxa_cartao_pct: number;
    whatsapp: string;
    ensaio: FotoEnsaio[];
    eventos: Evento[];
    traje: string;
    traje_cores: string[];
    faq: Pergunta[];
    // Abre a câmera do mural da festa fora do dia, para testar.
    fotos_festa_liberada: boolean;
    // Último dia para confirmar presença (AAAA-MM-DD). Vazio: até a festa.
    presenca_ate: string | null;
    // Mostra a mesa antes do dia da festa.
    mesas_visiveis: boolean;
};

export type FotoEnsaio = { imagem_url: string; titulo: string };
export type Metodo = "pix" | "cartao";

export type Momento = { data: string; titulo: string; texto: string; imagem_url: string | null };
export type Papel = "linho" | "kraft" | "floral" | "noite";
export type Letra = "classica" | "manuscrita";
export type Recado = { id: string; autor: string | null; recado: string; data: string; papel: Papel; letra: Letra };
export type ProgressoViagem = { vendidas: number; restantes: number };
export type PedidoCriado = { id: string; codigo: string; total_centavos: number };
export type LinhaCarrinho = { item_id: number; quantidade?: number; valor_centavos?: number };

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase = url && chave ? createClient(url, chave) : null;
export const modoDemo = !supabase;

// Erro do Postgres vem com a mensagem que a função escreveu; repassa ela ao convidado.
const falha = (e: { message?: string } | null) => {
    if (e) throw new Error(e.message || "Algo deu errado. Tente de novo.");
};

// ------------------------------------------------------------ modo demonstração

const demoConfig: Config = {
    noivo: "Pedro Miguel",
    noiva: "Isabella Fedrigo",
    data_casamento: "2027-05-22T16:00:00-03:00",
    chave_pix: "pedroeisa@exemplo.com",
    tipo_chave: "email",
    nome_recebedor: "Pedro Miguel",
    cidade_recebedor: "Sao Paulo",
    frase_capa: "Com carinho, para começar a nossa casa.",
    destino_viagem: "Ilhas gregas",
    item_viagem_id: 9,
    musica_url: null,
    historia: [
        { data: "2018", titulo: "O primeiro oi", texto: "Um aniversário de amigos em comum, uma conversa que não acabou mais.", imagem_url: "/fotos/historia-1.svg" },
        { data: "2019", titulo: "O primeiro encontro", texto: "Um café que virou jantar, que virou caminhada até tarde.", imagem_url: "/fotos/historia-2.svg" },
        { data: "2022", titulo: "A primeira casa", texto: "Uma sala pequena, muitas plantas e um sofá que mal passou pela porta.", imagem_url: "/fotos/historia-3.svg" },
        { data: "2025", titulo: "O pedido", texto: "No fim de tarde preferido dela, com um anel escondido no bolso do casaco.", imagem_url: "/fotos/historia-4.svg" },
    ],
    link_cartao: "",
    // Na demonstração o cartão é de mentira: mostra o fluxo sem falar com o PagBank.
    pagbank_chave_publica: "demo",
    taxa_cartao_pct: 0,
    whatsapp: "",
    ensaio: [
        { imagem_url: "/fotos/ensaio-1.svg", titulo: "Retrato do casal" },
        { imagem_url: "/fotos/ensaio-2.svg", titulo: "Mãos e alianças" },
        { imagem_url: "/fotos/ensaio-3.svg", titulo: "Rindo juntos" },
        { imagem_url: "/fotos/ensaio-4.svg", titulo: "Paisagem do ensaio" },
    ],
    eventos: [
        { horario: "16h", titulo: "Cerimônia", local: "Capela Nossa Senhora do Carmo", endereco: "Rua das Flores, 120, São Paulo, SP" },
        { horario: "18h", titulo: "Recepção", local: "Casa Jardim", endereco: "Avenida das Palmeiras, 455, São Paulo, SP" },
    ],
    traje: "Passeio completo. A cerimônia é ao ar livre: sapatos de salto fino afundam na grama.",
    traje_cores: ["#8a9a7b", "#c9b48f", "#d8c3c0", "#6f7f93"],
    faq: [
        { pergunta: "Posso levar acompanhante?", resposta: "Os convites são nominais. Se o seu veio com acompanhante, o nome dele já está no convite." },
        { pergunta: "Crianças são bem-vindas?", resposta: "Sim! Teremos um espaço com monitoras durante a festa." },
        { pergunta: "Tem estacionamento?", resposta: "Sim, com manobrista no local da recepção, sem custo para os convidados." },
        { pergunta: "Até quando dá para escolher um presente?", resposta: "A lista fica aberta até o dia do casamento." },
    ],
    fotos_festa_liberada: true,
    presenca_ate: "2027-04-30",
    mesas_visiveis: true,
};

const demoItens: Item[] = [
    ["Jogo de copos de cristal", "Seis copos para os brindes de todo dia.", 12000, 2],
    ["Jogo de panelas", "Antiaderente, cinco peças, para o primeiro jantar em casa.", 68000, 1],
    ["Jogo de cama queen", "Percal 400 fios, em tom areia.", 42000, 1],
    ["Cafeteira expresso", "Para as manhãs começarem bem.", 89000, 1],
    ["Aparelho de jantar", "Porcelana branca, 30 peças.", 54000, 1],
    ["Jantar na lua de mel", "Uma noite especial durante a viagem.", 25000, 6],
    ["Passeio de barco", "Um fim de tarde no mar, na lua de mel.", 38000, 2],
    ["Taças de vinho", "Quatro taças para as noites a dois.", 16000, 0],
    ["Cota da lua de mel", "Ajude na viagem com o valor que quiser multiplicar.", 10000, 20],
].map(([nome, descricao, valor, estoque], i) => ({
    id: i + 1,
    nome: nome as string,
    descricao: descricao as string,
    valor_centavos: valor as number,
    estoque: estoque as number,
    imagem_url: `/fotos/presente-${i + 1}.svg`,
    ativo: true,
    ordem: i,
    modo: "fixo" as const,
    meta_centavos: null,
    sugestoes: [],
}));

// Presentes por contribuição na demonstração: uma vaquinha com meta e um valor livre.
demoItens.push(
    {
        id: 10,
        nome: "Geladeira nova",
        descricao: "A grande da casa nova. Cada um ajuda com quanto quiser.",
        valor_centavos: 5000,
        estoque: 1,
        imagem_url: null,
        ativo: true,
        ordem: 10,
        modo: "contribuicao",
        meta_centavos: 450000,
        sugestoes: [
            { rotulo: "Uma prateleira", valor_centavos: 10000 },
            { rotulo: "Uma gaveta", valor_centavos: 25000 },
            { rotulo: "A porta", valor_centavos: 50000 },
        ],
    },
    {
        id: 11,
        nome: "Contribuição livre",
        descricao: "Para quem prefere escolher o valor. Vira o que a casa precisar.",
        valor_centavos: 2000,
        estoque: 1,
        imagem_url: null,
        ativo: true,
        ordem: 11,
        modo: "contribuicao",
        meta_centavos: null,
        sugestoes: [
            { rotulo: "Um café da manhã", valor_centavos: 8000 },
            { rotulo: "Um jantar", valor_centavos: 15000 },
            { rotulo: "Um passeio", valor_centavos: 30000 },
        ],
    },
);

const demoPerguntas: (PerguntaQuiz & { correta: number })[] = [
    { id: 1, pergunta: "Onde foi o primeiro encontro?", opcoes: ["Num café", "No cinema", "Numa festa", "Na faculdade"], correta: 0 },
    { id: 2, pergunta: "Quem disse \"eu te amo\" primeiro?", opcoes: ["Pedro", "Isabella", "Os dois juntos"], correta: 1 },
    { id: 3, pergunta: "Qual é a comida preferida do casal?", opcoes: ["Pizza", "Sushi", "Massa", "Churrasco"], correta: 2 },
    { id: 4, pergunta: "Quantas plantas tem a sala deles?", opcoes: ["3", "7", "12", "Perderam a conta"], correta: 3 },
];
const demoRanking: PosicaoQuiz[] = [
    { nome: "Vó Cida", acertos: 4, total: 4 },
    { nome: "Rafa", acertos: 3, total: 4 },
    { nome: "Bruno", acertos: 2, total: 4 },
];

const demoRecados: Recado[] = (
    [
        ["Tia Lúcia", "Que a casa de vocês seja sempre cheia de risadas e de gente querida.", "linho", "classica"],
        [null, "Felicidades ao casal mais bonito! Contem comigo para os jantares.", "kraft", "manuscrita"],
        ["Rafa e Camila", "Mal podemos esperar pela festa. Amamos vocês!", "floral", "manuscrita"],
        ["Vó Cida", "Meus netos queridos, que Deus abençoe essa união. O segredo é paciência e muito café na mesa.", "noite", "classica"],
        ["Bruno", "Isa, cuida bem dele. Pedro, você ganhou na loteria!", "linho", "manuscrita"],
        ["Turma da faculdade", "De colegas de sala a padrinhos de coração. Que venham muitos anos de parceria, viagens e casa cheia de amigos. Vocês merecem tudo de mais bonito.", "kraft", "classica"],
        [null, "Que o amor de vocês seja leve como uma tarde de domingo.", "floral", "classica"],
        ["Ju e Marcos", "Brindaremos com os copos novos!", "noite", "manuscrita"],
    ] as const
).map(([autor, recado, papel, letra], i) => ({ id: String(i + 1), autor, recado, data: `2026-12-0${(i % 9) + 1}`, papel, letra }));

// Recados novos que "chegam" durante a demonstração, para mostrar a animação ao vivo.
const demoChegando: Recado[] = [
    { id: "n1", autor: "Padrinho Edu", recado: "Acabei de ver o mural e não resisti. Viva os noivos!", data: "2026-12-12", papel: "linho", letra: "manuscrita" },
];

// ------------------------------------------------------------ chamadas

export const buscarConfig = async (): Promise<Config> => {
    if (!supabase) return demoConfig;
    const { data, error } = await supabase.from("config").select("*").single();
    falha(error);
    return data as Config;
};

export const buscarItens = async (): Promise<Item[]> => {
    if (!supabase) return demoItens;
    const { data, error } = await supabase
        .from("itens")
        .select("*")
        .eq("ativo", true)
        .order("ordem")
        .order("id");
    falha(error);
    return data as Item[];
};

const demoInicio = Date.now();

export const buscarMural = async (): Promise<Recado[]> => {
    if (!supabase) return Date.now() - demoInicio > 8000 ? [...demoChegando, ...demoRecados] : demoRecados;
    const { data, error } = await supabase.rpc("listar_mural");
    falha(error);
    return data as Recado[];
};

export const criarPedido = async (
    nome: string,
    itens: LinhaCarrinho[],
    recado: string,
    anonimo: boolean,
    papel: Papel,
    letra: Letra,
    metodo: Metodo = "pix",
): Promise<PedidoCriado> => {
    if (!supabase) {
        const soma = itens.reduce((s, l) => s + (l.valor_centavos ?? (l.quantidade ?? 1) * (demoItens.find((i) => i.id === l.item_id)?.valor_centavos ?? 0)), 0);
        const total = metodo === "cartao" ? Math.round(soma * (1 + demoConfig.taxa_cartao_pct / 100)) : soma;
        await new Promise((r) => setTimeout(r, 600));
        return { id: crypto.randomUUID(), codigo: "PIDEMO", total_centavos: total };
    }
    const { data, error } = await supabase.rpc("criar_pedido", {
        p_nome: nome,
        p_itens: itens,
        p_recado: recado,
        p_anonimo: anonimo,
        p_papel: papel,
        p_letra: letra,
        p_metodo: metodo,
    });
    falha(error);
    return data as PedidoCriado;
};

export type StatusCartao = "PAID" | "IN_ANALYSIS" | "AUTHORIZED" | "WAITING" | "DECLINED" | "CANCELED";
export type DadosCartao = { cartao: string; titular: string; cpf: string; email: string };

// Cobra um pedido no cartão pela Edge Function. O cartão já chega criptografado pelo SDK do PagBank.
// Recusa e erro viram Error com a mensagem para o convidado; aprovado ou em análise voltam o status.
export const pagarCartao = async (pedidoId: string, dados: DadosCartao): Promise<StatusCartao> => {
    if (!supabase) {
        await new Promise((r) => setTimeout(r, 1600));
        // Na demonstração, cartão terminado em 0002 é recusado para mostrar o aviso.
        if (dados.cartao.endsWith("0002")) throw new Error("O banco do cartão não aprovou o pagamento. Confira os dados ou tente outro cartão.");
        return "PAID";
    }
    const { data, error } = await supabase.functions.invoke<{ status?: StatusCartao; erro?: string }>("pagar-cartao", {
        body: { pedido_id: pedidoId, ...dados },
    });
    // Erro HTTP da função: a mensagem para o convidado vem no corpo.
    if (error) {
        const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(corpo?.erro || "Não foi possível processar o cartão. Tente de novo.");
    }
    if (data?.erro) throw new Error(data.erro);
    if (!data?.status) throw new Error("Não foi possível processar o cartão. Tente de novo.");
    return data.status;
};

export const buscarProgressoViagem = async (): Promise<ProgressoViagem> => {
    if (!supabase) return { vendidas: 7, restantes: 20 };
    const { data, error } = await supabase.rpc("progresso_viagem");
    falha(error);
    return data as ProgressoViagem;
};

export const buscarProgressoContribuicoes = async (): Promise<ProgressoContribuicao[]> => {
    if (!supabase) return [{ item_id: 10, arrecadado_centavos: 287000, pessoas: 14, aguardando: 2 }, { item_id: 11, arrecadado_centavos: 96000, pessoas: 6, aguardando: 0 }];
    const { data, error } = await supabase.rpc("progresso_contribuicoes");
    falha(error);
    return (data as ProgressoContribuicao[]).map((p) => ({ ...p, arrecadado_centavos: Number(p.arrecadado_centavos) }));
};

// ------------------------------------------------------------ quiz

export const buscarQuiz = async (): Promise<PerguntaQuiz[]> => {
    if (!supabase) return demoPerguntas.map(({ id, pergunta, opcoes }) => ({ id, pergunta, opcoes }));
    const { data, error } = await supabase.rpc("listar_quiz");
    falha(error);
    return data as PerguntaQuiz[];
};

export const responderQuiz = async (nome: string, respostas: Record<number, number>): Promise<{ acertos: number; total: number }> => {
    if (!supabase) {
        await new Promise((r) => setTimeout(r, 500));
        const acertos = demoPerguntas.filter((p) => respostas[p.id] === p.correta).length;
        demoRanking.push({ nome, acertos, total: demoPerguntas.length });
        demoRanking.sort((a, b) => b.acertos - a.acertos);
        return { acertos, total: demoPerguntas.length };
    }
    const { data, error } = await supabase.rpc("responder_quiz", { p_nome: nome, p_respostas: respostas });
    falha(error);
    return data as { acertos: number; total: number };
};

export const buscarRankingQuiz = async (): Promise<PosicaoQuiz[]> => {
    if (!supabase) return demoRanking.slice(0, 10);
    const { data, error } = await supabase.rpc("ranking_quiz");
    falha(error);
    return data as PosicaoQuiz[];
};

// ------------------------------------------------------------ fotos da festa

export type FotoFesta = { id: string; caminho: string; autor: string | null; criado_em: string };
export type MuralFesta = { aberta: boolean; fotos: FotoFesta[] };

// Na demonstração a câmera está sempre aberta e as fotos enviadas ficam só nesta aba.
const demoFotos: FotoFesta[] = [
    ["ensaio-1", "Tia Lúcia"],
    ["ensaio-3", null],
    ["historia-2", "Rafa"],
    ["ensaio-2", "Vó Cida"],
    ["historia-4", "Bruno"],
    ["ensaio-4", "Ju e Marcos"],
].map(([nome, autor], i) => ({
    id: `demo-${i}`,
    caminho: `/fotos/${nome}.svg`,
    autor,
    criado_em: new Date(Date.now() - (i + 1) * 7 * 60000).toISOString(),
}));
const demoUrls = new Map<string, { foto: string; miniatura: string }>();

const BUCKET_FESTA = "festa";
const miniaturaDe = (caminho: string) => caminho.replace(/\.jpg$/, "-p.jpg");

// Endereço público da foto (ou da miniatura, mais leve para a grade).
export const urlFotoFesta = (caminho: string, miniatura = false) => {
    if (!supabase) {
        const local = demoUrls.get(caminho);
        return local ? (miniatura ? local.miniatura : local.foto) : caminho;
    }
    return supabase.storage.from(BUCKET_FESTA).getPublicUrl(miniatura ? miniaturaDe(caminho) : caminho).data.publicUrl;
};

export const buscarMuralFesta = async (): Promise<MuralFesta> => {
    if (!supabase) return { aberta: true, fotos: [...demoFotos] };
    const { data, error } = await supabase.rpc("mural_festa");
    falha(error);
    return data as MuralFesta;
};

// Sobe a foto e a miniatura (já reduzidas no navegador) e põe a foto no mural.
export const enviarFotoFesta = async (foto: Blob, miniatura: Blob, autor: string): Promise<FotoFesta> => {
    const caminho = `${crypto.randomUUID()}.jpg`;
    if (!supabase) {
        await new Promise((r) => setTimeout(r, 900));
        demoUrls.set(caminho, { foto: URL.createObjectURL(foto), miniatura: URL.createObjectURL(miniatura) });
        const nova = { id: caminho, caminho, autor: autor.trim() || null, criado_em: new Date().toISOString() };
        demoFotos.unshift(nova);
        return nova;
    }
    const bucket = supabase.storage.from(BUCKET_FESTA);
    const opcoes = { contentType: "image/jpeg", cacheControl: "31536000", upsert: false };
    const [a, b] = await Promise.all([bucket.upload(caminho, foto, opcoes), bucket.upload(miniaturaDe(caminho), miniatura, opcoes)]);
    if (a.error || b.error) {
        // Recusado pela política do bucket: quase sempre é a festa que fechou.
        throw new Error("Não deu para enviar a foto agora. Confira a internet e tente de novo.");
    }
    const { data, error } = await supabase.rpc("registrar_foto_festa", { p_caminho: caminho, p_autor: autor });
    falha(error);
    return data as FotoFesta;
};

// Painel: tira a foto do mural e apaga os dois arquivos.
export const removerFotoFesta = async (foto: FotoFesta) => {
    const { error } = await supabase!.from("fotos_festa").delete().eq("id", foto.id);
    falha(error);
    await supabase!.storage.from(BUCKET_FESTA).remove([foto.caminho, miniaturaDe(foto.caminho)]);
};

// ------------------------------------------------------------ presença e mesas

export type PessoaConvite = { id: string | null; nome: string; presenca?: boolean | null; restricao?: string | null };
export type Convite = {
    codigo: string;
    rotulo: string;
    mensagem: string | null;
    respondido: boolean;
    mesa: string | null;
    aberta: boolean;
    pessoas: PessoaConvite[];
};
// Resultado da busca por nome: convite já respondido volta sem código (mudar exige o link).
export type ConviteAchado = { codigo: string | null; respondido: boolean; pessoas: PessoaConvite[] };
export type Busca = { convites: ConviteAchado[]; muitos: boolean; aberta: boolean };
export type RespostaPessoa = { id: string; presenca: boolean; restricao: string };
export type Lugar = { nome: string; mesa: string | null };

// Demonstração: dois convites, um com link (?convite=DEMO01) e um para achar pelo nome "Carla Mendes".
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const demoConvites: (Convite & { ids: string[] })[] = [
    {
        codigo: "DEMO01",
        rotulo: "Família Andrade",
        mensagem: null,
        respondido: false,
        mesa: "Mesa 3",
        aberta: true,
        ids: ["d1", "d2", "d3"],
        pessoas: [
            { id: "d1", nome: "Lúcia Andrade", presenca: null, restricao: null },
            { id: "d2", nome: "Roberto Andrade", presenca: null, restricao: null },
            { id: "d3", nome: "Clara Andrade", presenca: null, restricao: null },
        ],
    },
    {
        codigo: "DEMO02",
        rotulo: "",
        mensagem: null,
        respondido: false,
        mesa: "Mesa 7",
        aberta: true,
        ids: ["d4", "d5"],
        pessoas: [
            { id: "d4", nome: "Carla Mendes", presenca: null, restricao: null },
            { id: "d5", nome: "Diego Prado", presenca: null, restricao: null },
        ],
    },
];
const casa = (nome: string, busca: string) => {
    const partes = semAcento(busca).split(" ");
    const palavras = semAcento(nome).split(" ");
    return palavras[0] === partes[0] && partes.every((p) => palavras.includes(p));
};
const curto = (nome: string) => {
    const p = nome.split(" ");
    return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : nome;
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

// null: código não existe.
export const lerConvite = async (codigo: string): Promise<Convite | null> => {
    if (!supabase) {
        await espera(400);
        const c = demoConvites.find((x) => x.codigo === codigo.trim().toUpperCase());
        return c ? structuredClone({ ...c, ids: undefined }) : null;
    }
    const { data, error } = await supabase.rpc("ler_convite", { p_codigo: codigo });
    falha(error);
    return data as Convite | null;
};

export const buscarConvite = async (nome: string): Promise<Busca> => {
    if (!supabase) {
        await espera(500);
        const partes = semAcento(nome).split(" ");
        if (partes.length < 2 || partes.join("").length < 5) throw new Error("Escreva seu nome e sobrenome, como no convite.");
        const achados = demoConvites.filter((c) => c.pessoas.some((p) => casa(p.nome, nome)));
        return {
            aberta: true,
            muitos: false,
            convites: achados.map((c) => ({
                codigo: c.respondido ? null : c.codigo,
                respondido: c.respondido,
                pessoas: c.pessoas.map((p) => ({ id: c.respondido ? null : p.id, nome: casa(p.nome, nome) ? p.nome : curto(p.nome) })),
            })),
        };
    }
    const { data, error } = await supabase.rpc("buscar_convite", { p_nome: nome });
    falha(error);
    return data as Busca;
};

export const responderConvite = async (codigo: string, pessoas: RespostaPessoa[], mensagem: string, via: "link" | "busca"): Promise<{ vem: number }> => {
    if (!supabase) {
        await espera(700);
        const c = demoConvites.find((x) => x.codigo === codigo)!;
        if (via === "busca" && c.respondido) throw new Error("Esse convite já foi respondido. Para mudar, use o link do convite ou fale com os noivos.");
        pessoas.forEach((r) => {
            const p = c.pessoas.find((x) => x.id === r.id)!;
            p.presenca = r.presenca;
            p.restricao = r.presenca ? r.restricao.trim() || null : null;
        });
        c.mensagem = mensagem.trim() || null;
        c.respondido = true;
        return { vem: pessoas.filter((p) => p.presenca).length };
    }
    const { data, error } = await supabase.rpc("responder_convite", { p_codigo: codigo, p_pessoas: pessoas, p_mensagem: mensagem, p_via: via });
    falha(error);
    const r = data as { vem?: number; erro?: string };
    if (r.erro) throw new Error(r.erro);
    return { vem: r.vem ?? 0 };
};

export const ondeSento = async (nome: string): Promise<Lugar[]> => {
    if (!supabase) {
        await espera(400);
        if (semAcento(nome).split(" ").length < 2) throw new Error("Escreva seu nome e sobrenome.");
        return demoConvites.flatMap((c) => c.pessoas.filter((p) => casa(p.nome, nome)).map((p) => ({ nome: p.nome, mesa: c.mesa })));
    }
    const { data, error } = await supabase.rpc("onde_sento", { p_nome: nome });
    falha(error);
    return data as Lugar[];
};

export type EstadoPresenca = { ativa: boolean; aberta: boolean; mesas: boolean };

export const buscarEstadoPresenca = async (): Promise<EstadoPresenca> => {
    if (!supabase) return { ativa: true, aberta: true, mesas: true };
    const { data, error } = await supabase.rpc("presenca_ativa");
    falha(error);
    return data as EstadoPresenca;
};
