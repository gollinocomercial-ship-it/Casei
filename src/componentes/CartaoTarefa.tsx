import type { ReactNode } from "react";
import { Check } from "./Icones";

// Cartão com checklist em árvore, check que estoura com mola e pílula de progresso "3 de 5".
// Adaptado da skill cartao-tarefa-checklist (versão em CSS puro), com os tokens do site.
export type ItemTarefa = { id: string; texto: string; detalhe?: string; feito: boolean; cor?: "salvia" | "ouro" };

export const CartaoTarefa = ({
    icone,
    titulo,
    sub,
    itens,
    alternar,
    vazio,
    children,
}: {
    icone?: ReactNode;
    titulo: string;
    sub?: string;
    itens: ItemTarefa[];
    alternar?: (id: string) => void;
    vazio?: string;
    children?: ReactNode;
}) => {
    const feitos = itens.filter((t) => t.feito).length;
    const pct = itens.length ? Math.round((feitos / itens.length) * 100) : 0;

    return (
        <div className={`tarefa ${itens.length && pct === 100 ? "completa" : ""}`}>
            <div className="tarefa-topo">
                {icone && <span className="tarefa-icone">{icone}</span>}
                <div className="tarefa-cabeca">
                    <h3 className="tarefa-titulo">{titulo}</h3>
                    {sub && <span className="tarefa-sub">{sub}</span>}
                </div>
            </div>

            <div className="tarefa-progresso" role="status" aria-label={`${feitos} de ${itens.length} feitos`}>
                <span className={`tarefa-marca ${itens.length && pct === 100 ? "cheia" : ""}`}>
                    <Check tamanho={10} />
                </span>
                <span>
                    {feitos} de {itens.length}
                </span>
                <span className="tarefa-barra">
                    <span style={{ transform: `scaleX(${pct / 100})` }} />
                </span>
                <span className="tarefa-pct">{pct}%</span>
            </div>

            {itens.length === 0 && vazio && <p className="tarefa-vazio">{vazio}</p>}

            {itens.length > 0 && (
                <ul className="tarefa-arvore">
                    {itens.map((t) => (
                        <li key={t.id}>
                            <button
                                type="button"
                                className={`tarefa-item ${t.feito ? "feito" : ""}`}
                                disabled={!alternar}
                                aria-pressed={t.feito}
                                onClick={() => alternar?.(t.id)}
                            >
                                <span className="tarefa-check">{t.feito && <Check tamanho={11} />}</span>
                                <span className="tarefa-corpo">
                                    <span className="tarefa-texto">
                                        {t.cor && <i className={`tarefa-ponto ${t.cor}`} />}
                                        {t.texto}
                                    </span>
                                    {t.detalhe && <span className="tarefa-detalhe">{t.detalhe}</span>}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {children}
        </div>
    );
};
