import { useEffect, useState, type FormEvent } from "react";
import {
    buscarConvite,
    lerConvite,
    ondeSento,
    responderConvite,
    type Busca,
    type Convite,
    type ConviteAchado,
    type Lugar,
    type PessoaConvite,
} from "../lib/api";
import { dataLonga, textoMesa } from "../lib/formato";
import { Check, Seta } from "./Icones";
import { Revelar } from "./Revelar";

// O link do convite (?convite=K7P2QX) fica guardado no aparelho: quem volta ao site depois cai direto no convite.
const CHAVE = "casei:convite";

const lerCodigo = () => {
    const daUrl = new URLSearchParams(window.location.search).get("convite");
    if (daUrl) {
        localStorage.setItem(CHAVE, daUrl.trim().toUpperCase());
        return daUrl.trim().toUpperCase();
    }
    return localStorage.getItem(CHAVE);
};

type Aberto = { codigo: string; via: "link" | "busca"; rotulo: string; mensagem: string; respondido: boolean; mesa: string | null; pessoas: PessoaConvite[] };

const deConvite = (c: Convite): Aberto => ({
    codigo: c.codigo,
    via: "link",
    rotulo: c.rotulo,
    mensagem: c.mensagem ?? "",
    respondido: c.respondido,
    mesa: c.mesa,
    pessoas: c.pessoas,
});

const deAchado = (c: ConviteAchado): Aberto => ({
    codigo: c.codigo!,
    via: "busca",
    rotulo: "",
    mensagem: "",
    respondido: false,
    mesa: null,
    pessoas: c.pessoas.map((p) => ({ ...p, presenca: null, restricao: null })),
});

const linkNoivos = (whatsapp: string) => (whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "")}` : "");

type Props = { aberta: boolean; prazo: string | null; mesas: boolean; whatsapp: string };

export const Presenca = ({ aberta, prazo, mesas, whatsapp }: Props) => {
    const [convite, setConvite] = useState<Aberto | null>(null);
    const [carregando, setCarregando] = useState(() => !!lerCodigo());
    const [aviso, setAviso] = useState("");

    useEffect(() => {
        const codigo = lerCodigo();
        if (!codigo) return;
        lerConvite(codigo)
            .then((c) => {
                if (c) setConvite(deConvite(c));
                else {
                    localStorage.removeItem(CHAVE);
                    setAviso("Não encontramos o convite desse link. Procure pelo seu nome aqui embaixo.");
                }
            })
            .catch((e: Error) => setAviso(e.message))
            .finally(() => setCarregando(false));
    }, []);

    return (
        <section id="presenca" className="secao secao-presenca">
            <Revelar className="secao-cabeca">
                <span className="sobrancelha">Confirmação de presença</span>
                <h2 className="secao-titulo">
                    Você <em>vem?</em>
                </h2>
                <p className="secao-texto">
                    {aberta
                        ? `Confirme quem do seu convite vai${prazo ? ` até ${dataLonga(`${prazo}T12:00:00`)}` : ""}. Assim a gente acerta mesa e cardápio.`
                        : "O prazo para confirmar já passou. Se algo mudou, fale com a gente."}
                </p>
            </Revelar>

            <div className="presenca-palco">
                <div className="moldura">
                    <div className="moldura-nucleo presenca-nucleo">
                        {carregando ? (
                            <p className="presenca-espera" aria-busy="true">
                                Abrindo o seu convite…
                            </p>
                        ) : convite ? (
                            <Formulario
                                convite={convite}
                                aberta={aberta}
                                whatsapp={whatsapp}
                                trocar={() => {
                                    localStorage.removeItem(CHAVE);
                                    setConvite(null);
                                }}
                            />
                        ) : (
                            <Procura aberta={aberta} whatsapp={whatsapp} aviso={aviso} abrir={setConvite} />
                        )}
                    </div>
                </div>
                {mesas && <OndeSento />}
            </div>
        </section>
    );
};

// ------------------------------------------------------------ busca pelo nome

const Procura = ({ aberta, whatsapp, aviso, abrir }: { aberta: boolean; whatsapp: string; aviso: string; abrir: (c: Aberto) => void }) => {
    const [nome, setNome] = useState("");
    const [busca, setBusca] = useState<Busca | null>(null);
    const [buscando, setBuscando] = useState(false);
    const [erro, setErro] = useState("");
    const noivos = linkNoivos(whatsapp);

    const procurar = async (e: FormEvent) => {
        e.preventDefault();
        setErro("");
        setBusca(null);
        setBuscando(true);
        try {
            const r = await buscarConvite(nome);
            // Um convite só, ainda sem resposta: abre direto.
            if (r.convites.length === 1 && r.convites[0].codigo && aberta) return abrir(deAchado(r.convites[0]));
            setBusca(r);
        } catch (err) {
            setErro((err as Error).message);
        } finally {
            setBuscando(false);
        }
    };

    return (
        <form className="presenca-busca" onSubmit={procurar}>
            {aviso && <p className="aviso-erro">{aviso}</p>}
            <p className="presenca-dica">Recebeu o link do convite? Abra por ele. Se não, procure pelo seu nome.</p>
            <label className="campo">
                <span>Seu nome e sobrenome, como no convite</span>
                <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} autoComplete="name" placeholder="Ex.: Lúcia Andrade" required />
            </label>
            {erro && (
                <p className="aviso-erro" role="alert">
                    {erro}
                </p>
            )}
            <button className="botao-principal largo" disabled={buscando}>
                <span>{buscando ? "Procurando…" : "Procurar meu convite"}</span>
                <span className="botao-principal-icone">
                    <Seta tamanho={16} />
                </span>
            </button>

            {busca && (
                <div className="presenca-achados" role="status">
                    {busca.muitos && <p>Esse nome aparece em muitos convites. Use o link que você recebeu ou escreva o nome completo.</p>}
                    {!busca.muitos && busca.convites.length === 0 && (
                        <p>
                            Não achamos esse nome. Confira a grafia, use o sobrenome que está no convite
                            {noivos ? (
                                <>
                                    {" "}
                                    ou{" "}
                                    <a className="link-sutil" href={noivos} target="_blank" rel="noreferrer">
                                        fale com os noivos
                                    </a>
                                </>
                            ) : null}
                            .
                        </p>
                    )}
                    {busca.convites.map((c, i) => (
                        <div key={i} className="presenca-achado">
                            <span className="presenca-achado-nomes">{c.pessoas.map((p) => p.nome).join(", ")}</span>
                            {c.respondido ? (
                                <small>
                                    Já respondido. Para mudar, use o link do convite
                                    {noivos ? (
                                        <>
                                            {" "}
                                            ou{" "}
                                            <a className="link-sutil" href={noivos} target="_blank" rel="noreferrer">
                                                fale com os noivos
                                            </a>
                                        </>
                                    ) : null}
                                    .
                                </small>
                            ) : aberta ? (
                                <button type="button" className="botao-secundario pequeno" onClick={() => abrir(deAchado(c))}>
                                    É o meu
                                </button>
                            ) : null}
                        </div>
                    ))}
                </div>
            )}
        </form>
    );
};

// ------------------------------------------------------------ resposta

const Formulario = ({ convite, aberta, whatsapp, trocar }: { convite: Aberto; aberta: boolean; whatsapp: string; trocar: () => void }) => {
    const [pessoas, setPessoas] = useState(convite.pessoas);
    const [mensagem, setMensagem] = useState(convite.mensagem);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    // Já respondido (pelo link): mostra o resumo; "Mudar resposta" volta ao formulário.
    const [pronto, setPronto] = useState(convite.respondido);
    const noivos = linkNoivos(whatsapp);

    const marcar = (i: number, mudanca: Partial<PessoaConvite>) => setPessoas((lista) => lista.map((p, j) => (j === i ? { ...p, ...mudanca } : p)));

    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        if (pessoas.some((p) => p.presenca == null)) return setErro("Marque se cada pessoa vai ou não.");
        setErro("");
        setEnviando(true);
        try {
            await responderConvite(
                convite.codigo,
                pessoas.map((p) => ({ id: p.id!, presenca: !!p.presenca, restricao: p.restricao ?? "" })),
                mensagem,
                convite.via,
            );
            setPronto(true);
        } catch (err) {
            setErro((err as Error).message);
        } finally {
            setEnviando(false);
        }
    };

    const vem = pessoas.filter((p) => p.presenca);
    const titulo = convite.rotulo || pessoas.map((p) => p.nome.split(" ")[0]).join(", ");

    if (pronto)
        return (
            <div className="presenca-pronto" role="status">
                <span className="presenca-selo" aria-hidden>
                    <Check tamanho={22} />
                </span>
                <h3>{vem.length > 0 ? "Até a festa!" : "Obrigado por avisar"}</h3>
                <p>
                    {vem.length === 0
                        ? "Vamos sentir a falta de vocês."
                        : vem.length === pessoas.length
                          ? pessoas.length === 1
                              ? "Presença confirmada."
                              : `Todos confirmados: ${vem.map((p) => p.nome.split(" ")[0]).join(", ")}.`
                          : `Confirmados: ${vem.map((p) => p.nome.split(" ")[0]).join(", ")}.`}
                </p>
                {convite.mesa && vem.length > 0 && <p className="presenca-mesa">{textoMesa(convite.mesa)}</p>}
                {convite.via === "link" && aberta ? (
                    <button className="link-sutil pequeno" onClick={() => setPronto(false)}>
                        Mudar resposta
                    </button>
                ) : (
                    convite.via === "busca" && (
                        <p className="presenca-dica">
                            Para mudar depois, use o link do convite
                            {noivos ? (
                                <>
                                    {" "}
                                    ou{" "}
                                    <a className="link-sutil" href={noivos} target="_blank" rel="noreferrer">
                                        fale com os noivos
                                    </a>
                                </>
                            ) : null}
                            .
                        </p>
                    )
                )}
            </div>
        );

    return (
        <form className="presenca-form" onSubmit={enviar}>
            <div className="presenca-topo">
                <h3>{titulo}</h3>
                <button type="button" className="link-sutil pequeno" onClick={trocar}>
                    Não é o meu convite
                </button>
            </div>

            {!aberta && <p className="aviso-erro">O prazo para confirmar já passou. Fale com os noivos se algo mudou.</p>}

            <ul className="presenca-pessoas">
                {pessoas.map((p, i) => (
                    <li key={p.id ?? i} className="presenca-pessoa">
                        <div className="presenca-linha">
                            <span className="presenca-nome">{p.nome}</span>
                            <div className="presenca-escolha" role="radiogroup" aria-label={`${p.nome} vai?`}>
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={p.presenca === true}
                                    className={p.presenca === true ? "sim" : ""}
                                    onClick={() => marcar(i, { presenca: true })}
                                    disabled={!aberta}
                                >
                                    Vou
                                </button>
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={p.presenca === false}
                                    className={p.presenca === false ? "nao" : ""}
                                    onClick={() => marcar(i, { presenca: false })}
                                    disabled={!aberta}
                                >
                                    Não vou
                                </button>
                            </div>
                        </div>
                        {p.presenca && (
                            <label className="campo presenca-restricao">
                                <span>
                                    Restrição alimentar <em>(se tiver)</em>
                                </span>
                                <input
                                    value={p.restricao ?? ""}
                                    onChange={(e) => marcar(i, { restricao: e.target.value })}
                                    maxLength={120}
                                    placeholder="Ex.: vegetariana, sem glúten"
                                />
                            </label>
                        )}
                    </li>
                ))}
            </ul>

            <label className="campo">
                <span>
                    Um recado para os noivos <em>(opcional)</em>
                </span>
                <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={500} rows={2} />
            </label>

            {erro && (
                <p className="aviso-erro" role="alert">
                    {erro}
                </p>
            )}

            {aberta && (
                <button className="botao-principal largo" disabled={enviando}>
                    <span>{enviando ? "Enviando…" : "Enviar resposta"}</span>
                    <span className="botao-principal-icone">
                        <Seta tamanho={16} />
                    </span>
                </button>
            )}
        </form>
    );
};

// ------------------------------------------------------------ onde eu sento

export const OndeSento = ({ titulo = true }: { titulo?: boolean }) => {
    const [nome, setNome] = useState("");
    const [lugares, setLugares] = useState<Lugar[] | null>(null);
    const [erro, setErro] = useState("");
    const [buscando, setBuscando] = useState(false);

    const procurar = async (e: FormEvent) => {
        e.preventDefault();
        setErro("");
        setBuscando(true);
        try {
            setLugares(await ondeSento(nome));
        } catch (err) {
            setLugares(null);
            setErro((err as Error).message);
        } finally {
            setBuscando(false);
        }
    };

    return (
        <form className="onde-sento" onSubmit={procurar}>
            {titulo && (
                <h3>
                    Onde eu <em>sento?</em>
                </h3>
            )}
            <div className="onde-sento-linha">
                <label className="campo">
                    <span className="visualmente-oculto">Nome e sobrenome</span>
                    <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} autoComplete="name" placeholder="Nome e sobrenome" required />
                </label>
                <button className="botao-secundario" disabled={buscando}>
                    {buscando ? "…" : "Ver mesa"}
                </button>
            </div>
            <div role="status" aria-live="polite">
                {erro && <p className="aviso-erro">{erro}</p>}
                {lugares && lugares.length === 0 && <p className="presenca-dica">Não achamos esse nome. Tente como está no convite.</p>}
                {lugares && lugares.length > 0 && (
                    <ul className="onde-sento-lista">
                        {lugares.map((l, i) => (
                            <li key={i}>
                                <span>{l.nome}</span>
                                <strong>{l.mesa ? textoMesa(l.mesa) : "Mesa ainda não definida"}</strong>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </form>
    );
};
