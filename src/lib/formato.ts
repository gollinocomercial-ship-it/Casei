const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const reais = (centavos: number) => moeda.format(centavos / 100);

export const dataLonga = (iso: string) =>
    new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

export const dataHora = (iso: string) =>
    new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// Os noivos podem cadastrar "4" ou "Mesa dos padrinhos": número ganha o "Mesa" na frente.
export const textoMesa = (mesa: string) => (/^\d/.test(mesa.trim()) ? `Mesa ${mesa.trim()}` : mesa.trim());
