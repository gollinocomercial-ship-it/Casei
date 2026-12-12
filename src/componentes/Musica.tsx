import { useEffect, useRef, useState } from "react";

// Caixinha de música sintetizada, só para a demonstração (sem arquivo de música configurado).
// Progressão I–vi–IV–V em arpejo, com notas de sino que somem rápido.
const caixinha = () => {
    const ctx = new AudioContext();
    const saida = ctx.createGain();
    saida.gain.value = 0;
    saida.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 1.2);
    saida.connect(ctx.destination);

    const acordes = [
        [60, 64, 67, 72],
        [57, 60, 64, 69],
        [53, 57, 60, 65],
        [55, 59, 62, 67],
    ];
    const padrao = [0, 1, 2, 3, 2, 1];
    const passo = 0.32;
    let proximo = ctx.currentTime + 0.1;
    let n = 0;

    const nota = (midi: number, quando: number, volume: number) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
        g.gain.setValueAtTime(0, quando);
        g.gain.linearRampToValueAtTime(volume, quando + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, quando + 1.6);
        osc.connect(g).connect(saida);
        osc.start(quando);
        osc.stop(quando + 1.7);
    };

    // Agenda um pouco à frente; o setInterval só reabastece a fila.
    const agendar = () => {
        while (proximo < ctx.currentTime + 0.6) {
            const acorde = acordes[Math.floor(n / padrao.length) % acordes.length];
            nota(acorde[padrao[n % padrao.length]] + 12, proximo, 0.5);
            if (n % padrao.length === 0) nota(acorde[0] - 12, proximo, 0.35);
            proximo += passo;
            n++;
        }
    };
    agendar();
    const timer = setInterval(agendar, 150);

    return () => {
        clearInterval(timer);
        saida.gain.cancelScheduledValues(ctx.currentTime);
        saida.gain.setValueAtTime(saida.gain.value, ctx.currentTime);
        saida.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
        setTimeout(() => ctx.close(), 600);
    };
};

// Vinil flutuante: começa desligado, gira enquanto toca.
export const Musica = ({ url, demo }: { url: string | null; demo: boolean }) => {
    const [tocando, setTocando] = useState(false);
    const audio = useRef<HTMLAudioElement | null>(null);
    const parar = useRef<(() => void) | null>(null);

    useEffect(() => () => {
        audio.current?.pause();
        parar.current?.();
    }, []);

    if (!url && !demo) return null;

    const alternar = () => {
        if (tocando) {
            audio.current?.pause();
            parar.current?.();
            parar.current = null;
            setTocando(false);
            return;
        }
        if (url) {
            audio.current ??= Object.assign(new Audio(url), { loop: true, volume: 0.5 });
            audio.current.play().then(() => setTocando(true), () => setTocando(false));
        } else {
            parar.current = caixinha();
            setTocando(true);
        }
    };

    return (
        <button
            className={`vinil ${tocando ? "tocando" : ""}`}
            onClick={alternar}
            aria-pressed={tocando}
            aria-label={tocando ? "Pausar a música" : "Tocar a música do casal"}
        >
            <span className="vinil-disco" aria-hidden>
                <span className="vinil-rotulo" />
            </span>
            <span className="vinil-texto">{tocando ? "Pausar" : "Música"}</span>
        </button>
    );
};
