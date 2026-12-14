import { useEffect, useRef, useState, type FormEvent } from "react";
import { criarPedido, modoDemo, pagarCartao, type Config, type Letra, type Metodo, type Papel, type PedidoCriado, type StatusCartao } from "../lib/api";
import { entregarLembranca, gerarLembranca } from "../lib/lembranca";
import { useCarrinho } from "../lib/carrinho";
import { reais } from "../lib/formato";
import { carregarPagBank, criptografarCartao } from "../lib/pagbank";
import { gerarPix } from "../lib/pix";
import { ChuvaArroz } from "./ChuvaArroz";
import { Cartao, Check, Copiar, Fechar, Pix, Seta } from "./Icones";
import { PagamentoCartao, type DadosFormCartao } from "./PagamentoCartao";
import { Papel as PapelRecado } from "./Mural3D";

const papeis: { valor: Papel; rotulo: string }[] = [
    { valor: "linho", rotulo: "Linho" },
    { valor: "kraft", rotulo: "Kraft" },
    { valor: "floral", rotulo: "Floral" },
    { valor: "noite", rotulo: "Noite" },
];

type Etapa = "dados" | "pix" | "cartao" | "obrigado";

// Mensagem pronta para o WhatsApp do casal, com o código do pedido.
const linkWhats = (numero: string, texto: string) => `https://wa.me/${numero.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;

export const Checkout = ({ config, aberto, fechar }: { config: Config; aberto: boolean; fechar: () => void }) => {
    const { linhas, total, limpar } = useCarrinho();
    const [etapa, setEtapa] = useState<Etapa>("dados");
    const [nome, setNome] = useState("");
    const [recado, setRecado] = useState("");
    const [anonimo, setAnonimo] = useState(false);
    const [papel, setPapel] = useState<Papel>("linho");
    const [letra, setLetra] = useState<Letra>("classica");
    const [presentes, setPresentes] = useState("");
    const [chuva, setChuva] = useState(0);
    const [gerandoCartao, setGerandoCartao] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const [pedido, setPedido] = useState<PedidoCriado | null>(null);
    const [resumo, setResumo] = useState("");
    const [qr, setQr] = useState("");
    const [codigoPix, setCodigoPix] = useState("");
    const [copiado, setCopiado] = useState<"" | "codigo" | "chave" | "valor" | "pedido">("");
    const [metodo, setMetodo] = useState<Metodo>("pix");
    const [pagando, setPagando] = useState(false);
    const [statusCartao, setStatusCartao] = useState<StatusCartao | null>(null);
    const [erroCartao, setErroCartao] = useState("");
    const temCartao = !!config.pagbank_chave_publica;
    const totalCartao = Math.round(total * (1 + (config.taxa_cartao_pct || 0) / 100));
    const caixa = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (aberto) caixa.current?.focus();
    }, [aberto]);

    useEffect(() => {
        if (!aberto) return;
        const esc = (e: KeyboardEvent) => e.key === "Escape" && encerrar();
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    });

    const encerrar = () => {
        fechar();
        // Depois do Pix gerado, volta ao começo na próxima compra.
        if (etapa !== "dados") {
            setTimeout(() => {
                setEtapa("dados");
                setPedido(null);
                setStatusCartao(null);
                setErroCartao("");
                setRecado("");
                setAnonimo(false);
            }, 400);
        }
    };

    const enviar = async (e: FormEvent) => {
        e.preventDefault();
        setErro("");
        setEnviando(true);
        try {
            const novo = await criarPedido(
                nome,
                linhas.map((l) => (l.valor ? { item_id: l.item.id, valor_centavos: l.valor } : { item_id: l.item.id, quantidade: l.quantidade })),
                recado,
                anonimo,
                papel,
                letra,
                temCartao ? metodo : "pix",
            );
            setResumo(linhas.map((l) => `${l.quantidade > 1 ? `${l.quantidade}× ` : ""}${l.item.nome}`).join(", "));
            const nomes = linhas.map((l) => l.item.nome);
            setPresentes(nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : nomes[0]);
            if (temCartao && metodo === "cartao") {
                setPedido(novo);
                limpar();
                setEtapa("cartao");
                return;
            }
            const descricao = linhas.length === 1 ? linhas[0].item.nome : `${linhas.length} presentes`;
            // O QR usa o total que o banco calculou, nunca o do navegador.
            const codigo = gerarPix({
                chave: config.chave_pix,
                tipoChave: config.tipo_chave,
                nome: config.nome_recebedor,
                cidade: config.cidade_recebedor,
                valorCentavos: novo.total_centavos,
                txid: novo.codigo,
                descricao,
            });
            setCodigoPix(codigo);
            // O gerador de QR só é baixado quando alguém paga por Pix.
            const { default: QRCode } = await import("qrcode");
            setQr(await QRCode.toDataURL(codigo, { margin: 1, width: 560, color: { dark: "#2b2420", light: "#fffdf8" } }));
            setChuva(Date.now());
            setPedido(novo);
            limpar();
            setEtapa("pix");
        } catch (err) {
            setErro(err instanceof Error ? err.message : "Não foi possível gerar o Pix.");
        } finally {
            setEnviando(false);
        }
    };

    // Criptografa no navegador (SDK do PagBank) e manda só o texto cifrado para a Edge Function.
    const pagar = async (d: DadosFormCartao) => {
        if (!pedido) return;
        setErroCartao("");
        setPagando(true);
        try {
            const cartao = modoDemo ? `demo-${d.numero.slice(-4)}` : await criptografarCartao(config.pagbank_chave_publica, d);
            const status = await pagarCartao(pedido.id, { cartao, titular: d.titular, cpf: d.cpf, email: d.email });
            setStatusCartao(status);
            setChuva(Date.now());
            // Um instante para o cartão comemorar antes de virar a página.
            setTimeout(() => setEtapa("obrigado"), status === "PAID" ? 1100 : 300);
        } catch (err) {
            setErroCartao(err instanceof Error ? err.message : "Não foi possível processar o cartão. Tente de novo.");
        } finally {
            setPagando(false);
        }
    };

    const baixarCartao = async () => {
        setGerandoCartao(true);
        try {
            const blob = await gerarLembranca({ convidado: nome.split(" ")[0], noivo: config.noivo, noiva: config.noiva, presente: presentes });
            await entregarLembranca(blob, "lembranca-casamento.png");
        } finally {
            setGerandoCartao(false);
        }
    };

    const copiar = async (texto: string, qual: typeof copiado) => {
        await navigator.clipboard.writeText(texto);
        setCopiado(qual);
        setTimeout(() => setCopiado(""), 2200);
    };

    return (
        <>
        <ChuvaArroz disparo={chuva} />
        <div className={`modal-fundo ${aberto ? "aberto" : ""}`} onClick={encerrar} aria-hidden={!aberto}>
            <div
                ref={caixa}
                tabIndex={-1}
                className="modal moldura"
                role="dialog"
                aria-modal="true"
                aria-labelledby="checkout-titulo"
                onClick={(e) => e.stopPropagation()}
                inert={!aberto}
            >
                <div className="modal-nucleo moldura-nucleo">
                    <button className="botao-icone modal-fechar" onClick={encerrar} aria-label="Fechar">
                        <Fechar />
                    </button>

                    {etapa === "dados" && (
                        <form onSubmit={enviar} className="checkout-form">
                            <span className="sobrancelha">Quase lá</span>
                            <h2 id="checkout-titulo" className="modal-titulo">
                                Quem está presenteando?
                            </h2>
                            <p className="modal-texto">
                                Seu nome ajuda {config.noivo.split(" ")[0]} e {config.noiva.split(" ")[0]} a saberem de quem veio o
                                carinho.
                            </p>

                            <label className="campo">
                                <span>Seu nome</span>
                                <input
                                    value={nome}
                                    onChange={(e) => setNome(e.target.value)}
                                    required
                                    minLength={2}
                                    maxLength={80}
                                    autoComplete="name"
                                    placeholder="Como os noivos te conhecem"
                                />
                            </label>

                            <label className="campo">
                                <span>
                                    Recado para o mural <em>(opcional)</em>
                                </span>
                                <textarea
                                    value={recado}
                                    onChange={(e) => setRecado(e.target.value)}
                                    maxLength={500}
                                    rows={3}
                                    placeholder="Deixe uma mensagem para o casal"
                                />
                                <small className="campo-contador">{recado.length}/500</small>
                            </label>

                            {recado.trim() && (
                                <>
                                    <div className="estilo-recado">
                                        <div className="estilo-opcoes">
                                            <fieldset>
                                                <legend>Papel</legend>
                                                <div className="estilo-papeis">
                                                    {papeis.map((p) => (
                                                        <label key={p.valor} className={`estilo-papel papel-${p.valor}`} title={p.rotulo}>
                                                            <input
                                                                type="radio"
                                                                name="papel"
                                                                value={p.valor}
                                                                checked={papel === p.valor}
                                                                onChange={() => setPapel(p.valor)}
                                                            />
                                                            <span className="sr">{p.rotulo}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                            </fieldset>
                                            <fieldset>
                                                <legend>Letra</legend>
                                                <div className="estilo-letras">
                                                    {(["classica", "manuscrita"] as const).map((l) => (
                                                        <label key={l} className={`estilo-letra letra-${l}`}>
                                                            <input
                                                                type="radio"
                                                                name="letra"
                                                                value={l}
                                                                checked={letra === l}
                                                                onChange={() => setLetra(l)}
                                                            />
                                                            <span>{l === "classica" ? "Clássica" : "À mão"}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                            </fieldset>
                                        </div>
                                        <div className="estilo-previa moldura-ouro" aria-hidden>
                                            <span className="quadro-moldura">
                                                <PapelRecado
                                                    recado={{ recado, autor: anonimo ? null : nome.trim() || "Seu nome", papel, letra }}
                                                />
                                            </span>
                                        </div>
                                    </div>
                                    <label className="alternador">
                                        <input type="checkbox" checked={anonimo} onChange={(e) => setAnonimo(e.target.checked)} />
                                        <span className="alternador-trilho" aria-hidden />
                                        <span>Publicar o recado como anônimo</span>
                                    </label>
                                </>
                            )}

                            {temCartao && (
                                <fieldset className="metodos">
                                    <legend>Como você quer pagar?</legend>
                                    <label className={`metodo ${metodo === "pix" ? "ativo" : ""}`}>
                                        <input type="radio" name="metodo" checked={metodo === "pix"} onChange={() => setMetodo("pix")} />
                                        <span className="metodo-icone" aria-hidden>
                                            <Pix tamanho={20} />
                                        </span>
                                        <span className="metodo-texto">
                                            <strong>Pix</strong>
                                            <small>Na hora, sem taxa</small>
                                        </span>
                                    </label>
                                    <label className={`metodo ${metodo === "cartao" ? "ativo" : ""}`}>
                                        <input
                                            type="radio"
                                            name="metodo"
                                            checked={metodo === "cartao"}
                                            onChange={() => {
                                                setMetodo("cartao");
                                                // Adianta o download do SDK enquanto o convidado termina o formulário.
                                                if (!modoDemo) carregarPagBank().catch(() => undefined);
                                            }}
                                        />
                                        <span className="metodo-icone" aria-hidden>
                                            <Cartao tamanho={20} />
                                        </span>
                                        <span className="metodo-texto">
                                            <strong>Cartão</strong>
                                            <small>
                                                {config.taxa_cartao_pct > 0
                                                    ? `Crédito à vista, +${String(config.taxa_cartao_pct).replace(".", ",")}% de taxa`
                                                    : "Crédito à vista, aqui mesmo"}
                                            </small>
                                        </span>
                                    </label>
                                </fieldset>
                            )}

                            <div className="checkout-total">
                                <span>Total do presente</span>
                                <strong>{reais(temCartao && metodo === "cartao" ? totalCartao : total)}</strong>
                            </div>

                            {erro && (
                                <p className="aviso-erro" role="alert">
                                    {erro}
                                </p>
                            )}

                            <button className="botao-principal largo" disabled={enviando || linhas.length === 0}>
                                <span>
                                    {temCartao && metodo === "cartao"
                                        ? enviando
                                            ? "Preparando…"
                                            : "Continuar para o cartão"
                                        : enviando
                                          ? "Gerando o Pix…"
                                          : "Gerar Pix"}
                                </span>
                                <span className="botao-principal-icone">
                                    <Seta tamanho={16} />
                                </span>
                            </button>
                        </form>
                    )}

                    {etapa === "pix" && pedido && (
                        <div className="checkout-pix">
                            <span className="sobrancelha">Pedido {pedido.codigo}</span>
                            <h2 id="checkout-titulo" className="modal-titulo">
                                Agora é só pagar o Pix
                            </h2>
                            <p className="modal-texto">{resumo}</p>

                            <div className="pix-valor">{reais(pedido.total_centavos)}</div>

                            <div className="pix-qr">
                                <img src={qr} alt={`QR Code do Pix de ${reais(pedido.total_centavos)}`} />
                            </div>

                            <button className="botao-secundario largo" onClick={() => copiar(codigoPix, "codigo")}>
                                {copiado === "codigo" ? <Check /> : <Copiar />}
                                <span>{copiado === "codigo" ? "Código copiado" : "Copiar Pix copia e cola"}</span>
                            </button>

                            <div className="pix-chave">
                                <div>
                                    <span className="pix-chave-rotulo">Ou use a chave Pix</span>
                                    <span className="pix-chave-valor">{config.chave_pix}</span>
                                    <span className="pix-chave-nome">{config.nome_recebedor}</span>
                                </div>
                                <button
                                    className="botao-icone"
                                    onClick={() => copiar(config.chave_pix, "chave")}
                                    aria-label="Copiar chave Pix"
                                >
                                    {copiado === "chave" ? <Check /> : <Copiar />}
                                </button>
                            </div>

                            <p className="pix-dica">
                                Pagando pela chave, digite o valor exato de {reais(pedido.total_centavos)} e, se o banco deixar, escreva{" "}
                                <strong>{pedido.codigo}</strong> na mensagem.
                            </p>

                            <button className="botao-principal largo" onClick={() => setEtapa("obrigado")}>
                                <span>Já fiz o Pix</span>
                                <span className="botao-principal-icone">
                                    <Check tamanho={16} />
                                </span>
                            </button>
                        </div>
                    )}

                    {etapa === "cartao" && pedido && (
                        <div className="checkout-pix checkout-cartao">
                            <span className="sobrancelha">Pedido {pedido.codigo}</span>
                            <h2 id="checkout-titulo" className="modal-titulo">
                                Pague com cartão
                            </h2>
                            <p className="modal-texto">{resumo}</p>
                            <PagamentoCartao
                                total={pedido.total_centavos}
                                monograma={[config.noivo.trim()[0] ?? "", config.noiva.trim()[0] ?? ""]}
                                nomeSugerido={nome}
                                enviando={pagando}
                                aprovado={statusCartao === "PAID"}
                                erro={erroCartao}
                                aoPagar={pagar}
                            />
                            {config.whatsapp && (
                                <p className="pix-dica">
                                    Algum problema?{" "}
                                    <a
                                        href={linkWhats(config.whatsapp, `Oi! Tive um problema para pagar no cartão o pedido ${pedido.codigo} (${reais(pedido.total_centavos)}) da lista de presentes.`)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        Fale com os noivos
                                    </a>
                                    .
                                </p>
                            )}
                        </div>
                    )}

                    {etapa === "obrigado" && (
                        <div className="checkout-obrigado">
                            <span className="obrigado-selo">
                                <Check tamanho={28} />
                            </span>
                            <h2 id="checkout-titulo" className="modal-titulo">
                                Muito obrigado, {nome.split(" ")[0]}!
                            </h2>
                            <p className="modal-texto">
                                {statusCartao === "PAID"
                                    ? `Pagamento aprovado! O presente já saiu da lista${recado.trim() ? " e seu recado já está no mural" : ""}.`
                                    : statusCartao
                                      ? `O PagBank está conferindo o pagamento. Quando aprovar, o presente sai da lista${recado.trim() ? " e seu recado aparece no mural" : ""}.`
                                      : `Assim que os noivos confirmarem o pagamento, o presente sai da lista${recado.trim() ? " e seu recado aparece no mural" : ""}.`}
                            </p>
                            <button className="botao-principal largo" onClick={baixarCartao} disabled={gerandoCartao}>
                                <span>{gerandoCartao ? "Preparando o cartão…" : "Baixar cartão de lembrança"}</span>
                                <span className="botao-principal-icone">
                                    <Seta tamanho={16} />
                                </span>
                            </button>
                            <button className="botao-secundario largo" onClick={encerrar}>
                                Voltar para a lista
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
        </>
    );
};

