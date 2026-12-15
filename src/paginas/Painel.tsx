import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { removerFotoFesta, supabase, urlFotoFesta, type Config, type Evento, type FotoEnsaio, type FotoFesta, type Item, type Momento, type Pergunta } from "../lib/api";
import { dataHora, dataLonga, reais } from "../lib/formato";
import { Cartao, Check, Fechar, Mais, Presente } from "../componentes/Icones";
import { CartaoTarefa } from "../componentes/CartaoTarefa";
import "../componentes/FotosFesta.css";
import { Convidados } from "./PainelConvidados";
import { montarZip } from "../lib/zip";

type Pedido = {
    id: string;
    codigo: string;
    nome: string;
    total_centavos: number;
    status: "pendente" | "confirmado" | "cancelado";
    recado: string | null;
    recado_anonimo: boolean;
    recado_visivel: boolean;
    sem_estoque: boolean;
    metodo: "pix" | "cartao";
    pagamento_status: string | null;
    pagamento_mensagem: string | null;
    agradecido: boolean;
    criado_em: string;
    confirmado_em: string | null;
    pedido_itens: { nome_item: string; quantidade: number; valor_unit_centavos: number }[];
};

type Aba = "pedidos" | "convidados" | "presentes" | "fotos" | "quiz" | "config";

export const Painel = () => {
    const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
    const [admin, setAdmin] = useState<boolean | null>(null);

    useEffect(() => {
        if (!supabase) return;
        supabase.auth.getSession().then(({ data }) => setSessao(data.session));
        const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s));
        return () => data.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!supabase || !sessao) return setAdmin(null);
        supabase
            .from("admins")
            .select("user_id")
            .eq("user_id", sessao.user.id)
            .maybeSingle()
            .then(({ data }) => setAdmin(!!data));
    }, [sessao]);

    if (!supabase)
        return (
            <div className="painel-centro">
                <div className="painel-cartao">
                    <h1 className="painel-titulo">Painel indisponível</h1>
                    <p>O site está em modo demonstração. O painel funciona quando o banco (Supabase) estiver conectado.</p>
                    <Link to="/" className="link-sutil">
                        Voltar ao site
                    </Link>
                </div>
            </div>
        );

    if (sessao === undefined) return <div className="carregando" aria-busy="true" />;
    if (!sessao) return <Login />;
    if (admin === null) return <div className="carregando" aria-busy="true" />;
    if (!admin)
        return (
            <div className="painel-centro">
                <div className="painel-cartao">
                    <h1 className="painel-titulo">Sem acesso</h1>
                    <p>Esta conta não está autorizada a ver o painel.</p>
                    <button className="link-sutil" onClick={() => supabase!.auth.signOut()}>
                        Sair
                    </button>
                </div>
            </div>
        );

    return <Area />;
};

const Login = () => {
    const [email, setEmail] = useState("");
    const [senha, setSenha] = useState("");
    const [erro, setErro] = useState("");
    const [entrando, setEntrando] = useState(false);

    const entrar = async (e: FormEvent) => {
        e.preventDefault();
        setEntrando(true);
        setErro("");
        const { error } = await supabase!.auth.signInWithPassword({ email, password: senha });
        if (error) setErro("E-mail ou senha incorretos.");
        setEntrando(false);
    };

    return (
        <div className="painel-centro">
            <form className="painel-cartao" onSubmit={entrar}>
                <span className="sobrancelha">Área dos noivos</span>
                <h1 className="painel-titulo">Entrar</h1>
                <label className="campo">
                    <span>E-mail</span>
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
                </label>
                <label className="campo">
                    <span>Senha</span>
                    <input
                        type="password"
                        value={senha}
                        onChange={(e) => setSenha(e.target.value)}
                        required
                        autoComplete="current-password"
                    />
                </label>
                {erro && (
                    <p className="aviso-erro" role="alert">
                        {erro}
                    </p>
                )}
                <button className="botao-principal largo" disabled={entrando}>
                    <span>{entrando ? "Entrando…" : "Entrar"}</span>
                </button>
                <Link to="/" className="link-sutil">
                    Voltar ao site
                </Link>
            </form>
        </div>
    );
};

const Area = () => {
    const [aba, setAba] = useState<Aba>("pedidos");
    const [pendentes, setPendentes] = useState(0);

    return (
        <div className="painel">
            <header className="painel-topo">
                <div>
                    <span className="sobrancelha">Área dos noivos</span>
                    <h1 className="painel-titulo">Painel</h1>
                </div>
                <div className="painel-acoes">
                    <Link to="/" className="link-sutil">
                        Ver o site
                    </Link>
                    <button className="link-sutil" onClick={() => supabase!.auth.signOut()}>
                        Sair
                    </button>
                </div>
            </header>

            <div className="abas" role="tablist">
                {(
                    [
                        ["pedidos", "Pedidos"],
                        ["convidados", "Convidados"],
                        ["presentes", "Presentes"],
                        ["fotos", "Fotos da festa"],
                        ["quiz", "Quiz"],
                        ["config", "Configurações"],
                    ] as const
                ).map(([id, rotulo]) => (
                    <button key={id} role="tab" aria-selected={aba === id} className={`aba ${aba === id ? "ativa" : ""}`} onClick={() => setAba(id)}>
                        {rotulo}
                        {id === "pedidos" && pendentes > 0 && <span className="aba-contador">{pendentes}</span>}
                    </button>
                ))}
            </div>

            {aba === "pedidos" && <Pedidos aoContar={setPendentes} />}
            {aba === "convidados" && <Convidados />}
            {aba === "presentes" && <Presentes />}
            {aba === "fotos" && <FotosPainel />}
            {aba === "quiz" && <QuizPainel />}
            {aba === "config" && <Configuracoes />}
        </div>
    );
};

// ------------------------------------------------------------ pedidos

// "a, b e c"
const juntar = (lista: string[]) => (lista.length < 2 ? lista.join("") : `${lista.slice(0, -1).join(", ")} e ${lista[lista.length - 1]}`);

// Texto de agradecimento já com o nome e o presente, pronto para o WhatsApp.
const textoObrigado = (p: Pedido, noivos: string) => {
    const primeiro = p.nome.trim().split(" ")[0];
    const itens = juntar(p.pedido_itens.map((i) => i.nome_item.charAt(0).toLowerCase() + i.nome_item.slice(1)));
    return `Oi, ${primeiro}! Recebemos ${itens ? `o seu presente (${itens})` : "o seu presente"} e ficamos muito felizes. Obrigado pelo carinho, de coração.${p.recado ? " Adoramos o recado também!" : ""}\n\n${noivos}`;
};

const Pedidos = ({ aoContar }: { aoContar: (n: number) => void }) => {
    const [pedidos, setPedidos] = useState<Pedido[]>([]);
    const [filtro, setFiltro] = useState<Pedido["status"]>("pendente");
    const [aviso, setAviso] = useState("");
    const [ocupado, setOcupado] = useState<string | null>(null);
    const [noivos, setNoivos] = useState("");
    const [copiado, setCopiado] = useState<string | null>(null);

    useEffect(() => {
        supabase!
            .from("config")
            .select("noivo, noiva")
            .single()
            .then(({ data }) => data && setNoivos(`${data.noivo.split(" ")[0]} e ${data.noiva.split(" ")[0]}`));
    }, []);

    const copiarObrigado = async (p: Pedido) => {
        await navigator.clipboard.writeText(textoObrigado(p, noivos));
        setCopiado(p.id);
        setTimeout(() => setCopiado(null), 1800);
    };

    const carregar = useCallback(async () => {
        const { data } = await supabase!
            .from("pedidos")
            .select("*, pedido_itens(nome_item, quantidade, valor_unit_centavos)")
            .order("criado_em", { ascending: false });
        setPedidos((data as Pedido[]) ?? []);
    }, []);

    useEffect(() => {
        carregar();
        // Pedido novo chega na hora, com notificação do navegador se os noivos permitirem.
        const canal = supabase!
            .channel("pedidos")
            .on("postgres_changes", { event: "*", schema: "public", table: "pedidos" }, (p) => {
                carregar();
                if (p.eventType === "INSERT" && "Notification" in window && Notification.permission === "granted") {
                    const novo = p.new as Pedido;
                    new Notification("Novo presente!", { body: `${novo.nome} · pedido ${novo.codigo}` });
                }
            })
            .subscribe();
        if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
        return () => {
            supabase!.removeChannel(canal);
        };
    }, [carregar]);

    useEffect(() => aoContar(pedidos.filter((p) => p.status === "pendente").length), [pedidos, aoContar]);

    const confirmar = async (p: Pedido) => {
        setOcupado(p.id);
        setAviso("");
        const { data, error } = await supabase!.rpc("confirmar_pedido", { p_id: p.id });
        if (error) setAviso(error.message);
        else if (data?.sem_estoque?.length)
            setAviso(`Pedido ${p.codigo} confirmado, mas o estoque já tinha acabado para: ${data.sem_estoque.join(", ")}. Ficou em 0.`);
        await carregar();
        setOcupado(null);
    };

    const cancelar = async (p: Pedido) => {
        const msg =
            p.status === "confirmado"
                ? `Cancelar o pedido ${p.codigo}? O estoque dos itens volta para a lista.`
                : `Cancelar o pedido ${p.codigo}? Use isso quando o pagamento não chegou.`;
        if (!confirm(msg)) return;
        setOcupado(p.id);
        const { error } = await supabase!.rpc("cancelar_pedido", { p_id: p.id });
        if (error) setAviso(error.message);
        await carregar();
        setOcupado(null);
    };

    // Marca na hora (otimista) e grava; se falhar, volta como estava.
    const alternarAgradecido = async (id: string) => {
        const p = pedidos.find((x) => x.id === id);
        if (!p) return;
        setPedidos((lista) => lista.map((x) => (x.id === id ? { ...x, agradecido: !x.agradecido } : x)));
        const { error } = await supabase!.from("pedidos").update({ agradecido: !p.agradecido }).eq("id", id);
        if (error) {
            setAviso("Não deu para salvar o agradecimento. Tente de novo.");
            carregar();
        }
    };

    const alternarRecado = async (p: Pedido) => {
        await supabase!.from("pedidos").update({ recado_visivel: !p.recado_visivel }).eq("id", p.id);
        carregar();
    };

    const lista = pedidos.filter((p) => p.status === filtro);
    const confirmados = pedidos.filter((p) => p.status === "confirmado");
    const recebido = useMemo(
        () => pedidos.filter((p) => p.status === "confirmado").reduce((s, p) => s + p.total_centavos, 0),
        [pedidos],
    );

    return (
        <section>
            <div className="resumo">
                <div className="resumo-bloco">
                    <span>Recebido (confirmado)</span>
                    <strong>{reais(recebido)}</strong>
                </div>
                <div className="resumo-bloco">
                    <span>Aguardando conferência</span>
                    <strong>{pedidos.filter((p) => p.status === "pendente").length}</strong>
                </div>
            </div>

            <div className="grade-tarefas">
                <CartaoTarefa
                    icone={<Presente tamanho={19} />}
                    titulo="Agradecimentos"
                    sub="Marque quem já recebeu o obrigado de vocês"
                    vazio="Os presentes confirmados aparecem aqui."
                    itens={confirmados.map((p) => ({
                        id: p.id,
                        texto: p.nome,
                        detalhe: `${p.pedido_itens.map((i) => i.nome_item).join(", ")} · ${reais(p.total_centavos)}`,
                        feito: p.agradecido,
                        cor: p.metodo === "cartao" ? "ouro" : "salvia",
                    }))}
                    alternar={alternarAgradecido}
                />
            </div>

            <p className="painel-dica">
                Confira no extrato (Pix) ou no app da maquininha (cartão) pelo valor e pelo código do pedido (ex.: PI4F7K). Só depois
                de confirmar o item sai da lista e o recado vai para o mural.
            </p>

            {aviso && (
                <p className="aviso-erro" role="alert">
                    {aviso}
                </p>
            )}

            <div className="filtros">
                {(["pendente", "confirmado", "cancelado"] as const).map((s) => (
                    <button key={s} className={`filtro ${filtro === s ? "ativo" : ""}`} onClick={() => setFiltro(s)}>
                        {s === "pendente" ? "Pendentes" : s === "confirmado" ? "Confirmados" : "Cancelados"} (
                        {pedidos.filter((p) => p.status === s).length})
                    </button>
                ))}
            </div>

            {lista.length === 0 && <p className="vazio">Nada por aqui.</p>}

            <ul className="pedidos">
                {lista.map((p) => (
                    <li key={p.id} className={`pedido ${p.sem_estoque ? "pedido-alerta" : ""}`}>
                        <div className="pedido-cabeca">
                            <div>
                                <span className="pedido-codigo">{p.codigo}</span>
                                <span className="pedido-nome">
                                    {p.nome}
                                    <span className={`pedido-metodo ${p.metodo}`}>{p.metodo === "cartao" ? "Cartão" : "Pix"}</span>
                                    {p.metodo === "cartao" && p.pagamento_status && (
                                        <span className="pedido-metodo" title={p.pagamento_mensagem ?? undefined}>
                                            {({ PAID: "Aprovado no PagBank", DECLINED: "Recusado", IN_ANALYSIS: "Em análise", CANCELED: "Cancelado/estornado", ERRO: "Erro no cartão" } as Record<string, string>)[p.pagamento_status] ?? p.pagamento_status}
                                        </span>
                                    )}
                                </span>
                            </div>
                            <span className="pedido-valor">{reais(p.total_centavos)}</span>
                        </div>
                        <ul className="pedido-itens">
                            {p.pedido_itens.map((i) => (
                                <li key={i.nome_item}>
                                    {i.quantidade}× {i.nome_item} <span>{reais(i.valor_unit_centavos * i.quantidade)}</span>
                                </li>
                            ))}
                        </ul>
                        {p.recado && (
                            <blockquote className={`pedido-recado ${p.recado_visivel ? "" : "oculto"}`}>
                                “{p.recado}” <small>{p.recado_anonimo ? "· anônimo" : ""}{p.recado_visivel ? "" : " · oculto do mural"}</small>
                            </blockquote>
                        )}
                        {p.sem_estoque && <p className="pedido-flag">Confirmado sem estoque: veja se troca o presente ou devolve o Pix.</p>}
                        <div className="pedido-rodape">
                            <span className="pedido-data">
                                {dataHora(p.criado_em)}
                                {p.confirmado_em ? ` · confirmado ${dataHora(p.confirmado_em)}` : ""}
                            </span>
                            <div className="pedido-botoes">
                                {p.status === "confirmado" && (
                                    <>
                                        <button className="link-sutil pequeno" onClick={() => copiarObrigado(p)}>
                                            {copiado === p.id ? "Copiado!" : "Copiar obrigado"}
                                        </button>
                                        <a
                                            className="link-sutil pequeno"
                                            href={`https://wa.me/?text=${encodeURIComponent(textoObrigado(p, noivos))}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            onClick={() => !p.agradecido && alternarAgradecido(p.id)}
                                        >
                                            Agradecer no WhatsApp
                                        </a>
                                    </>
                                )}
                                {p.recado && p.status === "confirmado" && (
                                    <button className="link-sutil pequeno" onClick={() => alternarRecado(p)}>
                                        {p.recado_visivel ? "Ocultar recado" : "Mostrar recado"}
                                    </button>
                                )}
                                {p.status !== "cancelado" && (
                                    <button className="botao-secundario pequeno" disabled={ocupado === p.id} onClick={() => cancelar(p)}>
                                        <Fechar tamanho={14} /> Cancelar
                                    </button>
                                )}
                                {p.status === "pendente" && (
                                    <button className="botao-principal pequeno" disabled={ocupado === p.id} onClick={() => confirmar(p)}>
                                        <Check tamanho={14} /> <span>{p.metodo === "cartao" ? "Cartão recebido" : "Pix recebido"}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
};

// ------------------------------------------------------------ presentes

const novoItem = (): Partial<Item> => ({ nome: "", descricao: "", valor_centavos: 0, estoque: 1, ativo: true, ordem: 0, imagem_url: null, modo: "fixo", meta_centavos: null, sugestoes: [] });

// "1.234,56" → 123456. Vazio ou inválido → 0.
const centavosDe = (texto: string) => Math.round(Number(texto.replace(/\./g, "").replace(",", ".")) * 100) || 0;
const textoDe = (centavos: number | null | undefined) => (centavos ? (centavos / 100).toFixed(2).replace(".", ",") : "");

const Presentes = () => {
    const [itens, setItens] = useState<Item[]>([]);
    const [editando, setEditando] = useState<Partial<Item> | null>(null);

    const carregar = useCallback(async () => {
        const { data } = await supabase!.from("itens").select("*").order("ordem").order("id");
        setItens((data as Item[]) ?? []);
    }, []);

    useEffect(() => {
        carregar();
    }, [carregar]);

    return (
        <section>
            <div className="painel-linha">
                <p className="painel-dica">Itens inativos somem do site sem perder o histórico de pedidos.</p>
                <button className="botao-principal pequeno" onClick={() => setEditando(novoItem())}>
                    <Mais tamanho={14} /> <span>Novo presente</span>
                </button>
            </div>

            <div className="tabela-presentes">
                {itens.map((i) => (
                    <button key={i.id} className={`linha-presente ${i.ativo ? "" : "inativo"}`} onClick={() => setEditando(i)}>
                        <span className="linha-presente-foto">{i.imagem_url && <img src={i.imagem_url} alt="" />}</span>
                        <span className="linha-presente-nome">
                            {i.nome}
                            {!i.ativo && <small> · inativo</small>}
                        </span>
                        {i.modo === "contribuicao" ? (
                            <>
                                <span>a partir de {reais(i.valor_centavos)}</span>
                                <span>{i.meta_centavos ? `meta ${reais(i.meta_centavos)}` : "valor livre"}</span>
                            </>
                        ) : (
                            <>
                                <span>{reais(i.valor_centavos)}</span>
                                <span className={i.estoque === 0 ? "estoque-zero" : ""}>{i.estoque} em estoque</span>
                            </>
                        )}
                    </button>
                ))}
                {itens.length === 0 && <p className="vazio">Nenhum presente cadastrado ainda.</p>}
            </div>

            {editando && (
                <EditorItem
                    item={editando}
                    fechar={() => setEditando(null)}
                    salvo={() => {
                        setEditando(null);
                        carregar();
                    }}
                />
            )}
        </section>
    );
};

const EditorItem = ({ item, fechar, salvo }: { item: Partial<Item>; fechar: () => void; salvo: () => void }) => {
    const [f, setF] = useState({
        nome: item.nome ?? "",
        descricao: item.descricao ?? "",
        valor: textoDe(item.valor_centavos),
        estoque: String(item.estoque ?? 1),
        modo: item.modo ?? "fixo",
        meta: textoDe(item.meta_centavos),
        sugestoes: (item.sugestoes ?? []).map((x) => ({ rotulo: x.rotulo, valor: textoDe(x.valor_centavos) })),
        ordem: String(item.ordem ?? 0),
        ativo: item.ativo ?? true,
        imagem_url: item.imagem_url ?? null,
    });
    const [erro, setErro] = useState("");
    const [salvando, setSalvando] = useState(false);

    const enviarFoto = async (arquivo: File) => {
        setErro("");
        const ext = arquivo.name.split(".").pop()?.toLowerCase() || "jpg";
        const caminho = `${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase!.storage.from("presentes").upload(caminho, arquivo, { cacheControl: "31536000" });
        if (error) return setErro("Não foi possível enviar a foto.");
        setF((x) => ({ ...x, imagem_url: supabase!.storage.from("presentes").getPublicUrl(caminho).data.publicUrl }));
    };

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        const centavos = centavosDe(f.valor);
        if (!centavos || centavos < 100) return setErro(f.modo === "contribuicao" ? "Informe um valor mínimo de pelo menos R$ 1,00." : "Informe um valor de pelo menos R$ 1,00.");
        const meta = f.modo === "contribuicao" ? centavosDe(f.meta) || null : null;
        if (meta !== null && meta < centavos) return setErro("A meta precisa ser maior que o valor mínimo.");
        const sugestoes = f.sugestoes
            .map((x) => ({ rotulo: x.rotulo.trim(), valor_centavos: centavosDe(x.valor) }))
            .filter((x) => x.rotulo && x.valor_centavos);
        if (f.modo === "contribuicao" && sugestoes.some((x) => x.valor_centavos < centavos))
            return setErro("Nenhuma sugestão pode ser menor que o valor mínimo.");
        setSalvando(true);
        const dados = {
            nome: f.nome.trim(),
            descricao: f.descricao.trim(),
            valor_centavos: centavos,
            estoque: f.modo === "contribuicao" ? 1 : Math.max(0, parseInt(f.estoque) || 0),
            ordem: parseInt(f.ordem) || 0,
            modo: f.modo,
            meta_centavos: meta,
            sugestoes: f.modo === "contribuicao" ? sugestoes : [],
            ativo: f.ativo,
            imagem_url: f.imagem_url,
        };
        const { error } = item.id
            ? await supabase!.from("itens").update(dados).eq("id", item.id)
            : await supabase!.from("itens").insert(dados);
        setSalvando(false);
        if (error) return setErro(error.message);
        salvo();
    };

    return (
        <div className="modal-fundo aberto" onClick={fechar}>
            <form className="modal moldura" onClick={(e) => e.stopPropagation()} onSubmit={salvar} role="dialog" aria-modal="true">
                <div className="modal-nucleo moldura-nucleo">
                    <button type="button" className="botao-icone modal-fechar" onClick={fechar} aria-label="Fechar">
                        <Fechar />
                    </button>
                    <h2 className="modal-titulo">{item.id ? "Editar presente" : "Novo presente"}</h2>

                    <label className="campo">
                        <span>Nome</span>
                        <input value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required maxLength={80} />
                    </label>
                    <label className="campo">
                        <span>Descrição</span>
                        <textarea value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} maxLength={300} rows={2} />
                    </label>
                    <label className="campo">
                        <span>Tipo</span>
                        <select value={f.modo} onChange={(e) => setF({ ...f, modo: e.target.value as Item["modo"] })}>
                            <option value="fixo">Preço fixo</option>
                            <option value="contribuicao">Contribuição (o convidado escolhe o valor)</option>
                        </select>
                    </label>
                    <div className="campos-lado">
                        <label className="campo">
                            <span>{f.modo === "contribuicao" ? "Valor mínimo (R$)" : "Valor (R$)"}</span>
                            <input value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} inputMode="decimal" placeholder={f.modo === "contribuicao" ? "20,00" : "120,00"} required />
                        </label>
                        {f.modo === "contribuicao" ? (
                            <label className="campo">
                                <span>Meta (R$), opcional</span>
                                <input value={f.meta} onChange={(e) => setF({ ...f, meta: e.target.value })} inputMode="decimal" placeholder="4.500,00" />
                            </label>
                        ) : (
                            <label className="campo">
                                <span>Estoque</span>
                                <input type="number" min={0} value={f.estoque} onChange={(e) => setF({ ...f, estoque: e.target.value })} required />
                            </label>
                        )}
                        <label className="campo">
                            <span>Ordem</span>
                            <input type="number" value={f.ordem} onChange={(e) => setF({ ...f, ordem: e.target.value })} />
                        </label>
                    </div>

                    {f.modo === "contribuicao" && (
                        <div className="campo">
                            <span>Valores sugeridos (até 6)</span>
                            {f.sugestoes.map((x, i) => (
                                <div key={i} className="campos-lado">
                                    <input
                                        value={x.rotulo}
                                        maxLength={30}
                                        placeholder="Um jantar"
                                        aria-label={`Nome da sugestão ${i + 1}`}
                                        onChange={(e) => setF({ ...f, sugestoes: f.sugestoes.map((y, j) => (j === i ? { ...y, rotulo: e.target.value } : y)) })}
                                    />
                                    <input
                                        value={x.valor}
                                        inputMode="decimal"
                                        placeholder="150,00"
                                        aria-label={`Valor da sugestão ${i + 1}`}
                                        onChange={(e) => setF({ ...f, sugestoes: f.sugestoes.map((y, j) => (j === i ? { ...y, valor: e.target.value } : y)) })}
                                    />
                                    <button type="button" className="link-sutil pequeno perigo" onClick={() => setF({ ...f, sugestoes: f.sugestoes.filter((_, j) => j !== i) })}>
                                        Remover
                                    </button>
                                </div>
                            ))}
                            {f.sugestoes.length < 6 && (
                                <button type="button" className="botao-secundario pequeno" onClick={() => setF({ ...f, sugestoes: [...f.sugestoes, { rotulo: "", valor: "" }] })}>
                                    <Mais tamanho={14} /> <span>Adicionar sugestão</span>
                                </button>
                            )}
                            <p className="painel-dica">
                                Com meta, vira presente em grupo com barra de progresso. Sem meta, é valor livre. Passar da meta é permitido: o site só
                                mostra "meta atingida".
                            </p>
                        </div>
                    )}

                    <div className="campo">
                        <span>Foto</span>
                        <div className="foto-envio">
                            {f.imagem_url && <img src={f.imagem_url} alt="" />}
                            <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && enviarFoto(e.target.files[0])} />
                            {f.imagem_url && (
                                <button type="button" className="link-sutil pequeno" onClick={() => setF({ ...f, imagem_url: null })}>
                                    Remover foto
                                </button>
                            )}
                        </div>
                    </div>

                    <label className="alternador">
                        <input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />
                        <span className="alternador-trilho" aria-hidden />
                        <span>Aparece no site</span>
                    </label>

                    {erro && (
                        <p className="aviso-erro" role="alert">
                            {erro}
                        </p>
                    )}
                    <button className="botao-principal largo" disabled={salvando}>
                        <span>{salvando ? "Salvando…" : "Salvar"}</span>
                    </button>
                </div>
            </form>
        </div>
    );
};

// ------------------------------------------------------------ quiz

type PerguntaEditavel = { id?: number; pergunta: string; opcoes: string[]; correta: number; ordem: number };
type Tentativa = { id: string; nome: string; acertos: number; total: number; oculto: boolean; criado_em: string };

const QuizPainel = () => {
    const [perguntas, setPerguntas] = useState<PerguntaEditavel[]>([]);
    const [removidas, setRemovidas] = useState<number[]>([]);
    const [tentativas, setTentativas] = useState<Tentativa[]>([]);
    const [estado, setEstado] = useState("");

    const carregar = useCallback(async () => {
        const [p, t] = await Promise.all([
            supabase!.from("quiz_perguntas").select("*").order("ordem").order("id"),
            supabase!.from("quiz_tentativas").select("id, nome, acertos, total, oculto, criado_em").order("acertos", { ascending: false }).order("criado_em"),
        ]);
        setPerguntas((p.data as PerguntaEditavel[]) ?? []);
        setTentativas((t.data as Tentativa[]) ?? []);
        setRemovidas([]);
    }, []);

    useEffect(() => {
        carregar();
    }, [carregar]);

    const mudar = (i: number, m: Partial<PerguntaEditavel>) => setPerguntas(perguntas.map((x, j) => (j === i ? { ...x, ...m } : x)));

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        const limpas = perguntas.map((p, i) => {
            const opcoes = p.opcoes.map((o) => o.trim());
            return { ...p, pergunta: p.pergunta.trim(), opcoes, ordem: i };
        });
        if (limpas.some((p) => !p.pergunta || p.opcoes.length < 2 || p.opcoes.some((o) => !o)))
            return setEstado("Cada pergunta precisa de texto e de pelo menos duas opções preenchidas.");
        setEstado("Salvando…");
        if (removidas.length) {
            const { error } = await supabase!.from("quiz_perguntas").delete().in("id", removidas);
            if (error) return setEstado(error.message);
        }
        for (const p of limpas) {
            const dados = { pergunta: p.pergunta, opcoes: p.opcoes, correta: Math.min(p.correta, p.opcoes.length - 1), ordem: p.ordem };
            const { error } = p.id
                ? await supabase!.from("quiz_perguntas").update(dados).eq("id", p.id)
                : await supabase!.from("quiz_perguntas").insert(dados);
            if (error) return setEstado(error.message);
        }
        await carregar();
        setEstado("Salvo!");
        setTimeout(() => setEstado(""), 2500);
    };

    const alternarOculto = async (t: Tentativa) => {
        const { error } = await supabase!.from("quiz_tentativas").update({ oculto: !t.oculto }).eq("id", t.id);
        if (!error) setTentativas(tentativas.map((x) => (x.id === t.id ? { ...x, oculto: !t.oculto } : x)));
    };

    return (
        <div className="config">
            <form onSubmit={salvar}>
                <fieldset>
                    <legend>Perguntas</legend>
                    {perguntas.length === 0 && <p className="painel-dica">Sem perguntas, o quiz não aparece no site.</p>}
                    {tentativas.length > 0 && (
                        <p className="painel-dica">
                            Já há respostas. Mudar o gabarito agora não muda as notas de quem já respondeu.
                        </p>
                    )}
                    {perguntas.map((p, i) => (
                        <div key={p.id ?? `nova-${i}`} className="momento-editor">
                            <label className="campo">
                                <span>Pergunta {i + 1}</span>
                                <input value={p.pergunta} maxLength={160} onChange={(e) => mudar(i, { pergunta: e.target.value })} />
                            </label>
                            <div className="campo" role="radiogroup" aria-label={`Opções da pergunta ${i + 1}`}>
                                <span>Opções (marque a certa)</span>
                                {p.opcoes.map((o, k) => (
                                    <div key={k} className="quiz-opcao-editor">
                                        <input
                                            type="radio"
                                            name={`correta-${i}`}
                                            checked={p.correta === k}
                                            onChange={() => mudar(i, { correta: k })}
                                            aria-label={`Opção ${k + 1} é a certa`}
                                        />
                                        <input
                                            value={o}
                                            maxLength={80}
                                            aria-label={`Opção ${k + 1}`}
                                            onChange={(e) => mudar(i, { opcoes: p.opcoes.map((x, j) => (j === k ? e.target.value : x)) })}
                                        />
                                        {p.opcoes.length > 2 && (
                                            <button
                                                type="button"
                                                className="botao-icone"
                                                aria-label={`Remover opção ${k + 1}`}
                                                onClick={() =>
                                                    mudar(i, {
                                                        opcoes: p.opcoes.filter((_, j) => j !== k),
                                                        correta: p.correta === k ? 0 : p.correta > k ? p.correta - 1 : p.correta,
                                                    })
                                                }
                                            >
                                                <Fechar tamanho={14} />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <div className="momento-acoes">
                                {p.opcoes.length < 5 && (
                                    <button type="button" className="link-sutil pequeno" onClick={() => mudar(i, { opcoes: [...p.opcoes, ""] })}>
                                        Adicionar opção
                                    </button>
                                )}
                                <span className="momento-espaco" />
                                <button
                                    type="button"
                                    className="link-sutil pequeno perigo"
                                    onClick={() => {
                                        if (p.id) setRemovidas([...removidas, p.id]);
                                        setPerguntas(perguntas.filter((_, j) => j !== i));
                                    }}
                                >
                                    Remover pergunta
                                </button>
                            </div>
                        </div>
                    ))}
                    <button
                        type="button"
                        className="botao-secundario"
                        onClick={() => setPerguntas([...perguntas, { pergunta: "", opcoes: ["", ""], correta: 0, ordem: perguntas.length }])}
                    >
                        <Mais tamanho={14} />
                        <span>Adicionar pergunta</span>
                    </button>
                    <p className="painel-dica">O site embaralha a ordem das opções para cada convidado. A resposta certa nunca chega ao navegador.</p>
                </fieldset>

                <div className="painel-linha">
                    <span className="painel-dica" aria-live="polite">
                        {estado}
                    </span>
                    <button className="botao-principal pequeno">
                        <span>Salvar perguntas</span>
                    </button>
                </div>
            </form>

            <fieldset>
                <legend>Ranking ({tentativas.length} respostas)</legend>
                {tentativas.length === 0 && <p className="painel-dica">Ninguém respondeu ainda.</p>}
                <div className="tabela-presentes">
                    {tentativas.map((t) => (
                        <div key={t.id} className={`linha-presente linha-ranking ${t.oculto ? "inativo" : ""}`}>
                            <span className="linha-presente-nome">
                                {t.nome}
                                {t.oculto && <small> · oculto</small>}
                            </span>
                            <span>
                                {t.acertos}/{t.total}
                            </span>
                            <span>{dataHora(t.criado_em)}</span>
                            <button type="button" className="link-sutil pequeno" onClick={() => alternarOculto(t)}>
                                {t.oculto ? "Mostrar" : "Ocultar"}
                            </button>
                        </div>
                    ))}
                </div>
                <p className="painel-dica">Ocultar tira o nome do ranking público, sem apagar a resposta.</p>
            </fieldset>
        </div>
    );
};

// ------------------------------------------------------------ fotos da festa

const FotosPainel = () => {
    const [fotos, setFotos] = useState<FotoFesta[]>([]);
    const [config, setConfig] = useState<Pick<Config, "data_casamento" | "fotos_festa_liberada"> | null>(null);
    const [aberta, setAberta] = useState(false);
    const [qr, setQr] = useState("");
    const [removendo, setRemovendo] = useState<string | null>(null);
    const [aviso, setAviso] = useState("");
    const link = `${window.location.origin}/fotos`;

    const carregar = useCallback(async () => {
        const [f, c, a] = await Promise.all([
            supabase!.from("fotos_festa").select("*").order("criado_em", { ascending: false }),
            supabase!.from("config").select("data_casamento, fotos_festa_liberada").single(),
            supabase!.rpc("festa_aberta"),
        ]);
        setFotos((f.data as FotoFesta[]) ?? []);
        if (c.data) setConfig(c.data as Pick<Config, "data_casamento" | "fotos_festa_liberada">);
        setAberta(!!a.data);
    }, []);

    useEffect(() => {
        carregar();
        const canal = supabase!
            .channel("fotos_festa")
            .on("postgres_changes", { event: "*", schema: "public", table: "fotos_festa" }, () => carregar())
            .subscribe();
        return () => {
            supabase!.removeChannel(canal);
        };
    }, [carregar]);

    useEffect(() => {
        import("qrcode").then(({ default: QRCode }) =>
            QRCode.toDataURL(link, { margin: 2, width: 900, color: { dark: "#2b2420", light: "#fffdf8" } }).then(setQr),
        );
    }, [link]);

    const liberar = async (valor: boolean) => {
        const { error } = await supabase!.from("config").update({ fotos_festa_liberada: valor }).eq("id", 1);
        if (error) return setAviso(error.message);
        await carregar();
    };

    const [baixando, setBaixando] = useState("");

    // Baixa as fotos em tamanho cheio, 4 de cada vez, e entrega um .zip só. Ordem de chegada no nome.
    const baixarTodas = async () => {
        const ordem = [...fotos].reverse();
        const arquivos: { nome: string; dados: Uint8Array; data: Date }[] = new Array(ordem.length);
        let feitas = 0;
        let falhas = 0;
        setBaixando(`0 de ${ordem.length}`);
        const fila = ordem.map((f, i) => [f, i] as const);
        const trabalhar = async () => {
            for (let item = fila.shift(); item; item = fila.shift()) {
                const [f, i] = item;
                try {
                    const r = await fetch(urlFotoFesta(f.caminho));
                    if (!r.ok) throw new Error();
                    const autor = (f.autor ?? "").replace(/[\\/:*?"<>|]/g, "").trim();
                    arquivos[i] = { nome: `${String(i + 1).padStart(3, "0")}${autor ? ` - ${autor}` : ""}.jpg`, dados: new Uint8Array(await r.arrayBuffer()), data: new Date(f.criado_em) };
                } catch {
                    falhas++;
                }
                setBaixando(`${++feitas} de ${ordem.length}`);
            }
        };
        await Promise.all([trabalhar(), trabalhar(), trabalhar(), trabalhar()]);
        const url = URL.createObjectURL(montarZip(arquivos.filter(Boolean)));
        const a = document.createElement("a");
        a.href = url;
        a.download = "fotos-da-festa.zip";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setBaixando("");
        if (falhas) setAviso(`${falhas} foto(s) não baixaram. Tente de novo para pegar todas.`);
    };

    const remover = async (f: FotoFesta) => {
        if (!confirm(`Remover a foto de ${f.autor ?? "convidado"} do mural? Ela é apagada de vez.`)) return;
        setRemovendo(f.id);
        try {
            await removerFotoFesta(f);
            setFotos((lista) => lista.filter((x) => x.id !== f.id));
        } catch (e) {
            setAviso((e as Error).message);
        }
        setRemovendo(null);
    };

    if (!config) return <div className="carregando" aria-busy="true" />;

    return (
        <div className="config">
            <fieldset>
                <legend>Câmera dos convidados</legend>
                <p className="painel-dica">
                    {aberta ? "Aberta agora: quem entrar no site pode mandar fotos." : "Fechada agora."}{" "}
                    {config.data_casamento
                        ? `Abre sozinha à meia-noite de ${dataLonga(config.data_casamento)} e fecha ao meio-dia do dia seguinte (horário de Brasília).`
                        : "Preencha a data do casamento nas configurações para a câmera abrir sozinha no dia."}{" "}
                    As fotos entram no mural na hora, sem aprovação. Aqui você remove as que não quiser.
                </p>
                <label className="alternador">
                    <input type="checkbox" checked={config.fotos_festa_liberada} onChange={(e) => liberar(e.target.checked)} />
                    <span className="alternador-trilho" aria-hidden />
                    <span>Abrir a câmera agora, fora do dia (para testar)</span>
                </label>
                {config.fotos_festa_liberada && (
                    <p className="painel-dica">Lembre de desligar depois do teste e de apagar as fotos de teste aqui embaixo.</p>
                )}
            </fieldset>

            <fieldset>
                <legend>QR code para as mesas</legend>
                <div className="festa-qr">
                    {qr && <img src={qr} alt={`QR code para ${link}`} width={160} height={160} />}
                    <div>
                        <p className="painel-dica">
                            Leva direto para a câmera e o mural, sem passar pela lista de presentes: <strong>{link}</strong>
                        </p>
                        {qr && (
                            <a className="botao-secundario pequeno" href={qr} download="qr-fotos-da-festa.png">
                                Baixar QR code
                            </a>
                        )}
                    </div>
                </div>
            </fieldset>

            <fieldset>
                <legend>Telão</legend>
                <p className="painel-dica">
                    Abra no computador ligado ao projetor ou à TV e aperte "Tela cheia". As fotos passam em rodízio (a mais nova entra na
                    frente), com os recados do mural e o QR code para mandar foto.
                </p>
                <a className="botao-secundario pequeno" style={{ alignSelf: "flex-start" }} href="/telao" target="_blank" rel="noreferrer">
                    Abrir o telão
                </a>
            </fieldset>

            <fieldset>
                <legend>Fotos no mural ({fotos.length})</legend>
                {fotos.length > 0 && (
                    <button className="botao-secundario pequeno" style={{ alignSelf: "flex-start" }} disabled={!!baixando} onClick={baixarTodas}>
                        {baixando ? `Baixando ${baixando}…` : "Baixar todas (.zip)"}
                    </button>
                )}
                {aviso && (
                    <p className="painel-dica" role="alert">
                        {aviso}
                    </p>
                )}
                {fotos.length === 0 && <p className="painel-dica">Nenhuma foto ainda.</p>}
                <ul className="festa-painel-grade">
                    {fotos.map((f) => (
                        <li key={f.id} className={removendo === f.id ? "removendo" : ""}>
                            <a href={urlFotoFesta(f.caminho)} target="_blank" rel="noreferrer">
                                <img src={urlFotoFesta(f.caminho, true)} alt={`Foto de ${f.autor ?? "convidado"}`} loading="lazy" />
                            </a>
                            <span className="festa-painel-info">
                                <span>{f.autor ?? "Convidado"}</span>
                                <small>{dataHora(f.criado_em)}</small>
                            </span>
                            <button type="button" className="link-sutil pequeno perigo" onClick={() => remover(f)} disabled={removendo === f.id}>
                                {removendo === f.id ? "Removendo…" : "Remover"}
                            </button>
                        </li>
                    ))}
                </ul>
            </fieldset>
        </div>
    );
};

// ------------------------------------------------------------ configurações

// Envia um arquivo ao bucket público e devolve a URL.
const enviarArquivo = async (arquivo: File) => {
    const ext = arquivo.name.split(".").pop()?.toLowerCase() || "bin";
    const caminho = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase!.storage.from("presentes").upload(caminho, arquivo, { cacheControl: "31536000" });
    if (error) throw new Error("Não foi possível enviar o arquivo.");
    return supabase!.storage.from("presentes").getPublicUrl(caminho).data.publicUrl;
};

const Configuracoes = () => {
    const [c, setC] = useState<Config | null>(null);
    const [itens, setItens] = useState<Pick<Item, "id" | "nome" | "imagem_url" | "ativo">[]>([]);
    const [estado, setEstado] = useState("");

    useEffect(() => {
        supabase!
            .from("config")
            .select("*")
            .single()
            .then(({ data }) => setC(data as Config));
        supabase!
            .from("itens")
            .select("id, nome, imagem_url, ativo")
            .order("ordem")
            .then(({ data }) => setItens(data ?? []));
    }, []);

    if (!c) return <div className="carregando" aria-busy="true" />;

    // datetime-local trabalha no horário local, sem fuso.
    const local = c.data_casamento ? new Date(new Date(c.data_casamento).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";

    const salvar = async (e: FormEvent) => {
        e.preventDefault();
        setEstado("Salvando…");
        const { error } = await supabase!.from("config").update(c).eq("id", 1);
        setEstado(error ? error.message : "Salvo!");
        setTimeout(() => setEstado(""), 2500);
    };

    const avisar = (texto: string) => {
        setEstado(texto);
        setTimeout(() => setEstado(""), 3000);
    };

    const momento = (i: number, mudanca: Partial<Momento>) =>
        setC({ ...c, historia: c.historia.map((m, j) => (j === i ? { ...m, ...mudanca } : m)) });

    const mover = (i: number, d: number) => {
        const h = [...c.historia];
        [h[i], h[i + d]] = [h[i + d], h[i]];
        setC({ ...c, historia: h });
    };

    const evento = (i: number, mudanca: Partial<Evento>) => setC({ ...c, eventos: c.eventos.map((x, j) => (j === i ? { ...x, ...mudanca } : x)) });
    const duvida = (i: number, mudanca: Partial<Pergunta>) => setC({ ...c, faq: c.faq.map((x, j) => (j === i ? { ...x, ...mudanca } : x)) });

    const fotoEnsaio = (i: number, mudanca: Partial<FotoEnsaio>) => {
        const lista = [...c.ensaio];
        lista[i] = { ...(lista[i] ?? { imagem_url: "", titulo: "" }), ...mudanca };
        setC({ ...c, ensaio: lista.filter((f) => f.imagem_url) });
    };

    const ativos = itens.filter((i) => i.ativo);
    const prontos = [
        { id: "nomes", texto: "Nomes, data e hora do casamento", feito: !!(c.noivo && c.noiva && c.data_casamento) },
        { id: "pix", texto: "Chave Pix, titular e cidade", feito: !!(c.chave_pix && c.nome_recebedor && c.cidade_recebedor) },
        { id: "presentes", texto: "Presentes com foto", detalhe: `${ativos.filter((i) => i.imagem_url).length} de ${ativos.length}`, feito: ativos.length > 0 && ativos.every((i) => i.imagem_url) },
        { id: "historia", texto: "Nossa história com fotos", feito: c.historia.length > 0 && c.historia.every((m) => m.imagem_url) },
        { id: "ensaio", texto: "Quatro fotos do ensaio", detalhe: `${c.ensaio.length} de 4`, feito: c.ensaio.length === 4 },
        { id: "dia", texto: "Programação do dia com endereços", feito: c.eventos.length > 0 && c.eventos.every((e) => e.endereco) },
        { id: "cartao", texto: "Cartão pelo PagBank", detalhe: "Opcional", feito: !!c.pagbank_chave_publica },
    ];

    const campo = (chave: keyof Config, rotulo: string, extra: Record<string, unknown> = {}) => (
        <label className="campo">
            <span>{rotulo}</span>
            <input value={(c[chave] as string) ?? ""} onChange={(e) => setC({ ...c, [chave]: e.target.value })} {...extra} />
        </label>
    );

    return (
        <form className="config" onSubmit={salvar}>
            <div className="grade-tarefas">
                <CartaoTarefa icone={<Check tamanho={19} />} titulo="Antes de divulgar" sub="Confira antes de mandar o link aos convidados" itens={prontos} />
            </div>

            <fieldset>
                <legend>Casal</legend>
                <div className="campos-lado">
                    {campo("noivo", "Noivo")}
                    {campo("noiva", "Noiva")}
                </div>
                <label className="campo">
                    <span>Data e hora do casamento</span>
                    <input
                        type="datetime-local"
                        value={local}
                        onChange={(e) => setC({ ...c, data_casamento: e.target.value ? new Date(e.target.value).toISOString() : null })}
                    />
                </label>
                {campo("frase_capa", "Frase da capa", { maxLength: 120 })}
            </fieldset>

            <fieldset>
                <legend>Pix</legend>
                <div className="campos-lado">
                    <label className="campo">
                        <span>Tipo da chave</span>
                        <select value={c.tipo_chave} onChange={(e) => setC({ ...c, tipo_chave: e.target.value as Config["tipo_chave"] })}>
                            <option value="cpf">CPF</option>
                            <option value="cnpj">CNPJ</option>
                            <option value="telefone">Telefone</option>
                            <option value="email">E-mail</option>
                            <option value="aleatoria">Chave aleatória</option>
                        </select>
                    </label>
                    {campo("chave_pix", "Chave Pix")}
                </div>
                <div className="campos-lado">
                    {campo("nome_recebedor", "Nome do titular", { maxLength: 25 })}
                    {campo("cidade_recebedor", "Cidade do titular", { maxLength: 15 })}
                </div>
                <p className="painel-dica">Faça um Pix de teste de R$ 1 pelo site antes de divulgar o link.</p>
            </fieldset>

            <fieldset>
                <legend>
                    <Cartao tamanho={16} /> Cartão de crédito
                </legend>
                <label className="campo">
                    <span>Chave pública do PagBank</span>
                    <textarea
                        rows={3}
                        value={c.pagbank_chave_publica ?? ""}
                        onChange={(e) => setC({ ...c, pagbank_chave_publica: e.target.value.trim() })}
                        placeholder="MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA…"
                        spellCheck={false}
                    />
                </label>
                <div className="campos-lado">
                    <label className="campo">
                        <span>Acréscimo no cartão (%)</span>
                        <input
                            type="number"
                            min={0}
                            max={20}
                            step={0.01}
                            value={c.taxa_cartao_pct}
                            onChange={(e) => setC({ ...c, taxa_cartao_pct: Math.min(20, Math.max(0, Number(e.target.value) || 0)) })}
                        />
                    </label>
                    {campo("whatsapp", "WhatsApp para dúvidas", { inputMode: "tel", placeholder: "5511999999999" })}
                </div>
                <p className="painel-dica">
                    O convidado paga no próprio site e o pedido se confirma sozinho quando o PagBank aprova. A chave pública não é
                    segredo; o token da conta fica só no servidor. Com acréscimo 0 o casal absorve a taxa. Sem chave, a opção de cartão some do site. Pagamento no CNPJ do MEI conta como
                    faturamento: confirme com o contador.
                </p>
            </fieldset>

            <fieldset>
                <legend>Ensaio (pasta de fotos)</legend>
                <div className="ensaio-editor">
                    {[0, 1, 2, 3].map((i) => {
                        const f = c.ensaio[i];
                        const pode = i <= c.ensaio.length;
                        return (
                            <div key={i} className="ensaio-foto">
                                {f?.imagem_url ? <img src={f.imagem_url} alt="" /> : <img src={`/fotos/ensaio-${i + 1}.svg`} alt="" />}
                                <label className="campo">
                                    <span>Legenda da foto {i + 1}</span>
                                    <input
                                        value={f?.titulo ?? ""}
                                        maxLength={40}
                                        disabled={!f}
                                        onChange={(e) => fotoEnsaio(i, { titulo: e.target.value })}
                                    />
                                </label>
                                <div className="momento-acoes">
                                    <label className={`link-sutil pequeno ${pode ? "" : "desabilitado"}`}>
                                        {f ? "Trocar foto" : "Enviar foto"}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="sr"
                                            disabled={!pode}
                                            onChange={async (e) => {
                                                const arquivo = e.target.files?.[0];
                                                if (!arquivo) return;
                                                try {
                                                    fotoEnsaio(i, { imagem_url: await enviarArquivo(arquivo) });
                                                    avisar("Foto enviada. Clique em Salvar.");
                                                } catch (err) {
                                                    avisar((err as Error).message);
                                                }
                                            }}
                                        />
                                    </label>
                                    {f && (
                                        <button
                                            type="button"
                                            className="link-sutil pequeno perigo"
                                            onClick={() => setC({ ...c, ensaio: c.ensaio.filter((_, j) => j !== i) })}
                                        >
                                            Remover
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
                <p className="painel-dica">
                    Fotos em retrato (3:4), na ordem em que saem da pasta. Sem fotos, a seção não aparece no site. As imagens cinza mostram
                    onde cada uma vai.
                </p>
            </fieldset>

            <fieldset>
                <legend>Lua de mel</legend>
                <div className="campos-lado">
                    {campo("destino_viagem", "Destino", { maxLength: 40, placeholder: "Ex.: Ilhas gregas" })}
                    <label className="campo">
                        <span>Presente que é a cota da viagem</span>
                        <select
                            value={c.item_viagem_id ?? ""}
                            onChange={(e) => setC({ ...c, item_viagem_id: e.target.value ? Number(e.target.value) : null })}
                        >
                            <option value="">Nenhum (esconde o mapa)</option>
                            {itens.map((i) => (
                                <option key={i.id} value={i.id}>
                                    {i.nome}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <p className="painel-dica">O avião do mapa anda conforme as cotas desse presente são confirmadas.</p>
            </fieldset>

            <fieldset>
                <legend>Música ambiente</legend>
                <div className="foto-envio">
                    <span>{c.musica_url ? "Música enviada" : "Nenhuma música (o botão fica escondido)"}</span>
                    <input
                        type="file"
                        accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav"
                        onChange={async (e) => {
                            const arquivo = e.target.files?.[0];
                            if (!arquivo) return;
                            avisar("Enviando a música…");
                            try {
                                setC({ ...c, musica_url: await enviarArquivo(arquivo) });
                                avisar("Música enviada. Clique em Salvar.");
                            } catch (err) {
                                avisar((err as Error).message);
                            }
                        }}
                    />
                    {c.musica_url && (
                        <button type="button" className="link-sutil pequeno" onClick={() => setC({ ...c, musica_url: null })}>
                            Remover música
                        </button>
                    )}
                </div>
                <p className="painel-dica">Ela só toca quando o convidado clica no disco. Use uma música que vocês tenham direito de usar.</p>
            </fieldset>

            <fieldset>
                <legend>O grande dia</legend>
                {c.eventos.length === 0 && <p className="painel-dica">Sem programação, traje ou cores, a seção não aparece no site.</p>}
                {c.eventos.map((ev, i) => (
                    <div key={i} className="momento-editor">
                        <div className="campos-lado">
                            <label className="campo">
                                <span>Horário</span>
                                <input value={ev.horario} maxLength={12} placeholder="16h" onChange={(e) => evento(i, { horario: e.target.value })} />
                            </label>
                            <label className="campo">
                                <span>O quê</span>
                                <input value={ev.titulo} maxLength={40} placeholder="Cerimônia" onChange={(e) => evento(i, { titulo: e.target.value })} />
                            </label>
                        </div>
                        <label className="campo">
                            <span>Local</span>
                            <input value={ev.local} maxLength={80} placeholder="Nome da igreja, sítio ou salão" onChange={(e) => evento(i, { local: e.target.value })} />
                        </label>
                        <label className="campo">
                            <span>Endereço completo (vira o botão de rota)</span>
                            <input value={ev.endereco} maxLength={160} placeholder="Rua, número, cidade, estado" onChange={(e) => evento(i, { endereco: e.target.value })} />
                        </label>
                        <div className="momento-acoes">
                            <span className="momento-espaco" />
                            <button type="button" className="link-sutil pequeno perigo" onClick={() => setC({ ...c, eventos: c.eventos.filter((_, j) => j !== i) })}>
                                Remover
                            </button>
                        </div>
                    </div>
                ))}
                {c.eventos.length < 6 && (
                    <button
                        type="button"
                        className="botao-secundario"
                        onClick={() => setC({ ...c, eventos: [...c.eventos, { horario: "", titulo: "", local: "", endereco: "" }] })}
                    >
                        <Mais tamanho={14} />
                        <span>Adicionar momento do dia</span>
                    </button>
                )}

                <label className="campo">
                    <span>Traje</span>
                    <textarea
                        value={c.traje}
                        maxLength={300}
                        rows={2}
                        placeholder="Ex.: Passeio completo. Cerimônia ao ar livre."
                        onChange={(e) => setC({ ...c, traje: e.target.value })}
                    />
                </label>
                <div className="campo">
                    <span>Cores sugeridas para o traje (até 6)</span>
                    <div className="cores-editor">
                        {c.traje_cores.map((cor, i) => (
                            <span key={i} className="cor-editor">
                                <input
                                    type="color"
                                    value={cor}
                                    aria-label={`Cor ${i + 1}`}
                                    onChange={(e) => setC({ ...c, traje_cores: c.traje_cores.map((x, j) => (j === i ? e.target.value : x)) })}
                                />
                                <button
                                    type="button"
                                    className="link-sutil pequeno perigo"
                                    aria-label={`Remover cor ${i + 1}`}
                                    onClick={() => setC({ ...c, traje_cores: c.traje_cores.filter((_, j) => j !== i) })}
                                >
                                    <Fechar tamanho={12} />
                                </button>
                            </span>
                        ))}
                        {c.traje_cores.length < 6 && (
                            <button type="button" className="botao-secundario pequeno" onClick={() => setC({ ...c, traje_cores: [...c.traje_cores, "#8a9a7b"] })}>
                                <Mais tamanho={14} /> <span>Cor</span>
                            </button>
                        )}
                    </div>
                </div>
                <p className="painel-dica">O botão "Salvar na agenda" usa a data e hora do casamento e o primeiro endereço da lista.</p>
            </fieldset>

            <fieldset>
                <legend>Perguntas frequentes</legend>
                {c.faq.length === 0 && <p className="painel-dica">Sem perguntas, a seção não aparece no site.</p>}
                {c.faq.map((d, i) => (
                    <div key={i} className="momento-editor">
                        <label className="campo">
                            <span>Pergunta</span>
                            <input value={d.pergunta} maxLength={120} onChange={(e) => duvida(i, { pergunta: e.target.value })} />
                        </label>
                        <label className="campo">
                            <span>Resposta</span>
                            <textarea value={d.resposta} maxLength={500} rows={2} onChange={(e) => duvida(i, { resposta: e.target.value })} />
                        </label>
                        <div className="momento-acoes">
                            <span className="momento-espaco" />
                            <button
                                type="button"
                                className="link-sutil pequeno"
                                disabled={i === 0}
                                onClick={() => {
                                    const l = [...c.faq];
                                    [l[i - 1], l[i]] = [l[i], l[i - 1]];
                                    setC({ ...c, faq: l });
                                }}
                            >
                                Subir
                            </button>
                            <button type="button" className="link-sutil pequeno perigo" onClick={() => setC({ ...c, faq: c.faq.filter((_, j) => j !== i) })}>
                                Remover
                            </button>
                        </div>
                    </div>
                ))}
                {c.faq.length < 20 && (
                    <button type="button" className="botao-secundario" onClick={() => setC({ ...c, faq: [...c.faq, { pergunta: "", resposta: "" }] })}>
                        <Mais tamanho={14} />
                        <span>Adicionar pergunta</span>
                    </button>
                )}
                <p className="painel-dica">Ideias: acompanhante, crianças, estacionamento, hospedagem, até que horas vai a festa.</p>
            </fieldset>

            <fieldset>
                <legend>Nossa história</legend>
                {c.historia.length === 0 && <p className="painel-dica">Sem momentos, a seção não aparece no site.</p>}
                {c.historia.map((m, i) => (
                    <div key={i} className="momento-editor">
                        <div className="campos-lado">
                            <label className="campo">
                                <span>Quando</span>
                                <input value={m.data} maxLength={20} onChange={(e) => momento(i, { data: e.target.value })} placeholder="2019" />
                            </label>
                            <label className="campo">
                                <span>Título</span>
                                <input value={m.titulo} maxLength={60} onChange={(e) => momento(i, { titulo: e.target.value })} />
                            </label>
                        </div>
                        <label className="campo">
                            <span>Texto</span>
                            <textarea value={m.texto} maxLength={280} rows={2} onChange={(e) => momento(i, { texto: e.target.value })} />
                        </label>
                        <div className="momento-acoes">
                            <label className="link-sutil pequeno">
                                {m.imagem_url ? "Trocar foto" : "Enviar foto"}
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="sr"
                                    onChange={async (e) => {
                                        const arquivo = e.target.files?.[0];
                                        if (!arquivo) return;
                                        try {
                                            momento(i, { imagem_url: await enviarArquivo(arquivo) });
                                        } catch (err) {
                                            avisar((err as Error).message);
                                        }
                                    }}
                                />
                            </label>
                            {m.imagem_url && <img src={m.imagem_url} alt="" className="momento-miniatura" />}
                            <span className="momento-espaco" />
                            <button type="button" className="link-sutil pequeno" disabled={i === 0} onClick={() => mover(i, -1)}>
                                Subir
                            </button>
                            <button type="button" className="link-sutil pequeno" disabled={i === c.historia.length - 1} onClick={() => mover(i, 1)}>
                                Descer
                            </button>
                            <button
                                type="button"
                                className="link-sutil pequeno perigo"
                                onClick={() => setC({ ...c, historia: c.historia.filter((_, j) => j !== i) })}
                            >
                                Remover
                            </button>
                        </div>
                    </div>
                ))}
                <button
                    type="button"
                    className="botao-secundario"
                    onClick={() => setC({ ...c, historia: [...c.historia, { data: "", titulo: "", texto: "", imagem_url: null }] })}
                >
                    <Mais tamanho={14} />
                    <span>Adicionar momento</span>
                </button>
            </fieldset>

            <div className="painel-linha">
                <span className="painel-dica" aria-live="polite">
                    {estado}
                </span>
                <button className="botao-principal pequeno">
                    <span>Salvar</span>
                </button>
            </div>
        </form>
    );
};
