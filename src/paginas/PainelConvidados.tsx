import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/api";
import { dataHora, textoMesa } from "../lib/formato";
import { Copiar, Fechar, Mais } from "../componentes/Icones";

type Pessoa = { id: string; nome: string; presenca: boolean | null; restricao: string | null; ordem: number };
type Convite = {
    id: string;
    codigo: string;
    rotulo: string;
    mesa: string | null;
    mensagem: string | null;
    respondido_em: string | null;
    convidados: Pessoa[];
};
type Filtro = "todos" | "sem" | "vem" | "nao";

const linkDo = (codigo: string) => `${window.location.origin}/?convite=${codigo}`;
const nomeDo = (c: Convite) => c.rotulo || c.convidados.map((p) => p.nome).join(", ");

// "Família Souza: José Souza, Ana Souza | 4" → rótulo, nomes e mesa. Rótulo e mesa são opcionais.
const lerLinha = (linha: string) => {
    const [antes, mesa = ""] = linha.split("|");
    const dois = antes.indexOf(":");
    const rotulo = dois >= 0 ? antes.slice(0, dois).trim() : "";
    const nomes = (dois >= 0 ? antes.slice(dois + 1) : antes)
        .split(/[,;]| e (?=[A-ZÀ-Ý])/)
        .map((n) => n.trim())
        .filter((n) => n.length >= 2);
    return { rotulo, nomes, mesa: mesa.trim() };
};

// Excel em português abre CSV com ";" e precisa do BOM para os acentos.
const baixarCsv = (convites: Convite[]) => {
    const campo = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const linhas = [["Nome", "Convite", "Mesa", "Presença", "Restrição alimentar", "Recado"].map(campo).join(";")];
    convites.forEach((c) =>
        [...c.convidados]
            .sort((a, b) => a.ordem - b.ordem)
            .forEach((p) =>
                linhas.push(
                    [p.nome, nomeDo(c), c.mesa ?? "", p.presenca == null ? "Sem resposta" : p.presenca ? "Vai" : "Não vai", p.restricao ?? "", c.mensagem ?? ""]
                        .map(campo)
                        .join(";"),
                ),
            ),
    );
    const url = URL.createObjectURL(new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "convidados.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const Convidados = () => {
    const [convites, setConvites] = useState<Convite[] | null>(null);
    const [config, setConfig] = useState<{ presenca_ate: string | null; mesas_visiveis: boolean } | null>(null);
    const [filtro, setFiltro] = useState<Filtro>("todos");
    const [procura, setProcura] = useState("");
    const [lista, setLista] = useState("");
    const [aviso, setAviso] = useState("");
    const [ocupado, setOcupado] = useState(false);
    const [copiado, setCopiado] = useState<string | null>(null);

    const carregar = useCallback(async () => {
        const [c, cfg] = await Promise.all([
            supabase!.from("convites").select("*, convidados(id, nome, presenca, restricao, ordem)").order("criado_em"),
            supabase!.from("config").select("presenca_ate, mesas_visiveis").single(),
        ]);
        if (c.error) setAviso(c.error.message);
        setConvites((c.data as Convite[]) ?? []);
        if (cfg.data) setConfig(cfg.data);
    }, []);

    useEffect(() => {
        carregar();
        const canal = supabase!
            .channel("convites")
            .on("postgres_changes", { event: "*", schema: "public", table: "convites" }, () => carregar())
            .subscribe();
        return () => {
            supabase!.removeChannel(canal);
        };
    }, [carregar]);

    const pessoas = useMemo(() => (convites ?? []).flatMap((c) => c.convidados), [convites]);
    const vem = pessoas.filter((p) => p.presenca === true);
    const restricoes = vem.filter((p) => p.restricao);

    const visiveis = useMemo(() => {
        const termo = procura.trim().toLowerCase();
        return (convites ?? []).filter((c) => {
            if (termo && !`${c.rotulo} ${c.convidados.map((p) => p.nome).join(" ")} ${c.mesa ?? ""}`.toLowerCase().includes(termo)) return false;
            if (filtro === "sem") return !c.respondido_em;
            if (filtro === "vem") return c.convidados.some((p) => p.presenca);
            if (filtro === "nao") return !!c.respondido_em && c.convidados.every((p) => p.presenca === false);
            return true;
        });
    }, [convites, filtro, procura]);

    const salvarConfig = async (mudanca: Partial<NonNullable<typeof config>>) => {
        setConfig((x) => (x ? { ...x, ...mudanca } : x));
        const { error } = await supabase!.from("config").update(mudanca).eq("id", 1);
        if (error) setAviso(error.message);
    };

    const adicionar = async () => {
        const linhas = lista.split("\n").map(lerLinha).filter((l) => l.nomes.length > 0);
        if (!linhas.length) return setAviso("Escreva pelo menos um convite, um por linha.");
        setOcupado(true);
        setAviso("");
        let feitos = 0;
        for (const l of linhas) {
            const { error } = await supabase!.rpc("criar_convite", { p_rotulo: l.rotulo, p_nomes: l.nomes, p_mesa: l.mesa });
            if (error) {
                setAviso(`Parou na linha ${feitos + 1}: ${error.message}`);
                break;
            }
            feitos++;
        }
        // Tira da caixa o que já entrou; o que falhou fica para corrigir.
        setLista((t) => t.split("\n").filter((l) => lerLinha(l).nomes.length > 0).slice(feitos).join("\n"));
        setOcupado(false);
        carregar();
    };

    const copiar = async (c: Convite) => {
        await navigator.clipboard.writeText(linkDo(c.codigo));
        setCopiado(c.id);
        setTimeout(() => setCopiado(null), 1800);
    };

    if (!convites || !config) return <div className="carregando" aria-busy="true" />;

    return (
        <section className="config">
            <div className="resumo resumo-quatro">
                <div className="resumo-bloco">
                    <span>Confirmados</span>
                    <strong>{vem.length}</strong>
                </div>
                <div className="resumo-bloco">
                    <span>Não vão</span>
                    <strong>{pessoas.filter((p) => p.presenca === false).length}</strong>
                </div>
                <div className="resumo-bloco">
                    <span>Sem resposta</span>
                    <strong>{pessoas.filter((p) => p.presenca == null).length}</strong>
                </div>
                <div className="resumo-bloco">
                    <span>Convidados</span>
                    <strong>{pessoas.length}</strong>
                </div>
            </div>

            <fieldset>
                <legend>Como funciona</legend>
                <p className="painel-dica">
                    Cada convite (uma família, um casal) ganha um link próprio. Mande o link no WhatsApp: por ele o convidado confirma e pode mudar a
                    resposta depois. Quem perder o link acha o convite pelo nome e sobrenome no site, mas aí só consegue responder uma vez.
                </p>
                <div className="campos-lado">
                    <label className="campo">
                        <span>Confirmar até</span>
                        <input type="date" value={config.presenca_ate ?? ""} onChange={(e) => salvarConfig({ presenca_ate: e.target.value || null })} />
                    </label>
                </div>
                <label className="alternador">
                    <input type="checkbox" checked={config.mesas_visiveis} onChange={(e) => salvarConfig({ mesas_visiveis: e.target.checked })} />
                    <span className="alternador-trilho" aria-hidden />
                    <span>Mostrar as mesas já (no dia da festa elas aparecem sozinhas)</span>
                </label>
            </fieldset>

            <fieldset>
                <legend>Adicionar convites</legend>
                <p className="painel-dica">
                    Um convite por linha. Nomes separados por vírgula. Para dar um nome ao convite, use dois-pontos; para a mesa, uma barra no fim.
                    <br />
                    Ex.: <code>Família Souza: José Souza, Ana Souza | 4</code> ou só <code>Maria Silva, Pedro Lima</code>
                </p>
                <label className="campo">
                    <span className="visualmente-oculto">Convites, um por linha</span>
                    <textarea value={lista} onChange={(e) => setLista(e.target.value)} rows={5} placeholder={"Família Souza: José Souza, Ana Souza | 4\nMaria Silva"} />
                </label>
                <button className="botao-principal pequeno" style={{ alignSelf: "flex-start" }} disabled={ocupado || !lista.trim()} onClick={adicionar}>
                    <Mais tamanho={14} /> <span>{ocupado ? "Adicionando…" : `Adicionar ${lista.split("\n").filter((l) => lerLinha(l).nomes.length).length || ""} convite(s)`}</span>
                </button>
            </fieldset>

            {restricoes.length > 0 && (
                <fieldset>
                    <legend>Restrições alimentares ({restricoes.length})</legend>
                    <ul className="convidados-restricoes">
                        {restricoes.map((p) => (
                            <li key={p.id}>
                                <span>{p.nome}</span>
                                <span>{p.restricao}</span>
                            </li>
                        ))}
                    </ul>
                </fieldset>
            )}

            {aviso && (
                <p className="aviso-erro" role="alert">
                    {aviso}
                </p>
            )}

            <div className="painel-linha convidados-barra">
                <div className="filtros">
                    {(
                        [
                            ["todos", "Todos"],
                            ["sem", "Sem resposta"],
                            ["vem", "Vêm"],
                            ["nao", "Não vêm"],
                        ] as const
                    ).map(([id, rotulo]) => (
                        <button key={id} className={`filtro ${filtro === id ? "ativo" : ""}`} onClick={() => setFiltro(id)}>
                            {rotulo}
                        </button>
                    ))}
                </div>
                <button className="botao-secundario pequeno" onClick={() => baixarCsv(convites)} disabled={!convites.length}>
                    Baixar planilha (CSV)
                </button>
            </div>

            <label className="campo">
                <span className="visualmente-oculto">Procurar convite</span>
                <input value={procura} onChange={(e) => setProcura(e.target.value)} placeholder="Procurar por nome ou mesa" />
            </label>

            {visiveis.length === 0 && <p className="vazio">{convites.length ? "Nenhum convite nesse filtro." : "Nenhum convite cadastrado ainda."}</p>}

            <ul className="pedidos">
                {visiveis.map((c) => (
                    <LinhaConvite key={c.id} convite={c} copiar={() => copiar(c)} copiado={copiado === c.id} mudou={carregar} avisar={setAviso} />
                ))}
            </ul>
        </section>
    );
};

const LinhaConvite = ({
    convite: c,
    copiar,
    copiado,
    mudou,
    avisar,
}: {
    convite: Convite;
    copiar: () => void;
    copiado: boolean;
    mudou: () => void;
    avisar: (t: string) => void;
}) => {
    const [editando, setEditando] = useState(false);
    const [rotulo, setRotulo] = useState(c.rotulo);
    const [mesa, setMesa] = useState(c.mesa ?? "");
    const [nomes, setNomes] = useState(() => [...c.convidados].sort((a, b) => a.ordem - b.ordem).map((p) => ({ id: p.id as string | null, nome: p.nome })));
    const [salvando, setSalvando] = useState(false);
    const ordenados = [...c.convidados].sort((a, b) => a.ordem - b.ordem);
    const mensagemWhats = `Oi! Este é o convite do nosso casamento. Confirme sua presença por aqui: ${linkDo(c.codigo)}`;

    const salvar = async () => {
        const validos = nomes.filter((n) => n.nome.trim().length >= 2);
        if (!validos.length) return avisar("O convite precisa de pelo menos um nome. Para apagar, use Excluir.");
        setSalvando(true);
        const sb = supabase!;
        const removidos = c.convidados.filter((p) => !validos.some((n) => n.id === p.id)).map((p) => p.id);
        const passos = [
            sb.from("convites").update({ rotulo: rotulo.trim(), mesa: mesa.trim() || null }).eq("id", c.id),
            ...(removidos.length ? [sb.from("convidados").delete().in("id", removidos)] : []),
            ...validos.map((n, ordem) =>
                n.id
                    ? sb.from("convidados").update({ nome: n.nome.trim(), ordem }).eq("id", n.id)
                    : sb.from("convidados").insert({ convite_id: c.id, nome: n.nome.trim(), ordem }),
            ),
        ];
        const erros = (await Promise.all(passos)).filter((r) => r.error);
        setSalvando(false);
        if (erros.length) return avisar(erros[0].error!.message);
        setEditando(false);
        mudou();
    };

    const excluir = async () => {
        if (!confirm(`Excluir o convite de ${nomeDo(c)}? O link para de funcionar e as respostas somem.`)) return;
        const { error } = await supabase!.from("convites").delete().eq("id", c.id);
        if (error) return avisar(error.message);
        mudou();
    };

    if (editando)
        return (
            <li className="pedido convite-editor">
                <div className="campos-lado">
                    <label className="campo">
                        <span>
                            Nome do convite <em>(opcional)</em>
                        </span>
                        <input value={rotulo} onChange={(e) => setRotulo(e.target.value)} maxLength={80} placeholder="Família Souza" />
                    </label>
                    <label className="campo" style={{ maxWidth: "9rem" }}>
                        <span>Mesa</span>
                        <input value={mesa} onChange={(e) => setMesa(e.target.value)} maxLength={30} />
                    </label>
                </div>
                {nomes.map((n, i) => (
                    <div key={n.id ?? `novo-${i}`} className="campos-lado convite-pessoa">
                        <label className="campo">
                            <span className="visualmente-oculto">Nome {i + 1}</span>
                            <input value={n.nome} onChange={(e) => setNomes((l) => l.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} maxLength={80} />
                        </label>
                        <button type="button" className="botao-secundario pequeno" aria-label={`Tirar ${n.nome}`} onClick={() => setNomes((l) => l.filter((_, j) => j !== i))}>
                            <Fechar tamanho={14} />
                        </button>
                    </div>
                ))}
                <div className="pedido-botoes">
                    <button type="button" className="link-sutil pequeno" onClick={() => setNomes((l) => [...l, { id: null, nome: "" }])}>
                        + Pessoa
                    </button>
                    <span style={{ flex: 1 }} />
                    <button type="button" className="botao-secundario pequeno" onClick={() => setEditando(false)}>
                        Cancelar
                    </button>
                    <button type="button" className="botao-principal pequeno" disabled={salvando} onClick={salvar}>
                        <span>{salvando ? "Salvando…" : "Salvar"}</span>
                    </button>
                </div>
            </li>
        );

    return (
        <li className="pedido">
            <div className="pedido-cabeca">
                <div>
                    <span className="pedido-codigo">{c.codigo}</span>
                    <span className="pedido-nome">{c.rotulo || "Convite"}</span>
                </div>
                <span className="convite-mesa">{c.mesa ? textoMesa(c.mesa) : "Sem mesa"}</span>
            </div>
            <ul className="convite-pessoas">
                {ordenados.map((p) => (
                    <li key={p.id}>
                        <span className={`convite-status ${p.presenca == null ? "sem" : p.presenca ? "vem" : "nao"}`}>
                            {p.presenca == null ? "Sem resposta" : p.presenca ? "Vai" : "Não vai"}
                        </span>
                        <span>{p.nome}</span>
                        {p.restricao && <small>{p.restricao}</small>}
                    </li>
                ))}
            </ul>
            {c.mensagem && <blockquote className="pedido-recado">“{c.mensagem}”</blockquote>}
            <div className="pedido-rodape">
                <span className="pedido-data">{c.respondido_em ? `Respondeu ${dataHora(c.respondido_em)}` : "Ainda não respondeu"}</span>
                <div className="pedido-botoes">
                    <button className="link-sutil pequeno" onClick={excluir}>
                        Excluir
                    </button>
                    <button className="link-sutil pequeno" onClick={() => setEditando(true)}>
                        Editar
                    </button>
                    <button className="botao-secundario pequeno" onClick={copiar}>
                        <Copiar tamanho={14} /> {copiado ? "Copiado!" : "Copiar link"}
                    </button>
                    <a className="botao-principal pequeno" href={`https://wa.me/?text=${encodeURIComponent(mensagemWhats)}`} target="_blank" rel="noreferrer">
                        <span>WhatsApp</span>
                    </a>
                </div>
            </div>
        </li>
    );
};
