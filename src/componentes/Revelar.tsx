import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

// O giro mais longo de dentro (cartão de presente) dura 1,15 s: depois disso a entrada acabou.
const ENTRADA_MS = 1300;

// Sobe e aparece ao entrar na tela. Só transform e opacity: nada de layout.
// O atraso também vai em --atraso, para as animações de dentro (o cartão que vira) entrarem na mesma vez.
// Terminada a entrada, ganha .assentado: o que só existia para a entrada (3D do cartão que vira) sai,
// e o elemento deixa de ser camada composta.
export const Revelar = ({ children, atraso = 0, className = "" }: { children: ReactNode; atraso?: number; className?: string }) => {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        let assentar = 0;
        const obs = new IntersectionObserver(
            ([e]) => {
                if (e.isIntersecting) {
                    el.classList.add("visivel");
                    obs.disconnect();
                    assentar = window.setTimeout(() => el.classList.add("assentado"), atraso + ENTRADA_MS);
                }
            },
            { rootMargin: "0px 0px -8% 0px" },
        );
        obs.observe(el);
        return () => {
            obs.disconnect();
            clearTimeout(assentar);
        };
    }, [atraso]);

    return (
        <div ref={ref} className={`revelar ${className}`} style={{ transitionDelay: `${atraso}ms`, "--atraso": `${atraso}ms` } as CSSProperties}>
            {children}
        </div>
    );
};
