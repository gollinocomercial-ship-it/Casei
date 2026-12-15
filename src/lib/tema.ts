// Tema claro/escuro. O index.html já aplica o tema salvo (ou o do sistema) antes do primeiro quadro;
// aqui ficam a troca pelo botão e o aviso para quem desenha em canvas (alianças, bolo).
import type { MouseEvent } from "react";

export type Tema = "claro" | "escuro";
const CHAVE = "casei:tema";
const COR_BARRA: Record<Tema, string> = { claro: "#f8f3ea", escuro: "#1c1916" };

export const temaAtual = (): Tema => (document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro");

const aplicar = (tema: Tema) => {
    const html = document.documentElement;
    html.dataset.tema = tema;
    html.style.colorScheme = tema === "escuro" ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COR_BARRA[tema]);
    localStorage.setItem(CHAVE, tema);
    window.dispatchEvent(new CustomEvent<Tema>("casei:tema", { detail: tema }));
};

export const alternarTema = (evento?: MouseEvent<HTMLElement>) => {
    const novo: Tema = temaAtual() === "escuro" ? "claro" : "escuro";
    const html = document.documentElement;
    const semMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (document.startViewTransition && !semMovimento) {
        // Pelo teclado o clique vem sem posição (detail 0): usa o centro do botão; sem evento, o da tela.
        const caixa = evento?.detail === 0 ? evento.currentTarget?.getBoundingClientRect() : null;
        const x = caixa ? caixa.left + caixa.width / 2 : (evento?.clientX ?? window.innerWidth / 2);
        const y = caixa ? caixa.top + caixa.height / 2 : (evento?.clientY ?? window.innerHeight / 2);
        const raio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        html.style.setProperty("--tema-x", `${x}px`);
        html.style.setProperty("--tema-y", `${y}px`);
        html.style.setProperty("--tema-raio", `${raio}px`);
        html.classList.add("trocando-tema-vt");
        document.startViewTransition(() => aplicar(novo)).finished.finally(() => html.classList.remove("trocando-tema-vt"));
        return;
    }

    // Plano B: cores esmaecem por ~400ms.
    html.classList.add("trocando-tema");
    aplicar(novo);
    setTimeout(() => html.classList.remove("trocando-tema"), 400);
};
