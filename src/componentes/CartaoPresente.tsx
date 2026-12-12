import type { Item } from "../lib/api";
import { useCarrinho } from "../lib/carrinho";
import { reais } from "../lib/formato";
import { Check, Mais, Presente } from "./Icones";

export const CartaoPresente = ({ item }: { item: Item }) => {
    const { linhas, adicionar, abrir, quantidadeTotal } = useCarrinho();
    const noCarrinho = linhas.find((l) => l.item.id === item.id)?.quantidade ?? 0;
    const esgotado = item.estoque === 0;
    const cheio = noCarrinho >= item.estoque;

    return (
        // Entra de costas, embrulhado, e vira ao aparecer na tela.
        <div className="cartao-giro">
        <article className={`cartao ${esgotado ? "esgotado" : ""}`}>
            <div className="cartao-verso" aria-hidden />
            <div className="cartao-nucleo">
                <div className="cartao-foto">
                    {item.imagem_url ? (
                        <img src={item.imagem_url} alt="" loading="lazy" />
                    ) : (
                        <div className="cartao-foto-vazia">
                            <Presente tamanho={34} />
                        </div>
                    )}
                    {esgotado ? (
                        <span className="selo selo-dado">Presenteado</span>
                    ) : item.estoque > 1 ? (
                        <span className="selo">{item.estoque} disponíveis</span>
                    ) : null}
                </div>

                <div className="cartao-corpo">
                    <h3 className="cartao-nome">{item.nome}</h3>
                    {item.descricao && <p className="cartao-desc">{item.descricao}</p>}
                    <div className="cartao-rodape">
                        <span className="cartao-valor">{reais(item.valor_centavos)}</span>
                        {esgotado ? (
                            <span className="cartao-obrigado">Obrigado!</span>
                        ) : (
                            <button
                                className="botao-redondo"
                                disabled={cheio}
                                onClick={() => {
                                    adicionar(item);
                                    // Só o primeiro presente abre o carrinho; depois o contador da ilha basta.
                                    if (quantidadeTotal === 0) abrir();
                                }}
                                aria-label={cheio ? `${item.nome} já está no carrinho` : `Adicionar ${item.nome} ao carrinho`}
                                title={cheio ? "Já está no carrinho" : "Adicionar ao carrinho"}
                            >
                                {cheio ? <Check /> : <Mais />}
                                {noCarrinho > 0 && <span className="botao-contador">{noCarrinho}</span>}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </article>
        </div>
    );
};
