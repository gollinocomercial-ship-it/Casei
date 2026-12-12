import { useEffect } from "react";
import { useCarrinho, valorLinha } from "../lib/carrinho";
import { reais } from "../lib/formato";
import { Fechar, Mais, Menos, Presente, Seta } from "./Icones";

export const Carrinho = ({ aoFinalizar }: { aoFinalizar: () => void }) => {
    const { linhas, total, aberto, fechar, alterar, remover } = useCarrinho();

    useEffect(() => {
        if (!aberto) return;
        const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
        window.addEventListener("keydown", esc);
        return () => window.removeEventListener("keydown", esc);
    }, [aberto, fechar]);

    return (
        <div className={`gaveta-fundo ${aberto ? "aberta" : ""}`} onClick={fechar} aria-hidden={!aberto}>
            <aside
                className="gaveta"
                role="dialog"
                aria-modal="true"
                aria-label="Seu carrinho"
                onClick={(e) => e.stopPropagation()}
                inert={!aberto}
            >
                <header className="gaveta-topo">
                    <div>
                        <span className="sobrancelha">Seu carrinho</span>
                        <h2 className="gaveta-titulo">Presentes escolhidos</h2>
                    </div>
                    <button className="botao-icone" onClick={fechar} aria-label="Fechar carrinho">
                        <Fechar />
                    </button>
                </header>

                {linhas.length === 0 ? (
                    <div className="gaveta-vazia">
                        <Presente tamanho={40} />
                        <p>Nenhum presente por aqui ainda.</p>
                        <button className="link-sutil" onClick={fechar}>
                            Ver a lista
                        </button>
                    </div>
                ) : (
                    <>
                        <ul className="gaveta-lista">
                            {linhas.map((linha) => {
                                const { item, quantidade } = linha;
                                return (
                                <li key={item.id} className="gaveta-linha">
                                    <div className="gaveta-linha-info">
                                        <span className="gaveta-linha-nome">{item.nome}</span>
                                        <span className="gaveta-linha-valor">{linha.valor ? "Sua contribuição" : `${reais(item.valor_centavos)} cada`}</span>
                                        <button className="link-sutil pequeno" onClick={() => remover(item.id)}>
                                            Remover
                                        </button>
                                    </div>
                                    {linha.valor ? (
                                        <strong className="gaveta-linha-total">{reais(valorLinha(linha))}</strong>
                                    ) : (
                                    <div className="seletor" aria-label={`Quantidade de ${item.nome}`}>
                                        <button onClick={() => alterar(item.id, quantidade - 1)} aria-label="Diminuir">
                                            <Menos tamanho={14} />
                                        </button>
                                        <span aria-live="polite">{quantidade}</span>
                                        <button
                                            onClick={() => alterar(item.id, quantidade + 1)}
                                            disabled={quantidade >= item.estoque}
                                            aria-label="Aumentar"
                                        >
                                            <Mais tamanho={14} />
                                        </button>
                                    </div>
                                    )}
                                </li>
                                );
                            })}
                        </ul>

                        <footer className="gaveta-rodape">
                            <div className="gaveta-total">
                                <span>Total</span>
                                <strong>{reais(total)}</strong>
                            </div>
                            <button className="botao-principal largo" onClick={aoFinalizar}>
                                <span>Presentear</span>
                                <span className="botao-principal-icone">
                                    <Seta tamanho={16} />
                                </span>
                            </button>
                            <p className="gaveta-nota">O valor cai direto na conta dos noivos.</p>
                        </footer>
                    </>
                )}
            </aside>
        </div>
    );
};
