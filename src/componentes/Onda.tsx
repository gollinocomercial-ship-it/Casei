// Onda entre duas bandas. As duas camadas se movem como caixas HTML (transform no compositor):
// animar o <g> e o <path> dentro do SVG obrigava o navegador a refazer layout e pintura a cada quadro.
// A camada de trás tem o dobro da largura e anda meia largura, então o laço não tem emenda.
export const Onda = ({ de, para, virada = false }: { de: string; para: string; virada?: boolean }) => (
    <div className={`onda ${virada ? "onda-virada" : ""}`} style={{ "--onda-de": de, "--onda-para": para } as React.CSSProperties} aria-hidden>
        <div className="onda-tras">
            <svg viewBox="0 0 2400 100" preserveAspectRatio="none">
                <path d="M0 46 Q 300 6 600 46 T 1200 46 T 1800 46 T 2400 46 V100 H0 Z" />
            </svg>
        </div>
        <svg className="onda-frente" viewBox="0 0 1200 100" preserveAspectRatio="none">
            <path d="M0 72 C 180 34, 380 30, 600 62 S 1020 96, 1200 58 V100 H0 Z" />
        </svg>
    </div>
);
