export type Figura = {
    name: string;
    means: string;
    rules: number[];
    range: [number, number, number];
    tour: ([number, number] | null)[] | null;
    mount(
        alvo: { stage: HTMLElement; svg: SVGElement; read: { textContent: string | null } },
        valor: number,
    ): { set(v: number): void; destroy(): void };
};
export declare const bolo: Figura;
