import { memo, type ReactNode } from "react";

// Gerador pseudoaleatório com semente: a guirlanda sai igual em toda visita.
const sorteio = (semente: number) => () => {
    semente = (semente * 16807) % 2147483647;
    return (semente - 1) / 2147483646;
};

const folhas = ["#6f8063", "#8a9a7b", "#a3b192", "#5d6d52"];
const eucalipto = ["#9fb3a8", "#b4c4ba", "#8ea397"];
const petalas = [
    ["#f3dfd6", "#e8c6b8", "#d9a999"],
    ["#fbf3e6", "#f1e2cb", "#e3cba7"],
    ["#efe3cf", "#e2cfae", "#cdb184"],
];

// Fio em duas "barrigas" presas em três pontos, como guirlanda de festa.
const largura = 1200;
const ponto = (t: number) => ({
    x: 30 + (largura - 60) * t,
    y: 34 + 104 * Math.abs(Math.sin(t * Math.PI * 2)),
});

const folha = (x: number, y: number, angulo: number, tam: number, cor: string, k: number) => (
    <path
        key={k}
        d={`M0 0 Q${tam * 0.5} ${-tam * 0.32} ${tam} 0 Q${tam * 0.5} ${tam * 0.32} 0 0Z`}
        fill={cor}
        transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angulo.toFixed(1)})`}
    />
);

const flor = (x: number, y: number, raio: number, paleta: string[], r: () => number, k: number) => {
    const n = 6 + Math.floor(r() * 3);
    const giro = r() * 360;
    const camadas: ReactNode[] = [];
    // Três camadas de pétalas, da mais aberta à mais fechada.
    [1, 0.7, 0.42].forEach((escala, c) => {
        for (let i = 0; i < n; i++) {
            const a = giro + (360 / n) * i + c * 17;
            camadas.push(
                <ellipse
                    key={`${c}-${i}`}
                    cx={raio * 0.48 * escala}
                    cy={0}
                    rx={raio * 0.55 * escala}
                    ry={raio * 0.36 * escala}
                    fill={paleta[c]}
                    stroke="rgba(120,80,60,0.12)"
                    strokeWidth={0.6}
                    transform={`rotate(${a.toFixed(1)})`}
                />,
            );
        }
    });
    return (
        <g key={k} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            {camadas}
            <circle r={raio * 0.16} fill="#c9a46a" />
            <circle r={raio * 0.07} fill="#a07a42" />
        </g>
    );
};

const desenhar = () => {
    const r = sorteio(11);
    const fundo: ReactNode[] = [];
    const frente: ReactNode[] = [];
    const passos = 170;
    let k = 0;
    const fio: string[] = [];

    for (let s = 0; s <= passos; s++) {
        const t = s / passos;
        const { x, y } = ponto(t);
        const prox = ponto(Math.min(1, t + 0.004));
        const ant = ponto(Math.max(0, t - 0.004));
        const tangente = (Math.atan2(prox.y - ant.y, prox.x - ant.x) * 180) / Math.PI;
        fio.push(`${s ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);

        // Folhas dos dois lados do fio, alternando e com variação.
        const lado = s % 2 ? 1 : -1;
        const tam = 18 + r() * 16;
        fundo.push(folha(x, y, tangente + lado * (35 + r() * 40), tam, folhas[Math.floor(r() * folhas.length)], k++));
        if (s % 3 === 0) {
            const a = ((tangente + lado * 90) * Math.PI) / 180;
            const d = 8 + r() * 6;
            fundo.push(
                <circle
                    key={k++}
                    cx={x + Math.cos(a) * d}
                    cy={y + Math.sin(a) * d}
                    r={4 + r() * 3}
                    fill={eucalipto[Math.floor(r() * eucalipto.length)]}
                />,
            );
        }
        // Flores miúdas espalhadas.
        if (s % 9 === 4) frente.push(flor(x + (r() - 0.5) * 10, y + (r() - 0.5) * 10, 7 + r() * 5, petalas[Math.floor(r() * 3)], r, k++));
    }

    // Buquês nos três pontos de amarração, com fitas caindo.
    [0, 0.5, 1].forEach((t) => {
        const { x, y } = ponto(t);
        const fita = (dx: number) =>
            `M${x} ${y + 6} C${x + dx * 0.4} ${y + 60} ${x - dx * 0.5} ${y + 110} ${x + dx} ${y + 170}`;
        fundo.push(
            <path key={k++} d={fita(-14)} fill="none" stroke="#e9dcc3" strokeWidth={3.2} strokeLinecap="round" />,
            <path key={k++} d={fita(18)} fill="none" stroke="#d9c39c" strokeWidth={2.4} strokeLinecap="round" />,
        );
        for (let i = 0; i < 14; i++) {
            const a = r() * 360;
            fundo.push(folha(x, y, a, 26 + r() * 18, folhas[Math.floor(r() * folhas.length)], k++));
        }
        const buque = [
            [0, 0, 22, 0],
            [-22, -8, 15, 1],
            [21, -6, 16, 2],
            [-12, 16, 13, 1],
            [14, 15, 12, 0],
        ] as const;
        buque.forEach(([dx, dy, raio, p]) => frente.push(flor(x + dx, y + dy, raio, petalas[p], r, k++)));
    });

    return { fio: fio.join(" "), fundo, frente };
};

export const Guirlanda = memo(({ className }: { className?: string }) => {
    const { fio, fundo, frente } = desenhar();
    return (
        <svg className={className} viewBox={`0 -20 ${largura} 230`} preserveAspectRatio="xMidYMin meet" aria-hidden focusable="false">
            <path d={fio} fill="none" stroke="#5d6d52" strokeWidth={2.2} />
            {fundo}
            {frente}
        </svg>
    );
});
