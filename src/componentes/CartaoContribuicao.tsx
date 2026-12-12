import { useId, useState, type FormEvent } from "react";
import type { Item, ProgressoContribuicao } from "../lib/api";
import { useCarrinho } from "../lib/carrinho";
import { reais } from "../lib/formato";
import { Check, Presente } from "./Icones";

// "1.234,56", "150" ou "R$ 80,00" viram centavos.
const lerValor = (texto: string) => {
    const limpo = texto.replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
    const n = Number(limpo);
    return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

// Presente em que o convidado escolhe o valor. Com meta, é uma vaquinha com barra; sem meta, valor livre.
export const CartaoContribuicao = ({ item, progresso }: { item: Item; progresso?: ProgressoContribuicao }) => {
    const { linhas, contribuir, abrir, quantidadeTotal } = useCarrinho();
    const noCarrinho = linhas.find((l) => l.item.id === item.id)?.valor;
    const [texto, setTexto] = useState("");
    const [erro, setErro] = useState("");
    const id = useId();

    const meta = item.meta_centavos;
    const arrecadado = progresso?.arrecadado_centavos ?? 0;
    const pct = meta ? Math.min(100, Math.round((arrecadado / meta) * 100)) : 0;
    const atingida = !!meta && arrecadado >= meta;

    const escolher = (valor: number) => {
        setErro("");
        if (valor < item.valor_centavos) return setErro(`O mínimo é ${reais(item.valor_centavos)}.`);
        if (valor > 10000000) return setErro("Valor alto demais para um presente só.");
        contribuir(item, valor);
        setTexto("");
        if (quantidadeTotal === 0) abrir();
    };

    const enviar = (e: FormEvent) => {
        e.preventDefault();
        escolher(lerValor(texto));
    };

    return (
        <article className={`cartao cartao-contribuicao ${atingida ? "esgotado" : ""}`}>
            <div className="cartao-nucleo">
                <div className="cartao-foto">
                    {item.imagem_url ? (
                        <img src={item.imagem_url} alt="" loading="lazy" />
                    ) : (
                        <div className="cartao-foto-vazia">
                            <Presente tamanho={34} />
                        </div>
                    )}
                    <span className={`selo ${atingida ? "selo-dado" : ""}`}>{atingida ? "Meta atingida" : meta ? "Presente em grupo" : "Valor livre"}</span>
                </div>

                <div className="cartao-corpo">
                    <h3 className="cartao-nome">{item.nome}</h3>
                    {item.descricao && <p className="cartao-desc">{item.descricao}</p>}

                    {meta && (
                        <div className="vaquinha">
                            <div
                                className="vaquinha-trilho"
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={pct}
                                aria-label={`${pct}% da meta de ${reais(meta)}`}
                            >
                                <span style={{ width: `${pct}%` }} />
                            </div>
                            <p className="vaquinha-legenda">
                                <strong>{pct}%</strong> de {reais(meta)}
                                {progresso && progresso.pessoas > 0 && (
                                    <span>
                                        {" "}
                                        · {progresso.pessoas} {progresso.pessoas === 1 ? "pessoa" : "pessoas"}
                                    </span>
                                )}
                            </p>
                            {progresso && progresso.aguardando > 0 && (
                                <p className="vaquinha-aguardando">
                                    + {progresso.aguardando} {progresso.aguardando === 1 ? "contribuição aguardando" : "contribuições aguardando"} confirmação
                                </p>
                            )}
                        </div>
                    )}

                    {atingida ? (
                        <div className="cartao-rodape">
                            <span className="cartao-obrigado">Obrigado a todos!</span>
                        </div>
                    ) : (
                        <form className="contribuir" onSubmit={enviar}>
                            {item.sugestoes.length > 0 && (
                                <div className="contribuir-sugestoes" role="group" aria-label="Valores sugeridos">
                                    {item.sugestoes.map((s) => (
                                        <button
                                            type="button"
                                            key={s.rotulo + s.valor_centavos}
                                            className={`sugestao ${noCarrinho === s.valor_centavos ? "ativa" : ""}`}
                                            onClick={() => escolher(s.valor_centavos)}
                                        >
                                            <span>{s.rotulo}</span>
                                            <strong>{reais(s.valor_centavos)}</strong>
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="contribuir-livre">
                                <label htmlFor={id} className="sr">
                                    Outro valor
                                </label>
                                <span className="contribuir-moeda" aria-hidden>
                                    R$
                                </span>
                                <input
                                    id={id}
                                    inputMode="decimal"
                                    placeholder={noCarrinho ? (noCarrinho / 100).toFixed(2).replace(".", ",") : "Outro valor"}
                                    value={texto}
                                    onChange={(e) => setTexto(e.target.value)}
                                />
                                <button className="botao-redondo" disabled={!texto} aria-label={`Contribuir para ${item.nome}`} title="Adicionar ao carrinho">
                                    <Check />
                                </button>
                            </div>
                            <p className={`contribuir-nota ${erro ? "erro" : ""}`} role={erro ? "alert" : undefined}>
                                {erro || (noCarrinho ? `${reais(noCarrinho)} no carrinho. Escolha outro para trocar.` : `A partir de ${reais(item.valor_centavos)}.`)}
                            </p>
                        </form>
                    )}
                </div>
            </div>
        </article>
    );
};
