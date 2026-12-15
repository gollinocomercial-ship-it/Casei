// Seções longe da tela (mais de uma tela de distância) "dormem":
// - .fora-da-tela pausa as animações infinitas delas (estrelas, pétalas, ondas, letreiro, aurora);
// - .adormecida liga content-visibility: o navegador deixa de pintar e de montar as camadas delas.
// O trace mostrou o motivo: 277 camadas compostas, e cada repintura custava ~15 ms só de Layerize, porque
// os cartões 3D, os quadros do mural, as folhas do álbum e o convite continuavam virando camadas mesmo longe.
// A altura de quem dorme fica travada na medida real: a página não muda de tamanho, as âncoras e o
// ScrollTrigger continuam certos.
const SECOES = ".convite, .capa, .letreiro, .aliancas, .secao-historia, .onda, .banda, .secao-mural, .secao-fotos";
// As cenas presas (convite, alianças, álbum) só pausam, não dormem: a contenção mexia no pin-spacer delas.
const PRESAS = ".convite, .aliancas, .secao-historia";
// No toque, ninguém dorme: dormir e acordar acima da tela muda a altura da página por alguns pixels, e o Safari
// do iPhone não compensa a rolagem (não tem scroll anchoring): a tela pulava ao passar pelo mural e pelo álbum.
const podeDormir = (el: HTMLElement) => !el.matches(PRESAS) && !window.matchMedia("(pointer: coarse)").matches;

const raiz = document.documentElement;

// Trava a altura e põe para dormir. A contenção de layout impede margens de colapsar através da seção,
// então a medida da caixa pode não bater com o espaço que ela ocupava: a altura da página antes e depois
// corrige a diferença. Só roda na troca de estado, nunca por quadro.
const dormir = (el: HTMLElement) => {
    // Recado aberto no mural é position: fixed; dentro da contenção ele ficaria preso na seção.
    if (el.querySelector("[aria-modal='true']")) return;
    const antes = raiz.scrollHeight;
    const caixa = getComputedStyle(el);
    const borda = parseFloat(caixa.paddingTop) + parseFloat(caixa.paddingBottom) + parseFloat(caixa.borderTopWidth) + parseFloat(caixa.borderBottomWidth);
    let altura = Math.max(0, el.getBoundingClientRect().height - borda);
    el.style.containIntrinsicHeight = `${altura}px`;
    el.classList.add("adormecida");
    const diferenca = antes - raiz.scrollHeight;
    if (Math.abs(diferenca) >= 1) {
        altura = Math.max(0, altura + diferenca);
        el.style.containIntrinsicHeight = `${altura}px`;
    }
};

const acordar = (el: HTMLElement) => {
    el.classList.remove("adormecida");
    el.style.containIntrinsicHeight = "";
};

export const pausarForaDaTela = () => {
    const longe = new Set<HTMLElement>();
    const olho = new IntersectionObserver(
        (entradas) =>
            entradas.forEach((e) => {
                const el = e.target as HTMLElement;
                el.classList.toggle("fora-da-tela", !e.isIntersecting);
                if (!podeDormir(el)) return;
                if (e.isIntersecting) {
                    longe.delete(el);
                    acordar(el);
                } else {
                    longe.add(el);
                    dormir(el);
                }
            }),
        { rootMargin: "100% 0px" },
    );
    const secoes = [...document.querySelectorAll<HTMLElement>(SECOES)];
    secoes.forEach((el) => olho.observe(el));

    // Mudou a largura: a altura travada de quem dorme ficou velha. Acorda, mede de novo e volta a dormir.
    // (Só a altura mudando é a barra do navegador no celular: não importa.)
    let largura = window.innerWidth;
    let espera = 0;
    const aoRedimensionar = () => {
        clearTimeout(espera);
        espera = window.setTimeout(() => {
            if (window.innerWidth === largura) return;
            largura = window.innerWidth;
            longe.forEach(acordar);
            longe.forEach(dormir);
        }, 120);
    };
    window.addEventListener("resize", aoRedimensionar);

    return () => {
        olho.disconnect();
        clearTimeout(espera);
        window.removeEventListener("resize", aoRedimensionar);
        secoes.forEach((el) => {
            el.classList.remove("fora-da-tela");
            acordar(el);
        });
    };
};
