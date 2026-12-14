import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// Rolagem suave do site inteiro. Uma instância só, criada na entrada do app.
// - anchors: links "#secao" rolam pelo Lenis, respeitando o scroll-padding-top do html.
// - autoToggle: quando algo trava o html (overflow: hidden, como o carrinho), o Lenis para junto.
// - allowNestedScroll: modais, gaveta e cartas com rolagem própria rolam nativamente.
// - respectReducedMotion (padrão): com movimento reduzido, a rolagem fica 1:1, sem inércia.
// O relógio é o do GSAP: as cenas presas (ScrollTrigger) e a rolagem andam no mesmo quadro.
export const lenis = new Lenis({
    autoRaf: false,
    anchors: true,
    autoToggle: true,
    allowNestedScroll: true,
    stopInertiaOnNavigate: true,
});

lenis.on("scroll", ScrollTrigger.update);
// Prioridade: o Lenis move a rolagem ANTES de o GSAP desenhar o quadro. Sem isso as cenas presas liam a
// rolagem do quadro anterior e tudo que compensa a rolagem (capa no convite, parallax) tremia um quadro atrasado.
gsap.ticker.add((t) => lenis.raf(t * 1000), false, true);
gsap.ticker.lagSmoothing(0);

// No celular, a barra do navegador some e volta ao rolar: isso não deve recalcular as cenas.
ScrollTrigger.config({ ignoreMobileResize: true });

// Rolagem parada: sem dedo na tela, sem inércia (do Lenis ou nativa do celular) e sem evento de rolagem há um tempo.
// Mexer no layout acima da tela ou recalcular as cenas presas no meio de um gesto dá tranco: no celular a inércia
// nativa continua da posição antiga e a página "pula". Então essas mudanças esperam a rolagem parar.
let tocando = false;
let ultimoMovimento = 0;
const marcarMovimento = () => (ultimoMovimento = performance.now());
window.addEventListener("touchstart", () => (tocando = true), { passive: true });
const soltou = () => {
    tocando = false;
    marcarMovimento();
};
window.addEventListener("touchend", soltou, { passive: true });
window.addEventListener("touchcancel", soltou, { passive: true });
window.addEventListener("scroll", marcarMovimento, { passive: true });
lenis.on("scroll", marcarMovimento);

const fila = new Set<() => void>();
let relogio = 0;
const verificar = () => {
    relogio = 0;
    const parado = !tocando && !lenis.isScrolling && performance.now() - ultimoMovimento > 240;
    if (!parado) {
        relogio = window.setTimeout(verificar, 120);
        return;
    }
    const tarefas = [...fila];
    fila.clear();
    tarefas.forEach((t) => t());
};
// Roda a tarefa quando a rolagem parar. Devolve uma função que cancela.
export const quandoParado = (tarefa: () => void) => {
    fila.add(tarefa);
    if (!relogio) relogio = window.setTimeout(verificar, 120);
    return () => {
        fila.delete(tarefa);
    };
};

// Fotos que chegam, seções que montam depois dos dados e "ver mais recados" mudam a altura da página:
// recalcula as cenas presas, uma vez só por rajada de mudanças, e só com a rolagem parada.
let alturaAnterior = 0;
let espera = 0;
const recalcular = () => ScrollTrigger.refresh();
new ResizeObserver(([e]) => {
    const altura = Math.round(e.contentRect.height);
    if (Math.abs(altura - alturaAnterior) < 2) return;
    alturaAnterior = altura;
    clearTimeout(espera);
    espera = window.setTimeout(() => quandoParado(recalcular), 180);
}).observe(document.body);

// Em desenvolvimento, editar este arquivo fazia o Vite rodá-lo de novo sem recarregar a página: ficavam dois Lenis
// e dois relógios disputando a rolagem (tudo travava e a abertura se perdia). Aqui, só recarregar a página inteira resolve.
import.meta.hot?.accept(() => window.location.reload());

// Muda o layout acima da tela (tirar o espaço de uma cena presa que já terminou) sem a tela pular:
// mede onde a âncora está antes e depois e desloca a rolagem pela diferença. O resto da inércia do Lenis
// continua a partir da posição nova, para a rolagem não dar tranco.
export const semSaltar = (ancora: Element, mudar: () => void) => {
    const antes = ancora.getBoundingClientRect().top;
    const resto = lenis.targetScroll - lenis.animatedScroll;
    mudar();
    // Posição da âncora no documento já com o layout novo (o navegador pode ter cortado a rolagem se a página encolheu).
    const aqui = Math.max(0, ancora.getBoundingClientRect().top + window.scrollY - antes);
    if (Math.abs(aqui - lenis.animatedScroll) >= 0.5) {
        lenis.scrollTo(aqui, { immediate: true, force: true });
        if (Math.abs(resto) >= 0.5) lenis.scrollTo(aqui + resto, { force: true });
    }
    ScrollTrigger.refresh();
};

export const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const telaPequena = () => window.matchMedia("(max-width: 48rem)").matches;

export { gsap, ScrollTrigger };
