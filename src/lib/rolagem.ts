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
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);

// No celular, a barra do navegador some e volta ao rolar: isso não deve recalcular as cenas.
ScrollTrigger.config({ ignoreMobileResize: true });

// Fotos que chegam, seções que montam depois dos dados e "ver mais recados" mudam a altura da página:
// recalcula as cenas presas, uma vez só por rajada de mudanças.
let alturaAnterior = 0;
let espera = 0;
new ResizeObserver(([e]) => {
    const altura = Math.round(e.contentRect.height);
    if (Math.abs(altura - alturaAnterior) < 2) return;
    alturaAnterior = altura;
    clearTimeout(espera);
    espera = window.setTimeout(() => ScrollTrigger.refresh(), 180);
}).observe(document.body);

export const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const telaPequena = () => window.matchMedia("(max-width: 48rem)").matches;

export { gsap, ScrollTrigger };
