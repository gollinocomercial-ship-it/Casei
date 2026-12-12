import { useEffect, useRef, type ReactNode } from "react";

// Sobe e aparece ao entrar na tela. Só transform, opacity e filter: nada de layout.
export const Revelar = ({ children, atraso = 0, className = "" }: { children: ReactNode; atraso?: number; className?: string }) => {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const obs = new IntersectionObserver(
            ([e]) => {
                if (e.isIntersecting) {
                    el.classList.add("visivel");
                    obs.disconnect();
                }
            },
            { rootMargin: "0px 0px -8% 0px" },
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, []);

    return (
        <div ref={ref} className={`revelar ${className}`} style={{ transitionDelay: `${atraso}ms` }}>
            {children}
        </div>
    );
};
