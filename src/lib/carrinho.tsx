import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Item } from "./api";

// valor: só nas contribuições, o valor que o convidado escolheu (quantidade fica 1).
export type Linha = { item: Item; quantidade: number; valor?: number };

export const valorLinha = (l: Linha) => l.valor ?? l.quantidade * l.item.valor_centavos;

type Carrinho = {
    linhas: Linha[];
    total: number;
    quantidadeTotal: number;
    aberto: boolean;
    abrir: () => void;
    fechar: () => void;
    adicionar: (item: Item) => void;
    contribuir: (item: Item, valor: number) => void;
    alterar: (id: number, quantidade: number) => void;
    remover: (id: number) => void;
    limpar: () => void;
    sincronizar: (itens: Item[]) => void;
};

const Contexto = createContext<Carrinho | null>(null);
const CHAVE = "casei:carrinho";

const lerSalvo = (): Linha[] => {
    try {
        return JSON.parse(localStorage.getItem(CHAVE) || "[]");
    } catch {
        return [];
    }
};

export const ProvedorCarrinho = ({ children }: { children: ReactNode }) => {
    const [linhas, setLinhas] = useState<Linha[]>(lerSalvo);
    const [aberto, setAberto] = useState(false);

    useEffect(() => localStorage.setItem(CHAVE, JSON.stringify(linhas)), [linhas]);

    // Ações estáveis: não mudam quando o carrinho muda, então podem entrar em dependências de efeitos.
    type Acoes = Pick<Carrinho, "abrir" | "fechar" | "adicionar" | "contribuir" | "alterar" | "remover" | "limpar" | "sincronizar">;
    const acoes = useMemo<Acoes>(() => {
        const limitar = (item: Item, q: number) => Math.max(0, Math.min(q, item.estoque));
        return {
            abrir: () => setAberto(true),
            fechar: () => setAberto(false),
            adicionar: (item) =>
                setLinhas((atual) => {
                    const existe = atual.find((l) => l.item.id === item.id);
                    if (existe) return atual.map((l) => (l === existe ? { ...l, quantidade: limitar(item, l.quantidade + 1) } : l));
                    return item.estoque > 0 ? [...atual, { item, quantidade: 1 }] : atual;
                }),
            // Uma linha por item: contribuir de novo troca o valor em vez de somar.
            contribuir: (item, valor) =>
                setLinhas((atual) =>
                    atual.some((l) => l.item.id === item.id)
                        ? atual.map((l) => (l.item.id === item.id ? { item, quantidade: 1, valor } : l))
                        : [...atual, { item, quantidade: 1, valor }],
                ),
            alterar: (id, quantidade) =>
                setLinhas((atual) =>
                    atual
                        .map((l) => (l.item.id === id ? { ...l, quantidade: limitar(l.item, quantidade) } : l))
                        .filter((l) => l.quantidade > 0),
                ),
            remover: (id) => setLinhas((atual) => atual.filter((l) => l.item.id !== id)),
            limpar: () => setLinhas([]),
            // Preço e estoque do carrinho salvo podem ter mudado: usa sempre o que veio do banco.
            sincronizar: (itens) =>
                setLinhas((atual) =>
                    atual.flatMap((l) => {
                        const novo = itens.find((i) => i.id === l.item.id);
                        if (!novo) return [];
                        if (novo.modo === "contribuicao") return l.valor && l.valor >= novo.valor_centavos ? [{ item: novo, quantidade: 1, valor: l.valor }] : [];
                        if (novo.estoque === 0) return [];
                        return [{ item: novo, quantidade: Math.min(l.quantidade, novo.estoque) }];
                    }),
                ),
        };
    }, []);

    const valor = useMemo<Carrinho>(
        () => ({
            ...acoes,
            linhas,
            total: linhas.reduce((s, l) => s + valorLinha(l), 0),
            quantidadeTotal: linhas.reduce((s, l) => s + l.quantidade, 0),
            aberto,
        }),
        [acoes, linhas, aberto],
    );

    return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
};

export const useCarrinho = () => {
    const c = useContext(Contexto);
    if (!c) throw new Error("useCarrinho fora do ProvedorCarrinho");
    return c;
};
