// Pasta fosca: uma pasta de plástico translúcido sobre uma mesa escura. Ela gira na direção do ponteiro,
// um brilho atravessa o plástico e os clipes pegam a luz. Passar o mouse levanta as folhas de dentro.
// Abrir tira o prendedor, gira a capa na lombada até ela pousar e espalha as folhas pela mesa; fechar
// guarda tudo de volta. Copiado da skill pasta-fosca-lookbook (versão pt-BR), sem mudanças na mecânica.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";

// #region geometria
// Matemática pura de layout e movimento, sem DOM. A cena é vista de cima: as coisas deslizam na mesa,
// giram na lombada e assentam em molas. passo() avança as molas, pose() vira o estado em posições.
const PROPORCAO = 0.75;
const LOMBADA = 0.07;
const DICA_H = 26;
const FOLHA_RAZAO = 1.36;
const limita01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Folhas em branco que ficam na pasta: deslocamento do centro, tamanho (fração da pasta) e ângulo.
const PAPEL = [
    { dx: 0.05, dy: -0.04, w: 0.9, h: 0.955, r: -1.6 },
    { dx: 0.062, dy: 0.004, w: 0.94, h: 0.93, r: 1.1 },
    { dx: 0.055, dy: 0.036, w: 0.86, h: 0.96, r: -0.5 },
];
// As folhas de verdade por cima delas: deslocamento lateral e ângulo de cada uma na pilha.
const PILHA = [
    { dx: -0.02, r: -2.2 },
    { dx: 0.025, r: 1.4 },
    { dx: -0.01, r: -0.8 },
    { dx: 0.015, r: 0.6 },
];
const GIRO_ABERTA = [-3, 1.6, -1.4, 2.8];

function layoutPara(W, H, n) {
    const compacto = W < 700;
    const g = compacto ? 16 : W < 1100 ? 40 : 56;
    const vp = compacto ? 18 : 28;
    const cy = (H - vp - DICA_H) / 2;
    const areaH = cy * 2 - vp * 2;
    // telas largas cabem a pasta aberta e o prendedor ao lado; no celular a capa aberta sai pela esquerda
    const fh = Math.max(120, Math.round(compacto
        ? Math.min(areaH / 1.14, (W - g * 2) / 1.1 / PROPORCAO)
        : Math.min(areaH / 1.3, H * 0.66, (W / 2 - g) / 1.23 / PROPORCAO)));
    const fw = Math.round(fh * PROPORCAO);
    const fechada = { x: W / 2 - fw / 2, y: cy - fh / 2 };
    const cols = compacto ? 2 : Math.max(1, n);
    const linhas = Math.ceil(Math.max(1, n) / cols);
    const vao = Math.max(12, Math.round(fw * 0.06));
    // uma folha girada é mais larga que a caixa: os cantos também têm de caber na margem
    const giro = Math.sin(((compacto ? 1.5 : 3) * Math.PI) / 180) * (FOLHA_RAZAO / 2);
    const pw = Math.floor(Math.min((W - g * 2 - vao * (cols - 1)) / (cols + giro * 2), fw * 0.66,
        compacto ? (fh * 1.1 - vao * (linhas - 1)) / linhas / FOLHA_RAZAO : fw));
    const ph = Math.round(pw * FOLHA_RAZAO);
    const cartas = [];
    for (let i = 0; i < n; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const naLinha = Math.min(cols, n - r * cols);
        cartas.push({
            x: W / 2 + (c - (naLinha - 1) / 2) * (pw + vao),
            y: cy + (r - (linhas - 1) / 2) * (ph + vao),
            r: compacto ? GIRO_ABERTA[i % 4] * 0.5 : GIRO_ABERTA[i % 4],
        });
    }
    // prendedor: onde a garra fica na borda da pasta e onde ele descansa na mesa depois de tirado
    const bcW = fw * (compacto ? 0.24 : 0.27);
    const garra = { x: fechada.x + fw - (bcW * 8) / 120, y: fechada.y + fh * 0.415 };
    const topoDica = H - vp - DICA_H;
    const repouso = compacto
        ? { x: W / 2 + fw * 0.3, y: fechada.y + fh + (topoDica - fechada.y - fh) * 0.52, r: -16 }
        : { x: garra.x + fw * 0.43 + bcW * 0.92, y: fechada.y + fh * 0.97, r: 18 };
    const via = compacto
        ? { x: garra.x + bcW * 0.55, y: garra.y + (repouso.y - garra.y) * 0.35 }
        : { x: garra.x + (repouso.x - garra.x) * 0.85, y: garra.y };
    return { W, H, compacto, g, vp, cy, fw, fh, fechada, pw, ph, vao, cartas, n, bcW, garra, repouso, via };
}

function repousoDe(n, aberta) {
    const v = aberta ? 1 : 0;
    return { capa: v, vc: 0, clipe: v, vk: 0, folhas: Array.from({ length: n }, () => v), vf: Array.from({ length: n }, () => 0) };
}

// Avança as molas em ms. A ordem vem de condições, não de relógio:
// abrindo: o prendedor sai, a capa gira e pousa, as folhas saem do topo da pilha;
// fechando: as folhas voltam a partir do fundo, a capa fecha, o prendedor volta.
// Devolve true quando tudo parou.
function passo(S, aberta, ms) {
    const n = S.folhas.length;
    let resta = Math.min(ms, 100) / 1000;
    while (resta > 1e-6) {
        const dt = Math.min(resta, 0.008);
        resta -= dt;
        const clipeAlvo = aberta || S.capa > 0.02 ? 1 : 0;
        S.vk += ((clipeAlvo - S.clipe) * 110 - S.vk * 19) * dt;
        S.clipe += S.vk * dt;
        // a capa mira um ponto além da mesa, então pousa com velocidade e quica uma ou duas vezes
        let emCasa = true;
        for (let i = 0; i < n; i++) if (S.folhas[i] > 0.06) emCasa = false;
        const capaAlvo = aberta ? (S.clipe > 0.4 || S.capa > 0.001 ? 1.07 : -0.07) : emCasa ? -0.07 : 1.07;
        S.vc += ((capaAlvo - S.capa) * 22 - S.vc * 5.4) * dt;
        S.capa += S.vc * dt;
        if (S.capa > 1) { S.capa = 1; S.vc = S.vc > 0.3 ? -S.vc * 0.3 : 0; }
        else if (S.capa < 0) { S.capa = 0; S.vc = S.vc < -0.3 ? -S.vc * 0.24 : 0; }
        // cada folha espera a vizinha arrancar e então desliza num puxão levemente elástico
        for (let i = 0; i < n; i++) {
            const p = S.folhas[i];
            const alvo = aberta
                ? (S.capa > 0.56 && (i === n - 1 || S.folhas[i + 1] > 0.2)) || p > 0.02 ? 1 : 0
                : i === 0 || S.folhas[i - 1] < 0.8 || p < 0.98 ? 0 : 1;
            S.vf[i] += ((alvo - p) * 90 - S.vf[i] * 15.5) * dt;
            S.folhas[i] = p + S.vf[i] * dt;
        }
    }
    const meta = aberta ? 1 : 0;
    let parado = Math.abs(S.clipe - meta) < 0.002 && Math.abs(S.vk) < 0.02 && S.capa === meta && S.vc === 0;
    for (let i = 0; i < n; i++) if (Math.abs(S.folhas[i] - meta) > 0.002 || Math.abs(S.vf[i]) > 0.02) parado = false;
    if (parado) {
        S.clipe = meta; S.vk = 0;
        for (let i = 0; i < n; i++) { S.folhas[i] = meta; S.vf[i] = 0; }
    }
    return parado;
}

// ergue: 0..1, quanto o hover levantou as folhas dentro da pasta fechada.
function pose(L, S, ergue) {
    const angulo = limita01(S.capa) * 180;
    const cos = Math.cos((angulo * Math.PI) / 180);
    // a câmera mantém a pasta inteira centrada enquanto a capa abre para a esquerda; no celular o fundo fica parado
    const bordaEsq = L.compacto ? 0 : Math.min(0, LOMBADA * L.fw + (1 - LOMBADA) * L.fw * cos);
    const bx = L.W / 2 - (bordaEsq + L.fw) / 2;
    const by = L.fechada.y;
    const folhas = [];
    for (let i = 0; i < L.n; i++) {
        const k = PILHA[i % 4];
        const p = S.folhas[i];
        const pc = limita01(p);
        const hx = bx + L.fw * (0.535 + k.dx);
        const hy = by + L.fh * (0.04 + i * 0.012) + L.ph / 2 - ergue * (1 - limita01(S.capa * 6)) * (0.06 + 0.012 * i) * L.fh;
        const c = L.cartas[i];
        // uma folha deslizando balança um pouco contra o movimento e endireita ao parar
        const balanco = Math.max(-5, Math.min(5, S.vf[i] * 1.5)) * (c.x < hx ? 1 : -1);
        folhas.push({ x: hx + (c.x - hx) * p, y: hy + (c.y - hy) * p, r: k.r + (c.r - k.r) * p + balanco * Math.sin(pc * Math.PI), p });
    }
    const u = Math.max(0, Math.min(1.02, S.clipe));
    const jx = (1 - u) * (1 - u) * L.garra.x + 2 * (1 - u) * u * L.via.x + u * u * L.repouso.x;
    const jy = (1 - u) * (1 - u) * L.garra.y + 2 * (1 - u) * u * L.via.y + u * u * L.repouso.y;
    return {
        bx, by, angulo,
        // a capa fica de perfil em 90°: a face impressa e a ordem das folhas trocam ali, onde nada aparece
        frente: angulo < 90,
        brilho: Math.sin((angulo * Math.PI) / 180) * 0.2,
        clipe: { x: jx, y: jy, r: L.repouso.r * u },
        folhas,
    };
}
// #endregion

const RUIDO =
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")";

// No toque, a capa perde o backdrop-filter e a mistura do ruído: desfoque do fundo numa peça que gira em 3D
// pisca no Chrome do Android e no Safari do iPhone. O miolo da capa já é quase opaco, a diferença quase não aparece.
// Os escuros do plástico saem do --ffl-fundo (tint misturado com quase-preto), então qualquer cor de marca funciona.
const CSS = `
.ffl-root{--ffl-fundo:color-mix(in srgb,var(--ffl-tint) 16%,#02040a);--ffl-txt:color-mix(in srgb,var(--ffl-tint) 10%,#eef2f8);position:relative;overflow:hidden;width:100%;background:var(--ffl-bg);color:var(--ffl-txt);font-family:inherit;-webkit-font-smoothing:antialiased;isolation:isolate}
.ffl-root img{max-width:none}
.ffl-glow{position:absolute;inset:0;pointer-events:none;background:radial-gradient(52% 46% at 50% 47%,color-mix(in srgb,var(--ffl-tint) 15%,transparent),transparent 72%)}
.ffl-rig{position:absolute;inset:0;perspective:1900px}
.ffl-shell{position:absolute;left:0;top:0;perspective:2600px;cursor:pointer;-webkit-tap-highlight-color:transparent}
.ffl-back{position:absolute;inset:0;z-index:1;border-radius:3px 11px 11px 3px;background:linear-gradient(180deg,color-mix(in srgb,var(--ffl-tint) 46%,var(--ffl-fundo)),color-mix(in srgb,var(--ffl-fundo) 88%,#fff) 34%,var(--ffl-fundo) 70%,color-mix(in srgb,var(--ffl-tint) 52%,var(--ffl-fundo)));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ffl-tint) 46%,transparent),0 40px 80px -30px rgba(0,0,0,.8)}
.ffl-tab{position:absolute;z-index:1;left:100%;top:52%;width:3.6%;height:25%;margin-left:-1px;border-radius:0 7px 7px 0;background:linear-gradient(180deg,color-mix(in srgb,var(--ffl-tint) 62%,var(--ffl-fundo)),color-mix(in srgb,var(--ffl-tint) 36%,var(--ffl-fundo)));box-shadow:inset -1px 0 0 color-mix(in srgb,var(--ffl-tint) 70%,#fff)}
.ffl-paper{position:absolute;z-index:1;border-radius:2px;background:linear-gradient(180deg,#e6eaf1,#d6dce6);box-shadow:0 0 0 1px rgba(10,20,50,.12),0 6px 16px -8px rgba(0,0,0,.5)}
.ffl-ruled:after{content:'';position:absolute;inset:9% 11% 12%;background:repeating-linear-gradient(180deg,transparent 0 3.2%,rgba(30,45,84,.11) 3.2% 3.5%)}
.ffl-sheet{position:absolute;left:0;top:0;z-index:2}
.ffl-in{position:absolute;inset:0;display:flex;flex-direction:column;padding:var(--ffl-m);background:var(--ffl-paper);border-radius:2px;color:inherit;text-decoration:none;box-shadow:0 0 0 1px rgba(10,20,50,.16),0 10px 24px -10px rgba(0,0,0,.62);transition:transform .38s cubic-bezier(.2,.8,.2,1),box-shadow .38s}
.ffl-photo{position:relative;flex:1 1 0;min-height:0;overflow:hidden;background:color-mix(in srgb,var(--ffl-tint) 20%,#0b1020)}
.ffl-photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.ffl-doc{position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:10px;background:repeating-linear-gradient(180deg,transparent 0 9px,rgba(30,45,84,.08) 9px 10px),linear-gradient(180deg,#eef1f6,#e2e7ef);color:color-mix(in srgb,var(--ffl-tint) 70%,#1a2440)}
.ffl-doc span{font-size:.72em;letter-spacing:.2em;text-transform:uppercase;font-weight:600}
.ffl-cap{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:8px;row-gap:3px;align-items:baseline;padding-top:var(--ffl-m);color:#121826;font-size:var(--ffl-c);line-height:1.25}
.ffl-name{font-weight:600;letter-spacing:-.005em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ffl-code{font-size:.78em;letter-spacing:.16em;text-transform:uppercase;color:#5d6577;white-space:nowrap}
.ffl-det{grid-column:1 / -1;font-size:.86em;color:#5d6577;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ffl-open .ffl-sheet:hover .ffl-in{transform:translateY(-8px);box-shadow:0 0 0 1px rgba(10,20,50,.14),0 26px 44px -14px rgba(0,0,0,.7)}
.ffl-in:focus-visible{outline:2px solid var(--ffl-tint);outline-offset:3px}
.ffl-cover{position:absolute;z-index:3;top:0;bottom:0;right:0;border-radius:2px 11px 11px 2px;background:linear-gradient(90deg,color-mix(in srgb,var(--ffl-tint) 30%,transparent),transparent 9%,transparent 93%,color-mix(in srgb,var(--ffl-tint) 26%,transparent)),linear-gradient(180deg,color-mix(in srgb,var(--ffl-tint) 50%,color-mix(in srgb,var(--ffl-fundo) 50%,transparent)),color-mix(in srgb,var(--ffl-fundo) 93%,transparent) 18%,color-mix(in srgb,var(--ffl-fundo) 97%,#000) 56%,color-mix(in srgb,var(--ffl-fundo) 93%,transparent) 80%,color-mix(in srgb,var(--ffl-tint) 60%,color-mix(in srgb,var(--ffl-fundo) 70%,transparent)));-webkit-backdrop-filter:blur(7px) saturate(1.15);backdrop-filter:blur(7px) saturate(1.15);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ffl-tint) 62%,transparent),inset 0 0 46px color-mix(in srgb,var(--ffl-tint) 20%,transparent)}
.ffl-cover:before{content:'';position:absolute;inset:0;border-radius:inherit;background-image:${RUIDO};opacity:.11;mix-blend-mode:overlay;pointer-events:none}
.ffl-sheen{position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(100deg,transparent 22%,rgba(230,238,255,var(--ffl-fl)) 50%,transparent 78%),radial-gradient(60% 46% at var(--ffl-lx) var(--ffl-ly),rgba(220,232,255,.26),rgba(220,232,255,.06) 46%,transparent 70%)}
.ffl-face{position:absolute;inset:0}
.ffl-head{position:absolute;left:13.5%;right:8%;top:30.5%;display:grid;row-gap:.9em;text-transform:uppercase;font-size:var(--ffl-s);letter-spacing:.3em;line-height:1.3;color:color-mix(in srgb,var(--ffl-txt) 86%,transparent)}
.ffl-title{margin:0 0 .25em;font-size:var(--ffl-t);font-weight:400;letter-spacing:.2em;line-height:1.2;color:#f6f8fc}
.ffl-head p{margin:0}
.ffl-foot{position:absolute;left:13.5%;right:8%;bottom:4.2%;display:flex;align-items:center;justify-content:space-between;gap:6%}
.ffl-foot p{margin:0;flex:none;text-transform:uppercase;font-size:var(--ffl-s);letter-spacing:.3em;line-height:1;color:color-mix(in srgb,var(--ffl-txt) 80%,transparent)}
.ffl-mark{flex:0 1 54%;min-width:0;height:auto;display:block;overflow:visible}
.ffl-spine{position:absolute;z-index:4;left:0;top:0;bottom:0;border-radius:3px 0 0 3px;pointer-events:none;background:linear-gradient(90deg,rgba(246,249,252,.92),color-mix(in srgb,var(--ffl-tint) 30%,rgba(210,222,240,.62)) 30%,rgba(238,243,250,.74) 34%,color-mix(in srgb,var(--ffl-tint) 40%,rgba(170,190,225,.5)) 63%,rgba(230,238,249,.6) 67%,color-mix(in srgb,var(--ffl-tint) 50%,rgba(120,150,206,.36)));box-shadow:inset 1px 0 0 rgba(250,252,254,.8),-10px 0 26px -12px color-mix(in srgb,var(--ffl-tint) 40%,transparent)}
.ffl-pclip{position:absolute;left:5.6%;overflow:visible;pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))}
.ffl-bclip{position:absolute;z-index:9;left:0;top:0;overflow:visible;pointer-events:none;filter:drop-shadow(0 6px 8px rgba(0,0,0,.5))}
.ffl-hint{position:absolute;left:0;right:0;margin:0 auto;width:max-content;display:flex;align-items:center;gap:.9em;padding:0 14px;border:0;background:none;cursor:pointer;color:color-mix(in srgb,var(--ffl-txt) 62%,transparent);font:inherit;font-size:10px;line-height:1;letter-spacing:.3em;text-transform:uppercase;border-radius:999px;transition:color .25s}
.ffl-hint:hover{color:#f6f8fc}
.ffl-hint:focus-visible{outline:1px solid color-mix(in srgb,var(--ffl-tint) 80%,#fff);outline-offset:2px}
.ffl-hint i{display:block;width:5px;height:5px;border-radius:50%;background:var(--ffl-tint);box-shadow:0 0 10px var(--ffl-tint)}
@media (pointer:coarse){.ffl-cover{-webkit-backdrop-filter:none;backdrop-filter:none}.ffl-cover:before{mix-blend-mode:normal;opacity:.05}}
@media (prefers-reduced-motion:reduce){.ffl-in,.ffl-hint{transition:none}.ffl-open .ffl-sheet:hover .ffl-in{transform:none}}
`;

/**
 * folhas: até 4 itens { titulo, codigo?, detalhe?, imagem?, icone? (componente), rotulo? (texto sobre o ícone), href?, alt? }.
 * Sem imagem, a folha vira uma página pautada com o ícone.
 */
export default function PastaFosca({
    titulo, subtitulo, linha, rodape, marca = "Gollino", folhas = [],
    rotuloAbrir = "Abrir pasta", rotuloFechar = "Fechar pasta",
    tint = "#3a6df5", papel = "#f5f7fa", fundo = "#0a0b0e",
    abertaInicial = false, aoMudar, altura = "540px", className,
}) {
    const lista = useMemo(() => folhas.slice(0, 4), [folhas]);
    const n = lista.length;
    const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
    const [aberta, setAberta] = useState(abertaInicial);
    const [L, setL] = useState(null);

    const raizRef = useRef(null);
    const cascoRef = useRef(null);
    const capaRef = useRef(null);
    const faceRef = useRef(null);
    const prendedorRef = useRef(null);
    const folhaRefs = useRef([]);
    const gradRef = useRef(null);
    const luzRef = useRef(null);
    const reflexoRef = useRef(null);
    const m = useRef({
        L: null, S: repousoDe(n, abertaInicial), aberta: abertaInicial, raf: 0, ultimo: 0, reduzido: false,
        mx: 0, my: 0, tx: 0, ty: 0, vx: 0, vy: 0, hover: 0, ergue: 0, ve: 0, feito: {},
    });

    const pintar = useCallback(() => {
        const s = m.current;
        const lay = s.L;
        const casco = cascoRef.current;
        const capa = capaRef.current;
        if (!lay || !casco || !capa) return;
        const P = pose(lay, s.S, s.ergue);
        const amp = 10 - 7.5 * (P.angulo / 180);
        casco.style.transformOrigin = `${(lay.W / 2 - P.bx).toFixed(1)}px ${(lay.cy - P.by).toFixed(1)}px`;
        casco.style.transform = `translate3d(${P.bx.toFixed(2)}px,${P.by.toFixed(2)}px,0) rotateX(${(-s.ty * amp).toFixed(3)}deg) rotateY(${(s.tx * amp).toFixed(3)}deg)`;
        casco.style.setProperty("--ffl-lx", `${(50 + s.tx * 40).toFixed(1)}%`);
        casco.style.setProperty("--ffl-ly", `${(38 + s.ty * 34).toFixed(1)}%`);
        casco.style.setProperty("--ffl-fl", P.brilho.toFixed(3));
        capa.style.transform = `rotateY(${(-P.angulo).toFixed(2)}deg)`;
        // Só escreve o que mudou. Reescrever o mesmo valor ainda invalida: nos atributos do SVG isso refazia o filtro
        // pesado da marca (turbulência + luz especular) a cada quadro da capa girando, e no celular a pasta piscava.
        const feito = s.feito;
        const escreve = (chave, valor, aplicar) => { if (feito[chave] !== valor) { feito[chave] = valor; aplicar(valor); } };
        if (faceRef.current) escreve("face", P.frente ? "1" : "0", (v) => { faceRef.current.style.opacity = v; });
        for (let i = 0; i < P.folhas.length; i++) {
            const el = folhaRefs.current[i];
            if (!el) continue;
            const q = P.folhas[i];
            // dentro da pasta as folhas estão mais fundas que a capa, então escorregam um pouco contra ela ao inclinar
            const fundoP = (1 - limita01(q.p)) * lay.fw * 0.007 * (1 + i * 0.2);
            el.style.transform = `translate3d(${(q.x - lay.pw / 2 - P.bx - s.tx * fundoP).toFixed(2)}px,${(q.y - lay.ph / 2 - P.by - s.ty * fundoP).toFixed(2)}px,0) rotate(${q.r.toFixed(3)}deg)`;
            escreve(`z${i}`, P.frente ? "2" : "6", (v) => { el.style.zIndex = v; });
        }
        // o prendedor fica na mesa, não na pasta: desconta o deslocamento da própria pasta
        const bc = prendedorRef.current;
        if (bc) bc.style.transform = `translate3d(${(P.clipe.x - lay.garra.x - (P.bx - lay.fechada.x)).toFixed(2)}px,${(P.clipe.y - lay.garra.y).toFixed(2)}px,0) rotate(${P.clipe.r.toFixed(2)}deg)`;
        // o metal acompanha a luz
        if (gradRef.current) escreve("grad", `rotate(${(18 + s.tx * 50 + s.ty * 24).toFixed(1)} .5 .5)`, (v) => gradRef.current.setAttribute("gradientTransform", v));
        if (luzRef.current) escreve("luz", (235 + s.tx * 70).toFixed(1), (v) => luzRef.current.setAttribute("azimuth", v));
        if (reflexoRef.current) escreve("reflexo", (86 + s.tx * 9).toFixed(1), (v) => reflexoRef.current.setAttribute("x", v));
    }, []);

    const chutar = useCallback(() => {
        const s = m.current;
        if (s.raf) return;
        s.ultimo = 0;
        const tique = () => {
            const agora = performance.now();
            const dt = s.ultimo ? Math.min(100, agora - s.ultimo) : 16;
            s.ultimo = agora;
            let parado = true;
            if (s.reduzido) {
                s.S = repousoDe(s.S.folhas.length, s.aberta);
                s.tx = s.ty = s.vx = s.vy = s.ergue = s.ve = 0;
            } else {
                parado = passo(s.S, s.aberta, dt);
                // inclinação e erguida também vão em mola, para a pasta ter peso quando o ponteiro mexe
                let resta = dt / 1000;
                while (resta > 1e-6) {
                    const h = Math.min(resta, 0.008);
                    resta -= h;
                    s.vx += ((s.mx - s.tx) * 70 - s.vx * 11.5) * h; s.tx += s.vx * h;
                    s.vy += ((s.my - s.ty) * 70 - s.vy * 11.5) * h; s.ty += s.vy * h;
                    s.ve += ((s.hover - s.ergue) * 150 - s.ve * 14) * h; s.ergue += s.ve * h;
                }
                if (Math.abs(s.mx - s.tx) > 0.002 || Math.abs(s.my - s.ty) > 0.002 || Math.abs(s.vx) > 0.01 || Math.abs(s.vy) > 0.01) parado = false;
                if (Math.abs(s.hover - s.ergue) > 0.003 || Math.abs(s.ve) > 0.01) parado = false;
            }
            pintar();
            s.raf = parado ? 0 : requestAnimationFrame(tique);
        };
        s.raf = requestAnimationFrame(tique);
    }, [pintar]);

    useEffect(() => {
        const el = raizRef.current;
        if (!el) return;
        // Folhas novas (outra quantidade) nascem sem os estilos já escritos.
        m.current.feito = {};
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        m.current.reduzido = mq.matches;
        const aoMq = () => { m.current.reduzido = mq.matches; chutar(); };
        mq.addEventListener("change", aoMq);
        const ro = new ResizeObserver((entradas) => {
            const r = entradas[0].contentRect;
            if (r.width < 10 || r.height < 10) return;
            const lay = layoutPara(r.width, r.height, n);
            m.current.L = lay;
            if (m.current.S.folhas.length !== n) m.current.S = repousoDe(n, m.current.aberta);
            setL(lay);
        });
        ro.observe(el);
        return () => {
            ro.disconnect();
            mq.removeEventListener("change", aoMq);
            cancelAnimationFrame(m.current.raf);
            m.current.raf = 0;
        };
    }, [n, chutar]);

    useLayoutEffect(() => { pintar(); }, [L, pintar]);

    const alternar = useCallback((prox) => {
        const s = m.current;
        const para = prox === undefined ? !s.aberta : prox;
        if (para === s.aberta) return;
        s.aberta = para;
        if (para) s.hover = 0;
        setAberta(para);
        aoMudar?.(para);
        chutar();
    }, [chutar, aoMudar]);

    // Esc fecha onde quer que esteja o foco
    useEffect(() => {
        if (!aberta) return;
        const aoTecla = (e) => { if (e.key === "Escape") alternar(false); };
        document.addEventListener("keydown", aoTecla);
        return () => document.removeEventListener("keydown", aoTecla);
    }, [aberta, alternar]);

    const aoMover = (e) => {
        const s = m.current;
        if (e.pointerType !== "mouse" || s.reduzido) return;
        const r = e.currentTarget.getBoundingClientRect();
        s.mx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
        s.my = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
        chutar();
    };
    const aoSair = () => { const s = m.current; s.mx = s.my = 0; s.hover = 0; chutar(); };
    const aoHover = (v) => (e) => {
        const s = m.current;
        if (e.pointerType !== "mouse" || s.reduzido) return;
        s.hover = s.aberta ? 0 : v;
        chutar();
    };

    const fw = L ? L.fw : 0;
    const fh = L ? L.fh : 0;
    const pw = L ? L.pw : 0;
    const vars = {
        "--ffl-bg": fundo, "--ffl-tint": tint, "--ffl-paper": papel,
        "--ffl-t": `${(L ? Math.max(11, Math.min(19, fw * 0.031)) : 12).toFixed(2)}px`,
        "--ffl-s": `${(L ? Math.max(7, Math.min(10.5, fw * 0.0165)) : 8).toFixed(2)}px`,
        "--ffl-c": `${(L ? Math.max(9.5, Math.min(13, pw * 0.056)) : 11).toFixed(2)}px`,
        "--ffl-m": `${L ? Math.max(6, Math.round(pw * 0.05)) : 8}px`,
        "--ffl-lx": "50%", "--ffl-ly": "38%", "--ffl-fl": "0",
    };
    const pcH = fh * 0.17;
    const bcW = L ? L.bcW : 0;

    return (
        <div ref={raizRef} className={`ffl-root${aberta ? " ffl-open" : ""}${className ? ` ${className}` : ""}`}
            style={{ ...vars, height: altura, minHeight: altura }} onPointerMove={aoMover} onPointerLeave={aoSair}>
            <style dangerouslySetInnerHTML={{ __html: CSS }} />
            <div className="ffl-glow" aria-hidden="true" />
            <div className="ffl-rig" style={{ visibility: L ? "visible" : "hidden" }}>
                <div ref={cascoRef} className="ffl-shell" style={{ width: fw, height: fh }}
                    onClick={() => alternar()} onPointerEnter={aoHover(1)} onPointerLeave={aoHover(0)}>
                    <div className="ffl-back" aria-hidden="true" />
                    {L && !L.compacto ? <div className="ffl-tab" aria-hidden="true" /> : null}
                    {PAPEL.map((k, i) => (
                        <div key={i} className={`ffl-paper${i === PAPEL.length - 1 ? " ffl-ruled" : ""}`} aria-hidden="true" style={{
                            left: `${((0.5 + k.dx - k.w / 2) * 100).toFixed(2)}%`, top: `${((0.5 + k.dy - k.h / 2) * 100).toFixed(2)}%`,
                            width: `${(k.w * 100).toFixed(2)}%`, height: `${(k.h * 100).toFixed(2)}%`, transform: `rotate(${k.r}deg)`,
                        }} />
                    ))}
                    {lista.map((f, i) => {
                        const Icone = f.icone;
                        const Tag = f.href ? "a" : "div";
                        const ligacao = f.href ? { href: f.href, target: "_blank", rel: "noreferrer", tabIndex: aberta ? 0 : -1 } : {};
                        return (
                            <div key={i} ref={(el) => { folhaRefs.current[i] = el; }} className="ffl-sheet"
                                style={{ width: pw, height: L ? L.ph : 0 }} role="group"
                                aria-label={(f.codigo ? `${f.codigo}: ` : "") + f.titulo} aria-hidden={!aberta}
                                onClick={(e) => { if (m.current.aberta) e.stopPropagation(); else if (f.href) e.preventDefault(); }}>
                                <Tag className="ffl-in" {...ligacao}>
                                    <div className="ffl-photo">
                                        {f.imagem ? (
                                            <img src={f.imagem} alt={f.alt || f.titulo} decoding="async" loading="lazy" draggable={false} />
                                        ) : (
                                            <div className="ffl-doc">{Icone && <Icone size={Math.round(pw * 0.26)} weight="light" />}{f.rotulo && <span>{f.rotulo}</span>}</div>
                                        )}
                                    </div>
                                    <div className="ffl-cap">
                                        <span className="ffl-name">{f.titulo}</span>
                                        {f.codigo ? <span className="ffl-code">{f.codigo}</span> : <span />}
                                        {f.detalhe ? <span className="ffl-det">{f.detalhe}</span> : null}
                                    </div>
                                </Tag>
                            </div>
                        );
                    })}
                    <div ref={capaRef} className="ffl-cover" style={{ left: `${LOMBADA * 100}%`, transformOrigin: "0 50%" }}>
                        <div className="ffl-sheen" aria-hidden="true" />
                        <div ref={faceRef} className="ffl-face">
                            <div className="ffl-head">
                                <h2 className="ffl-title">{titulo}</h2>
                                {subtitulo ? <p>{subtitulo}</p> : null}
                                {linha ? <p>{linha}</p> : null}
                            </div>
                            <div className="ffl-foot">
                                {rodape ? <p>{rodape}</p> : <span />}
                                {marca ? (
                                    <svg className="ffl-mark" viewBox="0 0 300 84" role="img" aria-label={marca}>
                                        <defs>
                                            <linearGradient id={`${uid}c`} x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0" stopColor="#ffffff" />
                                                <stop offset=".42" stopColor="#aab6cc" />
                                                <stop offset=".56" stopColor="#f4f7ff" />
                                                <stop offset="1" stopColor="#8090ad" />
                                            </linearGradient>
                                            <filter id={`${uid}f`} x="-8%" y="-30%" width="116%" height="160%" colorInterpolationFilters="sRGB">
                                                <feTurbulence type="fractalNoise" baseFrequency="0.016 0.03" numOctaves="2" seed="4" result="n" />
                                                <feDisplacementMap in="SourceGraphic" in2="n" scale="24" xChannelSelector="R" yChannelSelector="G" result="d" />
                                                <feGaussianBlur in="d" stdDeviation="1.5" result="b" />
                                                <feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6" result="goo" />
                                                <feGaussianBlur in="goo" stdDeviation="1.6" result="h" />
                                                <feSpecularLighting in="h" surfaceScale="4" specularConstant="1.25" specularExponent="18" lightingColor="#ffffff" result="s">
                                                    <feDistantLight ref={luzRef} azimuth="235" elevation="44" />
                                                </feSpecularLighting>
                                                <feComposite in="s" in2="goo" operator="in" result="sp" />
                                                <feComposite in="goo" in2="sp" operator="arithmetic" k1="0" k2="0.78" k3="0.7" k4="0" />
                                            </filter>
                                        </defs>
                                        <text x="150" y="60" textAnchor="middle" textLength="270" lengthAdjust="spacingAndGlyphs"
                                            fontFamily="'Arial Black','Helvetica Neue',Impact,system-ui,sans-serif" fontWeight="900" fontStyle="italic" fontSize="60"
                                            fill="none" stroke={`url(#${uid}c)`} strokeWidth="4.6" strokeLinejoin="round" filter={`url(#${uid}f)`}>
                                            {marca}
                                        </text>
                                    </svg>
                                ) : null}
                            </div>
                            <svg className="ffl-pclip" viewBox="0 0 24 94" width={pcH * (24 / 94)} height={pcH} style={{ top: -pcH * 0.13 }} aria-hidden="true">
                                <defs>
                                    <linearGradient ref={gradRef} id={`${uid}p`} x1="0" y1="0" x2="1" y2="0" gradientTransform="rotate(18 .5 .5)">
                                        <stop offset="0" stopColor="#959fae" />
                                        <stop offset=".3" stopColor="#f6f8fc" />
                                        <stop offset=".5" stopColor="#7f8898" />
                                        <stop offset=".72" stopColor="#eef2f8" />
                                        <stop offset="1" stopColor="#6f7889" />
                                    </linearGradient>
                                </defs>
                                <path d="M9 26V72a4.5 4.5 0 0 0 9 0V12a8 8 0 0 0-16 0V80a10 10 0 0 0 20 0V30" fill="none" stroke={`url(#${uid}p)`} strokeWidth="2.1" strokeLinecap="round" />
                            </svg>
                        </div>
                    </div>
                    <div className="ffl-spine" style={{ width: `${LOMBADA * 100}%` }} aria-hidden="true" />
                    <svg ref={prendedorRef} className="ffl-bclip" viewBox="0 0 120 64" width={bcW} height={bcW * (64 / 120)} aria-hidden="true"
                        style={{ marginLeft: fw - bcW * (104 / 120), marginTop: fh * 0.415 - bcW * (32 / 120), transformOrigin: "80% 50%" }}>
                        <defs>
                            <linearGradient id={`${uid}w`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0" stopColor="#f3f6f9" />
                                <stop offset=".5" stopColor="#8b94a2" />
                                <stop offset="1" stopColor="#dfe5ee" />
                            </linearGradient>
                            <linearGradient id={`${uid}b`} x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0" stopColor="#2c3036" />
                                <stop offset=".35" stopColor="#0c0d10" />
                                <stop offset="1" stopColor="#1b1e23" />
                            </linearGradient>
                            <linearGradient id={`${uid}g`} x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
                                <stop offset=".5" stopColor="#ffffff" stopOpacity=".5" />
                                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                            </linearGradient>
                            <clipPath id={`${uid}k`}><path d="M76 5h30a5 5 0 0 1 5 5v44a5 5 0 0 1-5 5H76z" /></clipPath>
                        </defs>
                        <path d="M80 15C60 19 46 27 31 23.5a9 9 0 1 0 0 17C46 37 60 45 80 49" fill="none" stroke={`url(#${uid}w)`} strokeWidth="2.6" strokeLinecap="round" />
                        <path d="M76 5h30a5 5 0 0 1 5 5v44a5 5 0 0 1-5 5H76z" fill={`url(#${uid}b)`} />
                        <g clipPath={`url(#${uid}k)`}><rect ref={reflexoRef} x="86" y="5" width="9" height="54" fill={`url(#${uid}g)`} /></g>
                        <path d="M76 5v54" stroke="#3b4048" strokeWidth="1.4" />
                    </svg>
                </div>
            </div>
            <button type="button" className="ffl-hint" style={{ bottom: L ? L.vp : 18, height: DICA_H }} aria-expanded={aberta} onClick={() => alternar()}>
                <i aria-hidden="true" />
                {aberta ? rotuloFechar : rotuloAbrir}
            </button>
        </div>
    );
}
