import {
    ACESFilmicToneMapping,
    DirectionalLight,
    Group,
    IcosahedronGeometry,
    MathUtils,
    Mesh,
    MeshPhysicalMaterial,
    PerspectiveCamera,
    PMREMGenerator,
    Scene,
    SRGBColorSpace,
    TorusGeometry,
    WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type CenaAliancas = {
    definir: (p: number) => void;
    // Par já entrelaçado: desenha o quadro final uma vez e para o laço. A tela guarda a imagem; a GPU descansa.
    congelar: () => void;
    redimensionar: () => void;
    destruir: () => void;
};

const suave = (a: number, b: number, x: number) => {
    const t = MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
};

// Duas alianças de ouro. p = 0: longe uma da outra, girando; p ≈ 0.55: se encontram (o brilho da tela
// esconde o instante em que uma atravessa a outra); p = 1: entrelaçadas, o par girando devagar.
export const criarCenaAliancas = (tela: HTMLCanvasElement): CenaAliancas => {
    const renderizador = new WebGLRenderer({ canvas: tela, antialias: true, alpha: true, powerPreference: "high-performance" });
    // 1.5 já fica nítido no ouro; acima disso o custo por quadro cresce mais que a diferença visível.
    renderizador.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderizador.outputColorSpace = SRGBColorSpace;
    renderizador.toneMapping = ACESFilmicToneMapping;
    renderizador.toneMappingExposure = 1.05;

    const cena = new Scene();
    const pmrem = new PMREMGenerator(renderizador);
    const ambiente = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    cena.environment = ambiente;

    const luz = new DirectionalLight(0xfff1d6, 2.2);
    luz.position.set(3, 4, 5);
    cena.add(luz);

    const camera = new PerspectiveCamera(32, 1, 0.1, 100);

    const aro = new TorusGeometry(1, 0.12, 48, 160);
    const ouro = new MeshPhysicalMaterial({ color: 0xd9ad62, metalness: 1, roughness: 0.16, clearcoat: 0.5, clearcoatRoughness: 0.1 });
    const ouroClaro = new MeshPhysicalMaterial({ color: 0xeacb8f, metalness: 1, roughness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.1 });

    const par = new Group();
    cena.add(par);

    // Posição final: cada aro passa pelo centro do outro.
    const a = new Mesh(aro, ouro);
    const b = new Mesh(aro, ouroClaro);
    par.add(a, b);

    // Pedrinha no aro de cima, para pegar a luz.
    const pedra = new Mesh(
        new IcosahedronGeometry(0.13, 0),
        new MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.1, roughness: 0, clearcoat: 1, envMapIntensity: 3.2, flatShading: true }),
    );
    pedra.position.set(0, 1.17, 0);
    b.add(pedra);

    let progresso = 0;
    let quadro = 0;
    let rodando = false;
    let relogio = performance.now();

    const posicionar = (agora: number) => {
        const p = progresso;
        const junta = suave(0.04, 0.58, p);
        const giroLivre = (1 - junta) * 4.2;
        const respira = Math.sin(agora / 1400) * 0.06;

        a.position.set(MathUtils.lerp(-2.9, -0.5, junta), MathUtils.lerp(0.55, 0, junta) + respira * (1 - junta), MathUtils.lerp(-0.6, 0, junta));
        a.rotation.set(MathUtils.lerp(0.9, 0, junta), giroLivre, MathUtils.lerp(-0.4, 0, junta));

        b.position.set(MathUtils.lerp(2.9, 0.5, junta), MathUtils.lerp(-0.5, 0, junta) - respira * (1 - junta), MathUtils.lerp(0.4, 0, junta));
        b.rotation.set(MathUtils.lerp(0.2, Math.PI / 2, junta), MathUtils.lerp(-0.8, 0, junta), -giroLivre * 0.8);

        // Juntas, o par mostra o entrelace de três quartos e gira com a rolagem.
        const fim = suave(0.55, 1, p);
        par.rotation.set(MathUtils.lerp(0.15, 0.55, fim), -0.35 + fim * 1.4 + Math.sin(agora / 2600) * 0.05, MathUtils.lerp(0, 0.28, fim));
        par.position.y = 0.35 * fim + Math.sin(agora / 1800) * 0.05;
        camera.position.z = distancia * MathUtils.lerp(1, 1.12, fim);
    };

    let distancia = 8;
    const redimensionar = () => {
        const { clientWidth: l, clientHeight: h } = tela;
        if (!l || !h) return;
        renderizador.setSize(l, h, false);
        camera.aspect = l / h;
        // Na tela estreita, afasta a câmera para o par caber de lado a lado.
        const meiaLargura = 2.1;
        const tg = Math.tan(MathUtils.degToRad(camera.fov / 2));
        distancia = Math.max(8.4, meiaLargura / (tg * camera.aspect));
        camera.updateProjectionMatrix();
    };

    const desenhar = (agora: number) => {
        relogio = agora;
        posicionar(agora);
        renderizador.render(cena, camera);
    };

    const laco = (agora: number) => {
        desenhar(agora);
        if (rodando) quadro = requestAnimationFrame(laco);
    };

    // Só anima enquanto a seção está na tela.
    const olho = new IntersectionObserver(([e]) => {
        rodando = e.isIntersecting;
        cancelAnimationFrame(quadro);
        if (rodando) quadro = requestAnimationFrame(laco);
    });
    olho.observe(tela);

    redimensionar();
    camera.position.set(0, 0, distancia);
    desenhar(relogio);

    return {
        definir: (p) => {
            progresso = p;
            if (!rodando) desenhar(relogio);
        },
        congelar: () => {
            progresso = 1;
            rodando = false;
            cancelAnimationFrame(quadro);
            olho.disconnect();
            // Relógio fixo: o quadro congelado (e o redesenho ao redimensionar) é sempre o mesmo.
            relogio = 0;
            desenhar(relogio);
        },
        redimensionar: () => {
            redimensionar();
            desenhar(relogio);
        },
        destruir: () => {
            rodando = false;
            cancelAnimationFrame(quadro);
            olho.disconnect();
            aro.dispose();
            pedra.geometry.dispose();
            (pedra.material as MeshPhysicalMaterial).dispose();
            ouro.dispose();
            ouroClaro.dispose();
            ambiente.dispose();
            pmrem.dispose();
            renderizador.dispose();
        },
    };
};
