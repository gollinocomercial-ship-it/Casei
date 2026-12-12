// Só o que o site usa do kernel; o resto fica dentro das figuras.
type Elemento = SVGElement;
declare const HL: {
    inject(root: Document): void;
    mk(tag: string, attrs: Record<string, string>, parent: Element): Elemento;
    tour(stage: Element, stops: ([number, number] | null)[], onStop?: (i: number) => void): { stop(): void };
    [nome: string]: unknown;
};
export default HL;
