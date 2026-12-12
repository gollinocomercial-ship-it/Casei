import type { ComponentType } from "react";

export type Folha = {
    titulo: string;
    codigo?: string;
    detalhe?: string;
    imagem?: string;
    icone?: ComponentType<{ size?: number; weight?: string }>;
    rotulo?: string;
    href?: string;
    alt?: string;
};

export type PastaFoscaProps = {
    titulo: string;
    subtitulo?: string;
    linha?: string;
    rodape?: string;
    marca?: string;
    folhas?: Folha[];
    rotuloAbrir?: string;
    rotuloFechar?: string;
    tint?: string;
    papel?: string;
    fundo?: string;
    abertaInicial?: boolean;
    aoMudar?: (aberta: boolean) => void;
    altura?: string;
    className?: string;
};

declare const PastaFosca: ComponentType<PastaFoscaProps>;
export default PastaFosca;
