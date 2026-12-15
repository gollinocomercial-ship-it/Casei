import { useCallback, useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { buscarMuralFesta, enviarFotoFesta, urlFotoFesta, type FotoFesta, type MuralFesta } from "../lib/api";
import { prepararFoto } from "../lib/foto";
import { Camera, Fechar, Seta } from "./Icones";
import { Revelar } from "./Revelar";
import "./FotosFesta.css";

const POR_VEZ = 24;
const CHAVE_NOME = "casei-nome-festa";

// Número estável a partir do id: cada foto mantém a inclinação entre consultas.
const hash = (texto: string) => {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
    return (h >>> 0) / 4294967295;
};

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

// Busca o mural e, com a festa aberta, consulta de novo de tempos em tempos (fotos novas e removidas).
export const useMuralFesta = (intervalo: number) => {
    const [mural, setMural] = useState<MuralFesta | null>(null);
    const [novas, setNovas] = useState<Set<string>>(new Set());
    const conhecidas = useRef<Set<string> | null>(null);

    const carregar = useCallback(async () => {
        const m = await buscarMuralFesta().catch(() => null);
        if (!m) return;
        if (conhecidas.current) {
            const chegaram = m.fotos.filter((f) => !conhecidas.current!.has(f.id)).map((f) => f.id);
            if (chegaram.length) setNovas(new Set(chegaram));
        }
        conhecidas.current = new Set(m.fotos.map((f) => f.id));
        setMural(m);
    }, []);

    useEffect(() => {
        carregar();
        // Voltou para a aba (celular desbloqueado na festa): atualiza na hora.
        const voltar = () => document.visibilityState === "visible" && carregar();
        document.addEventListener("visibilitychange", voltar);
        return () => document.removeEventListener("visibilitychange", voltar);
    }, [carregar]);

    const aberta = !!mural?.aberta;
    useEffect(() => {
        if (!aberta) return;
        const timer = setInterval(() => document.visibilityState === "visible" && carregar(), intervalo);
        return () => clearInterval(timer);
    }, [aberta, carregar, intervalo]);

    // A foto de quem enviou entra na hora, sem esperar a próxima consulta.
    const acrescentar = useCallback((foto: FotoFesta) => {
        conhecidas.current?.add(foto.id);
        setNovas(new Set([foto.id]));
        setMural((m) => m && { ...m, fotos: [foto, ...m.fotos.filter((f) => f.id !== foto.id)] });
    }, []);

    return { mural, novas, acrescentar };
};

type Props = {
    mural: MuralFesta;
    novas: Set<string>;
    acrescentar: (foto: FotoFesta) => void;
    // Na página /fotos (QR das mesas) o título é outro e a câmera fica em destaque.
    pagina?: boolean;
};

export const FotosFesta = ({ mural, novas, acrescentar, pagina = false }: Props) => {
    const [visiveis, setVisiveis] = useState(POR_VEZ);
    const [aberta, setAberta] = useState<string | null>(null);
    // Cada foto escolhida ganha um número: "Tirar outra" remonta o envio do zero.
    const [envio, setEnvio] = useState<{ arquivo: File; n: number } | null>(null);
    const camera = useRef<HTMLInputElement>(null);
    const galeria = useRef<HTMLInputElement>(null);
    const { fotos } = mural;

    const escolher = (e: ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0];
        // Limpa o campo: a mesma foto escolhida de novo dispara o change outra vez.
        e.target.value = "";
        if (f) setEnvio((e) => ({ arquivo: f, n: (e?.n ?? 0) + 1 }));
    };

    const lista = fotos.slice(0, visiveis);
    // Removida pelo painel enquanto estava aberta: fecha sozinha.
    const indiceAberta = aberta ? fotos.findIndex((f) => f.id === aberta) : -1;

    return (
        <>
            <Revelar className="secao-cabeca">
                <span className="sobrancelha festa-ao-vivo">{mural.aberta ? "Ao vivo da festa" : "Da festa"}</span>
                <h2 className="secao-titulo">
                    {pagina ? (
                        <>
                            Mural da <em>festa</em>
                        </>
                    ) : (
                        <>
                            Fotos da <em>festa</em>
                        </>
                    )}
                </h2>
                <p className="secao-texto">
                    {mural.aberta
                        ? "Tirou uma foto boa? Ela vai direto para cá, e todo mundo vê na hora."
                        : "A festa acabou, mas as fotos de quem estava lá ficam aqui."}
                </p>
            </Revelar>

            {mural.aberta && (
                <div className="festa-camera">
                    <button type="button" className="botao-principal festa-botao" onClick={() => camera.current?.click()}>
                        <span>Tirar foto</span>
                        <span className="botao-principal-icone">
                            <Camera tamanho={18} />
                        </span>
                    </button>
                    <button type="button" className="link-sutil" onClick={() => galeria.current?.click()}>
                        ou escolher da galeria
                    </button>
                    <input ref={camera} type="file" accept="image/*" capture="environment" onChange={escolher} hidden />
                    <input ref={galeria} type="file" accept="image/*" onChange={escolher} hidden />
                </div>
            )}

            {fotos.length === 0 ? (
                <p className="vazio">A primeira foto da festa pode ser a sua.</p>
            ) : (
                <ul className="festa-grade">
                    {lista.map((f) => {
                        const h = hash(f.id);
                        return (
                            <li
                                key={f.id}
                                className={`festa-foto ${novas.has(f.id) ? "festa-foto-chegou" : ""}`}
                                style={{ "--rot": `${((h - 0.5) * 5).toFixed(2)}deg` } as CSSProperties}
                            >
                                {/* O nome acessível começa pelo texto visível (WCAG 2.5.3): quem usa voz diz o nome e abre. */}
                                <button type="button" onClick={() => setAberta(f.id)}>
                                    <img src={urlFotoFesta(f.caminho, true)} alt="" loading="lazy" decoding="async" />
                                    <span className="festa-legenda">
                                        <span>
                                            {f.autor ?? "Convidado"}
                                            <span className="visualmente-oculto">, ver a foto</span>
                                        </span>
                                        <time dateTime={f.criado_em}>{hora(f.criado_em)}</time>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {fotos.length > visiveis && (
                <button className="botao-secundario galeria-mais" onClick={() => setVisiveis((v) => v + POR_VEZ)}>
                    Ver mais fotos ({fotos.length - visiveis})
                </button>
            )}

            {indiceAberta >= 0 && <Ampliada fotos={fotos} indice={indiceAberta} mudar={(i) => setAberta(fotos[i].id)} fechar={() => setAberta(null)} />}
            {envio && (
                <Envio
                    key={envio.n}
                    arquivo={envio.arquivo}
                    fechar={() => setEnvio(null)}
                    outra={() => camera.current?.click()}
                    enviada={(f) => {
                        acrescentar(f);
                        setEnvio(null);
                    }}
                />
            )}
        </>
    );
};

// ------------------------------------------------------------ envio

const Envio = ({ arquivo, fechar, outra, enviada }: { arquivo: File; fechar: () => void; outra: () => void; enviada: (f: FotoFesta) => void }) => {
    const [preparada, setPreparada] = useState<{ foto: Blob; miniatura: Blob; url: string } | null>(null);
    const [nome, setNome] = useState(() => localStorage.getItem(CHAVE_NOME) ?? "");
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const caixa = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let vivo = true;
        let url = "";
        prepararFoto(arquivo).then(
            (p) => {
                if (!vivo) return;
                url = URL.createObjectURL(p.miniatura);
                setPreparada({ ...p, url });
            },
            (e: Error) => vivo && setErro(e.message),
        );
        return () => {
            vivo = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [arquivo]);

    useEffect(() => {
        caixa.current?.focus();
        const esc = (e: KeyboardEvent) => e.key === "Escape" && !enviando && fechar();
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    }, [fechar, enviando]);

    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        if (!preparada || enviando) return;
        setEnviando(true);
        setErro("");
        localStorage.setItem(CHAVE_NOME, nome.trim());
        try {
            enviada(await enviarFotoFesta(preparada.foto, preparada.miniatura, nome));
        } catch (er) {
            setErro((er as Error).message);
            setEnviando(false);
        }
    };

    return createPortal(
        <div className="modal-fundo aberto festa-modal" onClick={() => !enviando && fechar()}>
            <div
                ref={caixa}
                tabIndex={-1}
                className="modal moldura"
                role="dialog"
                aria-modal="true"
                aria-labelledby="festa-envio-titulo"
                onClick={(e) => e.stopPropagation()}
            >
                <form className="modal-nucleo moldura-nucleo" onSubmit={enviar}>
                    <button type="button" className="botao-icone modal-fechar" onClick={fechar} disabled={enviando} aria-label="Fechar">
                        <Fechar />
                    </button>
                    <span className="sobrancelha">Mural da festa</span>
                    <h2 id="festa-envio-titulo" className="modal-titulo">
                        Ficou boa?
                    </h2>

                    <div className="festa-previa" aria-busy={!preparada && !erro}>
                        {preparada ? <img src={preparada.url} alt="Sua foto" /> : !erro && <span className="festa-previa-carregando">Preparando a foto…</span>}
                    </div>

                    <label className="campo">
                        <span>
                            Seu nome <em>(opcional)</em>
                        </span>
                        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} autoComplete="name" placeholder="Aparece embaixo da foto" />
                    </label>

                    {erro && (
                        <p className="festa-erro" role="alert">
                            {erro}
                        </p>
                    )}

                    <button className="botao-principal largo" disabled={!preparada || enviando}>
                        <span>{enviando ? "Enviando…" : "Mandar para o mural"}</span>
                        <span className="botao-principal-icone">
                            <Seta tamanho={16} />
                        </span>
                    </button>
                    <button type="button" className="link-sutil festa-outra" onClick={outra} disabled={enviando}>
                        Tirar outra
                    </button>
                </form>
            </div>
        </div>,
        document.body,
    );
};

// ------------------------------------------------------------ foto ampliada

const Ampliada = ({ fotos, indice, mudar, fechar }: { fotos: FotoFesta[]; indice: number; mudar: (i: number) => void; fechar: () => void }) => {
    const foto = fotos[indice];
    const fecharBotao = useRef<HTMLButtonElement>(null);
    const inicioToque = useRef<number | null>(null);
    const anterior = indice > 0 ? () => mudar(indice - 1) : undefined;
    const proxima = indice < fotos.length - 1 ? () => mudar(indice + 1) : undefined;

    useEffect(() => {
        fecharBotao.current?.focus();
    }, []);

    useEffect(() => {
        const tecla = (e: KeyboardEvent) => {
            if (e.key === "Escape") fechar();
            if (e.key === "ArrowLeft") anterior?.();
            if (e.key === "ArrowRight") proxima?.();
        };
        window.addEventListener("keydown", tecla);
        return () => window.removeEventListener("keydown", tecla);
    });

    return createPortal(
        <div
            className="festa-ampliada"
            onClick={fechar}
            onTouchStart={(e) => (inicioToque.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
                if (inicioToque.current === null) return;
                const dx = e.changedTouches[0].clientX - inicioToque.current;
                inicioToque.current = null;
                if (dx > 50) anterior?.();
                if (dx < -50) proxima?.();
            }}
        >
            <figure role="dialog" aria-modal="true" aria-label={`Foto de ${foto.autor ?? "um convidado"}`} onClick={(e) => e.stopPropagation()}>
                {/* A miniatura, já em cache, fica por baixo enquanto a foto grande carrega. */}
                <img key={foto.id} src={urlFotoFesta(foto.caminho)} alt="" style={{ backgroundImage: `url(${urlFotoFesta(foto.caminho, true)})` }} />
                <figcaption>
                    <span>{foto.autor ?? "Convidado"}</span>
                    <time dateTime={foto.criado_em}>{hora(foto.criado_em)}</time>
                </figcaption>
                <button ref={fecharBotao} className="botao-icone festa-ampliada-fechar" onClick={fechar} aria-label="Fechar foto">
                    <Fechar />
                </button>
            </figure>
            {anterior && (
                <button className="festa-ampliada-seta anterior" onClick={(e) => (e.stopPropagation(), anterior())} aria-label="Foto anterior">
                    ‹
                </button>
            )}
            {proxima && (
                <button className="festa-ampliada-seta proxima" onClick={(e) => (e.stopPropagation(), proxima())} aria-label="Próxima foto">
                    ›
                </button>
            )}
        </div>,
        document.body,
    );
};
