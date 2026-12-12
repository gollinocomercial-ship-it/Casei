// GiftReveal — fancy-ui (https://github.com/RamaHerbin/fancy-ui, react 0.8.0). MIT License, Copyright (c) 2025 RamaHerbin.
// Adaptado ao Casei: sem Tailwind/shadcn (o `cn` virou um join local) e o CSS mora em fancy-gift-reveal.css,
// importado aqui, em vez de ser injetado num <style> em tempo de execução.
import {
    forwardRef,
    useCallback,
    useEffect,
    useId,
    useInsertionEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type CSSProperties,
    type ReactNode,
    type RefCallback,
} from "react";
import "./fancy-gift-reveal.css";

const cn = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(" ");

// ---------------------------------------------------------------- media query

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const canMatchMedia = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

// Um MediaQueryList por consulta: getSnapshot roda a cada render e não pode alocar.
let cachedImpl: typeof window.matchMedia | undefined;
let cache = new Map<string, MediaQueryList>();

function mediaQueryList(query: string): MediaQueryList {
    if (cachedImpl !== window.matchMedia) {
        cachedImpl = window.matchMedia;
        cache = new Map();
    }
    const existing = cache.get(query);
    if (existing) return existing;
    const mql = window.matchMedia(query);
    cache.set(query, mql);
    return mql;
}

function useMediaQuery(query: string, fallback = false): boolean {
    const subscribe = useCallback(
        (onStoreChange: () => void) => {
            if (!canMatchMedia()) return () => {};
            const mql = mediaQueryList(query);
            const handleChange = () => {
                cache.delete(query);
                onStoreChange();
            };
            mql.addEventListener("change", handleChange);
            return () => mql.removeEventListener("change", handleChange);
        },
        [query],
    );
    const getSnapshot = useCallback(() => (canMatchMedia() ? mediaQueryList(query).matches : fallback), [query, fallback]);
    const getServerSnapshot = useCallback(() => fallback, [fallback]);
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const useReducedMotion = () => useMediaQuery(REDUCED_MOTION_QUERY, false);

// ---------------------------------------------------------------- hooks internos

const useIsomorphicLayoutEffect: typeof useLayoutEffect = typeof document !== "undefined" ? useLayoutEffect : useEffect;

function useLiveRef<T>(value: T): { readonly current: T } {
    const ref = useRef<T>(value);
    useInsertionEffect(() => {
        ref.current = value;
    }, [value]);
    return ref;
}

// `inert` escrito direto no nó: o JSX não tem uma grafia que funcione no React 18 e no 19.
function useInertAttribute<T extends Element = HTMLElement>(inert: boolean): RefCallback<T> {
    const nodeRef = useRef<T | null>(null);
    const inertRef = useLiveRef(inert);
    const ref = useCallback<RefCallback<T>>(
        (node) => {
            nodeRef.current = node;
            if (node) node.toggleAttribute("inert", inertRef.current);
        },
        [inertRef],
    );
    useIsomorphicLayoutEffect(() => {
        nodeRef.current?.toggleAttribute("inert", inert);
    }, [inert]);
    return ref;
}

// ---------------------------------------------------------------- linha do tempo

const T = { micro: 80, fast: 150, base: 300, exit: 200, entrance: 600 } as const;

type GiftRevealPhaseName = "anticipate" | "untie" | "lid" | "burst" | "reveal";
type GiftRevealPhase = { name: GiftRevealPhaseName; start: number; duration: number };

const PHASE_NAMES: readonly GiftRevealPhaseName[] = ["anticipate", "untie", "lid", "burst", "reveal"];

const OPEN: readonly GiftRevealPhase[] = [
    { name: "anticipate", start: 0, duration: T.base + T.fast },
    { name: "untie", start: T.base, duration: T.entrance },
    { name: "lid", start: T.base * 3, duration: T.entrance + T.base },
    { name: "burst", start: T.base * 3 + T.fast, duration: T.entrance + T.base },
    { name: "reveal", start: T.base * 4, duration: T.entrance + T.base },
];

const CLOSE: readonly GiftRevealPhase[] = [
    { name: "reveal", start: 0, duration: T.exit },
    { name: "burst", start: 0, duration: T.exit },
    { name: "lid", start: T.fast, duration: T.base + T.fast },
    { name: "untie", start: T.base + T.fast, duration: T.base },
    { name: "anticipate", start: 0, duration: 0 },
];

const REDUCED: readonly GiftRevealPhase[] = PHASE_NAMES.map((name) => ({ name, start: 0, duration: T.base }));

const GIFT_REVEAL_DEFAULTS = {
    trigger: "click" as "click" | "manual",
    once: false,
    color: "#26324d",
    ribbonColor: "#e9d6ad",
    glowColor: "#ffd28a",
    size: 160,
    speed: 1,
    label: "Open",
} as const;

const clampSpeed = (speed: number | undefined) =>
    speed === undefined || !Number.isFinite(speed) ? 1 : Math.min(10, Math.max(0.1, speed));

function timeline(direction: "open" | "close", speed: number, reducedMotion: boolean) {
    const s = clampSpeed(speed);
    const source = reducedMotion ? REDUCED : direction === "open" ? OPEN : CLOSE;
    const phases = source.map((p) => ({ name: p.name, start: Math.round(p.start / s), duration: Math.round(p.duration / s) }));
    const total = phases.reduce((end, p) => Math.max(end, p.start + p.duration), 0);
    return { phases, total };
}

function normalizeHex(value: string | undefined, fallback: string): string {
    if (typeof value !== "string") return fallback;
    const v = value.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(v)) return v;
    if (/^#[0-9a-f]{3}$/.test(v)) {
        const [, r = "0", g = "0", b = "0"] = v;
        return `#${r}${r}${g}${g}${b}${b}`;
    }
    return fallback;
}

function giftRevealVars(o: { color?: string; ribbonColor?: string; glowColor?: string; size?: number; speed?: number; reducedMotion?: boolean }) {
    const d = GIFT_REVEAL_DEFAULTS;
    const size = typeof o.size === "number" && Number.isFinite(o.size) && o.size > 0 ? o.size : d.size;
    const vars: Record<string, string> = {
        "--gr-color": normalizeHex(o.color, d.color),
        "--gr-ribbon": normalizeHex(o.ribbonColor, d.ribbonColor),
        "--gr-glow": normalizeHex(o.glowColor, d.glowColor),
        "--gr-size": `${size}px`,
    };
    for (const direction of ["open", "close"] as const) {
        const key = direction === "open" ? "o" : "c";
        const t = timeline(direction, o.speed ?? 1, !!o.reducedMotion);
        for (const p of t.phases) {
            vars[`--gr-${key}-${p.name}-delay`] = `${p.start}ms`;
            vars[`--gr-${key}-${p.name}-dur`] = `${p.duration}ms`;
        }
        vars[`--gr-${key}-total`] = `${t.total}ms`;
    }
    return vars;
}

function nextOpenOnPress(open: boolean, trigger: "click" | "manual", once: boolean): boolean | null {
    if (trigger === "manual") return null;
    if (open && once) return null;
    return !open;
}

// ---------------------------------------------------------------- componente

export type GiftRevealTrigger = "click" | "manual";

export interface GiftRevealProps {
    /** Controlado: passe `open` com `onOpenChange`. Sem ele, `defaultOpen` deixa a caixa cuidar do próprio estado. */
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** `click`: a caixa é um botão. `manual`: só a prop `open` abre. */
    trigger?: GiftRevealTrigger;
    /** Aberta uma vez, um clique não fecha mais. */
    once?: boolean;
    /** Papel, `#rgb` ou `#rrggbb`. */
    color?: string;
    /** Fita e laço. */
    ribbonColor?: string;
    /** Luz que sai da caixa. */
    glowColor?: string;
    /** Largura da caixa em px. O componente ocupa 1,8× de largura e 2,1× de altura. */
    size?: number;
    /** 2 toca duas vezes mais rápido. */
    speed?: number;
    /** Nome acessível do botão. */
    label?: string;
    onOpen?: () => void;
    onClose?: () => void;
    className?: string;
    children?: ReactNode;
}

const D = GIFT_REVEAL_DEFAULTS;
const MOTES = [0, 1, 2, 3, 4, 5, 6, 7];
const ARMS = ["n", "s", "w", "e"] as const;

function Wall({ side }: { side: "front" | "right" | "back" | "left" }) {
    return (
        <span className={`gr-wall gr-wall--${side}`}>
            <span className="gr-face gr-face--out">
                <span className="gr-band gr-band--v"></span>
                <span className="gr-shade"></span>
                <span className="gr-sheen"></span>
            </span>
            <span className="gr-face gr-face--in">
                <span className="gr-shade"></span>
                <span className="gr-inlight"></span>
            </span>
        </span>
    );
}

function LidSide({ side }: { side: "front" | "right" | "back" | "left" }) {
    return (
        <span className={`gr-face gr-face--out gr-lid-side gr-lid-side--${side}`}>
            <span className="gr-band gr-band--v"></span>
            <span className="gr-shade"></span>
            <span className="gr-sheen"></span>
        </span>
    );
}

export const GiftReveal = forwardRef<HTMLDivElement, GiftRevealProps>(function GiftReveal(
    {
        open: openProp,
        defaultOpen = false,
        onOpenChange,
        trigger = D.trigger,
        once = D.once,
        color = D.color,
        ribbonColor = D.ribbonColor,
        glowColor = D.glowColor,
        size = D.size,
        speed = D.speed,
        label = D.label,
        onOpen,
        onClose,
        className,
        children,
    },
    ref,
) {
    const reduced = useReducedMotion();
    const contentId = `gift-reveal-${useId()}`;

    const controlled = openProp !== undefined;
    const [inner, setInner] = useState(defaultOpen);
    const shown = controlled ? openProp : inner;

    // Ligado na primeira mudança depois de montar: uma caixa que já nasce aberta não repete a abertura.
    const [animate, setAnimate] = useState(false);
    const live = useLiveRef({ onOpen, onClose });
    const first = useRef(shown);
    useEffect(() => {
        if (first.current === shown) return;
        first.current = shown;
        setAnimate(true);
        if (shown) live.current.onOpen?.();
        else live.current.onClose?.();
    }, [shown, live]);

    const press = () => {
        const next = nextOpenOnPress(shown, trigger, once);
        if (next === null) return;
        if (!controlled) setInner(next);
        onOpenChange?.(next);
    };

    const locked = trigger === "manual" || (once && shown);
    const contentInertRef = useInertAttribute<HTMLDivElement>(!shown);

    const style = useMemo(
        () => giftRevealVars({ color, ribbonColor, glowColor, size, speed, reducedMotion: reduced }) as CSSProperties,
        [color, ribbonColor, glowColor, size, speed, reduced],
    );

    // O botão fica no lugar e mantém o foco depois de abrir; o conteúdo vem logo depois na ordem do Tab.
    return (
        <div
            ref={ref}
            className={cn("ft-gift-reveal", className)}
            data-open={shown ? "" : undefined}
            data-animate={animate ? "" : undefined}
            data-motion={reduced ? "reduced" : undefined}
            data-trigger={trigger}
            style={style}
        >
            <span className="gr-spill" aria-hidden="true"></span>
            <button
                type="button"
                className="gr-button"
                aria-expanded={shown}
                aria-controls={contentId}
                aria-label={label}
                aria-disabled={locked ? "true" : undefined}
                onClick={press}
            >
                <span className="gr-groundglow"></span>
                <span className="gr-shadow"></span>
                <span className="gr-box">
                    <span className="gr-camera">
                        <span className="gr-sinker">
                            <span className="gr-wiggle">
                                <span className="gr-body">
                                    <Wall side="back" />
                                    <Wall side="left" />
                                    <span className="gr-face gr-floor">
                                        <span className="gr-inlight"></span>
                                    </span>
                                    <Wall side="right" />
                                    <Wall side="front" />
                                </span>
                                <span className="gr-lid-hint">
                                    <span className="gr-lid-lift">
                                        <span className="gr-lid">
                                            <span className="gr-face gr-lid-under"></span>
                                            <LidSide side="back" />
                                            <LidSide side="left" />
                                            <LidSide side="right" />
                                            <LidSide side="front" />
                                            <span className="gr-face gr-face--out gr-lid-top">
                                                {ARMS.map((arm) => (
                                                    <span key={arm} className={`gr-band gr-band--${arm}`}></span>
                                                ))}
                                                <span className="gr-sheen"></span>
                                            </span>
                                        </span>
                                    </span>
                                </span>
                            </span>
                        </span>
                    </span>
                </span>
                <span className="gr-bow">
                    <span className="gr-bow-wiggle">
                        <span className="gr-bow-hint">
                            <span className="gr-bow-shadow"></span>
                            <span className="gr-tail gr-tail--l"></span>
                            <span className="gr-tail gr-tail--r"></span>
                            <span className="gr-loop gr-loop--l"></span>
                            <span className="gr-loop gr-loop--r"></span>
                            <span className="gr-knot"></span>
                        </span>
                    </span>
                </span>
            </button>
            <span className="gr-burst" aria-hidden="true">
                <span className="gr-column"></span>
                <span className="gr-bloom"></span>
                <span className="gr-flash"></span>
                <span className="gr-motes">
                    {MOTES.map((i) => (
                        <span key={i} className="gr-mote"></span>
                    ))}
                </span>
            </span>
            {/* o conteúdo sobe de dentro da caixa: .gr-emerge esconde o que estiver abaixo da boca */}
            <div className="gr-emerge">
                <div ref={contentInertRef} id={contentId} className="gr-content" aria-hidden={shown ? undefined : "true"}>
                    {children}
                </div>
            </div>
        </div>
    );
});

export default GiftReveal;
