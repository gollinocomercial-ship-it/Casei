import { useEffect, useRef, useState } from "react";
import HL from "../lib/hairline/kernel.js";
import { bolo } from "./bolo.js";

// Bolo em traço fino na capa. O ponteiro escolhe um andar e os de cima sobem.
// Quem não passa o mouse (celular) vê uma volta sozinha quando o bolo aparece na tela.
export const BoloCapa = () => {
    const palco = useRef<HTMLDivElement>(null);
    const [leitura, setLeitura] = useState("");

    useEffect(() => {
        const stage = palco.current;
        if (!stage) return;
        HL.inject(document);
        const svg = HL.mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, stage);
        let texto: string | null = null;
        const read = {
            get textContent() {
                return texto;
            },
            set textContent(v: string | null) {
                texto = v;
                setLeitura(v && v !== "rest" ? v : "");
            },
        };
        const figura = bolo.mount({ stage, svg, read }, bolo.range[1]);

        // Uma volta só, na primeira vez que aparece; a mão de verdade interrompe.
        let volta: { stop(): void } | null = null;
        let fim = 0;
        const semMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const olho = new IntersectionObserver(
            ([e]) => {
                if (!e.isIntersecting || semMovimento || !bolo.tour) return;
                olho.disconnect();
                volta = HL.tour(stage, bolo.tour);
                fim = window.setTimeout(() => volta?.stop(), 5200);
            },
            { threshold: 0.6 },
        );
        olho.observe(stage);

        return () => {
            olho.disconnect();
            clearTimeout(fim);
            volta?.stop();
            figura.destroy();
            svg.remove();
        };
    }, []);

    return (
        <figure className="bolo-capa">
            <div ref={palco} className="bolo-palco" data-hairline="bolo" role="img" aria-label="Bolo de casamento de três andares com duas alianças no topo" />
            <figcaption className="bolo-leitura" aria-hidden>
                {leitura}
            </figcaption>
        </figure>
    );
};
