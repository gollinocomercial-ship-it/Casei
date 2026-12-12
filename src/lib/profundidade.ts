import { useGSAP } from "@gsap/react";
import { gsap, semMovimento, telaPequena } from "./rolagem";

// Camadas em velocidades diferentes da rolagem. data-profundidade="0.3" anda 30% mais devagar que a página;
// valor negativo anda mais rápido. Fica num invólucro próprio, para não brigar com o transform do Revelar.
// Roda de novo quando os dados chegam (a página só monta as seções depois disso).
export const useProfundidade = (pronto: unknown) => {
    useGSAP(
        () => {
            if (!pronto || semMovimento()) return;
            const fator = telaPequena() ? 0.5 : 1;
            gsap.utils.toArray<HTMLElement>("[data-profundidade]").forEach((el) => {
                const v = Number(el.dataset.profundidade) * 160 * fator;
                gsap.fromTo(
                    el,
                    { y: -v },
                    { y: v, ease: "none", scrollTrigger: { trigger: el.parentElement, start: "top bottom", end: "bottom top", scrub: true } },
                );
            });
        },
        { dependencies: [pronto], revertOnUpdate: true },
    );
};
