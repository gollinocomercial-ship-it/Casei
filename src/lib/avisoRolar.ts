// Liga a classe "some" da dica de rolar (ver AvisoRolar). Só mexe quando o estado muda: roda a cada quadro da rolagem.
export const esconderAviso = (aviso: Element | null | undefined, esconder: boolean) => {
    if (aviso && aviso.classList.contains("some") !== esconder) aviso.classList.toggle("some", esconder);
};
