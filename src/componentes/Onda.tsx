// Costura entre duas seções: a de cima é o fundo, a de baixo sobe em onda.
// A onda de trás tem dois períodos idênticos e corre em laço; a da frente fica parada para a borda ler firme.
export const Onda = ({ de, para, virada = false }: { de: string; para: string; virada?: boolean }) => (
    <div className={`onda ${virada ? "onda-virada" : ""}`} style={{ "--onda-de": de, "--onda-para": para } as React.CSSProperties} aria-hidden>
        <svg viewBox="0 0 1200 100" preserveAspectRatio="none">
            <g className="onda-tras">
                <path d="M0 46 Q 300 6 600 46 T 1200 46 T 1800 46 T 2400 46 V100 H0 Z" />
            </g>
            <path className="onda-frente" d="M0 72 C 180 34, 380 30, 600 62 S 1020 96, 1200 58 V100 H0 Z" />
        </svg>
    </div>
);
