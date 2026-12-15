// Ícones de traço fino, desenhados à mão para combinar com a serifa.
type P = { tamanho?: number };
const base = (t = 18) => ({
    width: t,
    height: t,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.25,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
});

export const Seta = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M7 17 17 7M9 7h8v8" />
    </svg>
);
export const Sacola = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M5 8h14l-1 12H6L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
);
export const Mais = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M12 6v12M6 12h12" />
    </svg>
);
export const Menos = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M6 12h12" />
    </svg>
);
export const Fechar = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M6 6l12 12M18 6 6 18" />
    </svg>
);
export const Copiar = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <rect x="8" y="8" width="11" height="11" rx="2" />
        <path d="M5 15V6a1 1 0 0 1 1-1h9" />
    </svg>
);
export const Check = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
);
export const Presente = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <rect x="4" y="9" width="16" height="11" rx="1" />
        <path d="M3 9h18M12 9v11" />
        <path d="M12 9c-1.5-3-5-4-5-1.5S10 9 12 9Zm0 0c1.5-3 5-4 5-1.5S14 9 12 9Z" />
    </svg>
);
export const Cartao = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <rect x="3" y="6" width="18" height="13" rx="2" />
        <path d="M3 10h18M7 15h3" />
    </svg>
);
export const Cadeado = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <rect x="5" y="10.5" width="14" height="9.5" rx="2.5" />
        <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2" />
    </svg>
);
export const Pix = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M12 3.5 20.5 12 12 20.5 3.5 12Z" />
        <path d="M8.2 9.6 12 13.4l3.8-3.8M8.2 14.4 12 10.6l3.8 3.8" />
    </svg>
);
export const Calendario = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
        <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
        <path d="m9.5 14.8 1.8 1.7 3.3-3.4" />
    </svg>
);
export const Pino = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11Z" />
        <circle cx="12" cy="10" r="2.3" />
    </svg>
);

// Raminho de folhas para ornamentar títulos.
export const Camera = ({ tamanho }: P) => (
    <svg {...base(tamanho)}>
        <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.4-2h5.8l1.4 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9Z" />
        <circle cx="12" cy="13" r="3.5" />
    </svg>
);
export const Lua = ({ tamanho, className }: P & { className?: string }) => (
    <svg className={className} width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
);

export const Sol = ({ tamanho, className }: P & { className?: string }) => (
    <svg className={className} width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
);

export const Ramo = ({ className = "" }: { className?: string }) => (
    <svg className={className} viewBox="0 0 120 24" fill="none" stroke="currentColor" strokeWidth="0.9" aria-hidden>
        <path d="M2 12h116" strokeLinecap="round" />
        <path d="M60 12c-6-7-14-8-18-6 4 4 11 6 18 6Zm0 0c6-7 14-8 18-6-4 4-11 6-18 6Z" />
        <path d="M60 12c-5 6-12 7-15 5 3-3 9-5 15-5Zm0 0c5 6 12 7 15 5-3-3-9-5-15-5Z" />
        <circle cx="60" cy="12" r="1.6" fill="currentColor" />
    </svg>
);
