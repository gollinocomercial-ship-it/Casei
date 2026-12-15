import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, lenis, quandoParado, semMovimento, semSaltar, ScrollTrigger } from "../lib/rolagem";

// Convite fechado com selo de cera, preso na tela. A rolagem rompe o selo, abre a aba,
// sobe o cartão e o cartão cresce até virar a capa. Tocar no selo faz a rolagem sozinho.
// Com movimento reduzido a página começa direto na capa.
// O convite fica POR CIMA da capa (margem negativa de uma tela): quando o cartão some, a capa já está
// ali embaixo. Antes, a seção vazia do convite ainda precisava rolar para fora e sobrava uma tela em branco.
export const Abertura = ({ noivo, noiva }: { noivo: string; noiva: string }) => {
    const cena = useRef<HTMLElement>(null);
    const gatilho = useRef<ScrollTrigger | null>(null);
    const reduzido = semMovimento();

    useGSAP(
        () => {
            if (reduzido) return;
            const q = gsap.utils.selector(cena);
            // Antes da timeline: o onRefresh pode chamar agendarFim enquanto ela ainda está sendo criada.
            let encerrado = false;
            let cancelarFim: (() => void) | null = null;
            // Só com a rolagem parada (fora do quadro do GSAP, sem dedo na tela e sem inércia): tirar o convite da
            // página muda a rolagem, e no meio de um gesto no celular isso dava tranco.
            const agendarFim = () => {
                if (!encerrado && !cancelarFim) cancelarFim = quandoParado(() => encerrar());
            };
            const tl = gsap.timeline({
                defaults: { ease: "none" },
                scrollTrigger: {
                    trigger: cena.current,
                    start: "top top",
                    end: "+=170%",
                    pin: true,
                    // Sem atraso: a capa fica presa à rolagem DESTE quadro enquanto cresce, e a timeline tem de estar
                    // no mesmo ponto. Com scrub 0.6 a timeline chegava ao fim ~0,6 s depois da rolagem: a capa ficava
                    // parada enquanto a página seguia, e saltava para o lugar real ao soltar (descia, piscava, voltava).
                    // A suavidade vem do Lenis.
                    scrub: true,
                    // Prende um instante antes: no celular a rolagem nativa corre fora do JavaScript e o pin chegava
                    // um quadro atrasado (o convite subia e voltava, piscando).
                    anticipatePin: 1,
                    // Recarregou a página já abaixo do convite: ele já foi aberto, some de vez.
                    onRefresh: (self) => self.progress >= 1 && agendarFim(),
                },
                // Abriu uma vez: some de vez (ver encerrar).
                onComplete: () => agendarFim(),
            });
            gatilho.current = tl.scrollTrigger ?? null;

            const cartao = q(".envelope-cartao")[0] as HTMLElement;
            const envelope = q(".convite-envelope")[0] as HTMLElement;
            const fundo = q(".convite-fundo")[0] as HTMLElement;

            // Chegada do envelope pelo GSAP, não por animação CSS: todo recálculo do ScrollTrigger (fotos e fontes
            // chegando, altura da página mudando) tira o convite do DOM e põe de volta para refazer o pin, e isso
            // reiniciava a animação CSS: o envelope aparecia, sumia e aparecia de novo. Estilo em linha sobrevive à troca.
            gsap.fromTo(
                envelope,
                { autoAlpha: 0, y: 40, rotate: -3, scale: 0.96 },
                { autoAlpha: 1, y: 0, rotate: 0, scale: 1, duration: 1.1, ease: "expo.out", clearProps: "transform,opacity,visibility" },
            );
            const capa = document.getElementById("topo");
            // Ilha, faixa de demonstração e vinil ficam escondidos até o convite abrir.
            // Fora do escopo da cena: o seletor em texto do useGSAP só procuraria dentro do convite.
            const flutuantes = [...document.querySelectorAll<HTMLElement>(".ilha, .faixa-demo, .vinil")];
            gsap.set(flutuantes, { autoAlpha: 0 });

            // Posição no documento, sem transform (offsetLeft/Top ignoram transforms).
            const noDocumento = (el: HTMLElement) => {
                let x = 0;
                let y = 0;
                for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
                    x += n.offsetLeft;
                    y += n.offsetTop;
                }
                return { x, y };
            };
            const SUBIDA = -0.56; // o yPercent em que o cartão termina de sair do envelope
            const suave = gsap.parseEase("power2.inOut");

            // Mergulho no cartão: o miolo do cartão vira uma janela (buraco no papel do fundo) e,
            // dentro dela, a capa de verdade aparece em miniatura. Cartão e capa crescem juntos
            // até a janela passar das bordas da tela: a gente entra no site pelo convite.
            const mergulho = { t: 0 };
            const [faixaCima, faixaBaixo, faixaEsq, faixaDir] = q(".convite-faixa") as HTMLElement[];
            const pos = {
                cima: gsap.quickSetter(faixaCima, "y", "px"),
                baixo: gsap.quickSetter(faixaBaixo, "y", "px"),
                esq: gsap.quickSetter(faixaEsq, "x", "px"),
                dir: gsap.quickSetter(faixaDir, "x", "px"),
            };

            // Tudo que depende do layout é lido UMA vez (e de novo quando o ScrollTrigger recalcula).
            // Antes, cada quadro lia offsets e getComputedStyle logo depois de escrever transforms: o navegador
            // refazia estilo e layout da página inteira 60 vezes por segundo.
            type Medidas = { vw: number; vh: number; fw: number; fh: number; w: number; h: number; cx0: number; cy0: number; moldura: number; escalaFim: number; docX: number; capaW: number };
            let medidas: Medidas | null = null;
            const medir = (): Medidas => {
                const vw = document.documentElement.clientWidth;
                const vh = window.innerHeight;
                // Tamanho real das faixas (o convite inteiro, 100lvh). Não é a tela: no iPhone a barra do Safari muda
                // o innerHeight, e deslocar a faixa de cima pela tela deixava um vão acima da janela.
                const fw = faixaCima.offsetWidth;
                const fh = faixaCima.offsetHeight;
                // O convite está preso no topo da tela: offsets dentro dele já são coordenadas da tela.
                const w = cartao.offsetWidth;
                const h = cartao.offsetHeight;
                const moldura = parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.55 + 1;
                const doc = capa ? noDocumento(capa) : { x: 0, y: 0 };
                return {
                    vw,
                    vh,
                    fw,
                    fh,
                    w,
                    h,
                    cx0: envelope.offsetLeft + cartao.offsetLeft + w / 2,
                    cy0: envelope.offsetTop + cartao.offsetTop + h / 2 + SUBIDA * h,
                    moldura,
                    // Escala final: a janela cobre a tela com folga, e a moldura dourada sai pelas bordas.
                    escalaFim: Math.max((vw * 1.1) / (w - 2 * moldura), (vh * 1.1) / (h - 2 * moldura)),
                    docX: doc.x,
                    capaW: capa?.offsetWidth ?? vw,
                };
            };
            const zoom = gsap.parseEase("power1.in");

            // Durante o mergulho a capa fica PRESA na tela (fixed), com um espaço do mesmo tamanho no lugar dela.
            // Antes ela rolava por baixo do convite e o JS a puxava de volta a cada quadro; no celular a rolagem
            // por toque corre fora do JavaScript, então a correção chegava um quadro atrasada e a capa tremia
            // dentro do cartão enquanto ele crescia. Presa, a posição dela só depende do avanço do mergulho.
            let espaco: HTMLDivElement | null = null;
            const prenderCapa = (md: Medidas) => {
                if (!capa || espaco) return;
                espaco = document.createElement("div");
                espaco.setAttribute("aria-hidden", "true");
                espaco.style.height = `${capa.offsetHeight}px`;
                capa.before(espaco);
                Object.assign(capa.style, {
                    position: "fixed",
                    top: "0px",
                    left: `${md.docX}px`,
                    width: `${md.capaW}px`,
                    margin: "0",
                });
            };
            const soltarCapa = () => {
                if (!capa || !espaco) return;
                espaco.remove();
                espaco = null;
                Object.assign(capa.style, { position: "", top: "", left: "", width: "", margin: "" });
            };

            const desenhar = () => {
                const t = mergulho.t;
                if (t <= 0 || t >= 1 || !capa) {
                    soltarCapa();
                    gsap.set(cartao, { x: 0, y: 0, scale: 1, autoAlpha: t >= 1 ? 0 : 1 });
                    if (capa) gsap.set(capa, { clearProps: "transform,transformOrigin" });
                    return;
                }
                const md = (medidas ??= medir());
                prenderCapa(md);
                const { vw, vh, fw, fh, w, h, cx0, cy0, moldura } = md;
                // Zoom exponencial: a sensação de velocidade fica constante, sem arrancada no fim.
                const s = Math.exp(Math.log(md.escalaFim) * zoom(t));
                const m = suave(t);
                const cx = cx0 + (vw / 2 - cx0) * m;
                const cy = cy0 + (vh / 2 - cy0) * m;
                gsap.set(cartao, { x: cx - cx0, y: cy - cy0, scale: s, autoAlpha: 1 });

                // Janela = miolo do cartão, dentro do fio dourado. Quatro faixas de papel cercam a janela e só
                // se deslocam (transform no compositor); o recorte por clip-path repintava a tela inteira a cada quadro.
                const jw = (w - 2 * moldura) * s;
                const jh = (h - 2 * moldura) * s;
                const jx = cx - jw / 2;
                const jy = cy - jh / 2;
                pos.cima(jy - fh);
                pos.baixo(jy + jh);
                pos.esq(jx - fw);
                pos.dir(jx + jw);

                // A capa, reduzida para preencher a janela, como se a tela inteira coubesse no cartão.
                const k = Math.min(1, Math.max(jw / vw, jh / vh));
                gsap.set(capa, {
                    transformOrigin: "0 0",
                    x: cx - (k * vw) / 2 + k * md.docX - md.docX,
                    y: cy - (k * vh) / 2,
                    scale: k,
                });
            };
            // Recálculo com a capa presa mediria as cenas dela no lugar errado: solta antes, prende de novo depois.
            ScrollTrigger.addEventListener("refreshInit", soltarCapa);
            const remedir = () => {
                medidas = null;
                if (mergulho.t > 0 && mergulho.t < 1) desenhar();
            };
            ScrollTrigger.addEventListener("refresh", remedir);

            // O convite abre uma vez por visita (um F5 mostra de novo). Depois de aberto, sai da página: sem pin,
            // sem as 1,7 telas de rolagem dele e sem camadas. Voltar ao topo mostra a capa, não o envelope fechando.
            // A capa sobe para o lugar do convite e a rolagem compensa, então nada pula na tela.
            const encerrar = () => {
                cancelarFim = null;
                // Voltou para dentro do convite antes de parar: ele continua; o fim é agendado de novo ao terminar.
                if (encerrado || (tl.scrollTrigger?.progress ?? 1) < 1) return;
                encerrado = true;
                tl.progress(1); // o scrub pode ter ficado um pouco atrás
                soltarCapa();
                ScrollTrigger.removeEventListener("refreshInit", soltarCapa);
                ScrollTrigger.removeEventListener("refresh", remedir);
                const sair = () => {
                    tl.scrollTrigger?.kill(); // desfaz o pin e mantém o estado final
                    if (cena.current) cena.current.style.display = "none";
                    if (capa) gsap.set(capa, { clearProps: "transform,transformOrigin,willChange" });
                };
                if (capa) semSaltar(capa, sair);
                else sair();
                gsap.set(flutuantes, { clearProps: "opacity,visibility" });
            };

            tl.to(q(".convite-dica, .abertura-pular"), { opacity: 0, y: 12, duration: 0.08 }, 0)
                // A seta pulsa sem fim; apagada, ela ainda forçava um quadro no navegador a cada 16ms.
                .set(q(".convite-seta"), { animationPlayState: "paused" }, 0.08)
                .set(q(".convite-selo"), { pointerEvents: "none" }, 0.05)
                // O selo racha: as duas metades se afastam girando.
                .to(q(".convite-selo-a"), { xPercent: -38, yPercent: 40, rotate: -28, opacity: 0, duration: 0.16 }, 0.04)
                .to(q(".convite-selo-b"), { xPercent: 38, yPercent: 46, rotate: 24, opacity: 0, duration: 0.16 }, 0.04)
                // A aba gira por cima e passa para trás do cartão quando fica de lado.
                .to(q(".envelope-aba"), { rotateX: 180, duration: 0.22 }, 0.12)
                .set(q(".envelope-aba"), { zIndex: 0 }, 0.23)
                .to(q(".envelope-cartao"), { yPercent: -56, duration: 0.24 }, 0.3)
                // O envelope desce e some depressa: atrás do cartão não pode sobrar nada quando o papel abrir.
                .to(q(".envelope-costas, .envelope-bolso, .envelope-aba"), { yPercent: 70, opacity: 0, duration: 0.14 }, 0.56)
                .set(q(".envelope-cartao"), { zIndex: 5 }, 0.56)
                .to(q(".envelope-cartao-texto"), { opacity: 0, y: -10, duration: 0.05 }, 0.56)
                // Com o texto já fora, o papel do cartão fica transparente: pelo miolo se vê a capa em miniatura.
                // O fundo com gradiente dá lugar às faixas lisas enquanto o cartão ainda está opaco.
                // A capa vira camada própria antes de encolher: o navegador a desenha uma vez, em tamanho real.
                .set(capa ?? [], { willChange: "transform" }, 0.3)
                .to(fundo, { autoAlpha: 0, duration: 0.04 }, 0.58)
                .to(q(".envelope-cartao"), { backgroundColor: "rgba(255, 253, 248, 0)", duration: 0.09 }, 0.62)
                .to(mergulho, { t: 1, duration: 0.42, onUpdate: desenhar }, 0.58)
                .to(flutuantes, { autoAlpha: 1, duration: 0.06 }, 0.94)
                // Desprendido, o convite vazio não pode ficar na frente da capa pegando cliques.
                .set(cena.current, { visibility: "hidden" }, 1)
                // Avisa a capa (a volta do bolo espera por isto).
                .call(() => window.dispatchEvent(new Event("convite-aberto")), [], 1)
                .set(capa ?? [], { willChange: "auto" }, 1);

            return () => {
                cancelarFim?.();
                soltarCapa();
                ScrollTrigger.removeEventListener("refreshInit", soltarCapa);
                ScrollTrigger.removeEventListener("refresh", remedir);
                if (capa) gsap.set(capa, { clearProps: "transform,transformOrigin,willChange" });
                gsap.set(flutuantes, { clearProps: "opacity,visibility" });
            };
        },
        { scope: cena },
    );

    if (reduzido) return null;

    const inicial = (n: string) => n.trim()[0] ?? "";
    const marca = (
        <span className="convite-selo-marca">
            {inicial(noivo)}
            <i>&amp;</i>
            {inicial(noiva)}
        </span>
    );
    const abrir = () => {
        const st = gatilho.current;
        if (st) lenis.scrollTo(st.end, { duration: 2.6 });
    };
    const pular = () => {
        const st = gatilho.current;
        if (st) lenis.scrollTo(st.end + 2, { immediate: true });
    };

    return (
        <section ref={cena} className="convite" aria-label="Convite">
            <div className="convite-janela" aria-hidden>
                <span className="convite-faixa" />
                <span className="convite-faixa" />
                <span className="convite-faixa" />
                <span className="convite-faixa" />
            </div>
            <div className="convite-fundo" aria-hidden />
            <div className="convite-envelope envelope">
                <div className="envelope-costas" />
                <div className="envelope-cartao">
                    <div className="envelope-cartao-texto">
                        <span className="envelope-cartao-sobre">Lista de presentes de</span>
                        <span className="envelope-cartao-nomes">
                            {noivo.split(" ")[0]} <i>&amp;</i> {noiva.split(" ")[0]}
                        </span>
                    </div>
                </div>
                <div className="envelope-bolso" />
                <div className="envelope-aba" />
                <button className="envelope-selo convite-selo" onClick={abrir} aria-label={`${inicial(noivo)}&${inicial(noiva)}, abrir o convite`}>
                    <span className="convite-selo-a" aria-hidden>
                        {marca}
                    </span>
                    <span className="convite-selo-b" aria-hidden>
                        {marca}
                    </span>
                </button>
            </div>
            <p className="abertura-dica convite-dica">
                Role ou toque no selo
                <span className="convite-seta" aria-hidden />
            </p>
            <button className="abertura-pular" onClick={pular}>
                Pular
            </button>
        </section>
    );
};
