// Dica para as cenas presas na tela (alianças, álbum): sem ela, quem para de rolar acha que a página travou.
// Quem anima a cena esconde a dica perto do fim com esconderAviso (lib/avisoRolar).
export const AvisoRolar = ({ texto = "Role para continuar", className = "" }: { texto?: string; className?: string }) => (
    <p className={`aviso-rolar ${className}`} aria-hidden>
        {texto}
        <span className="aviso-rolar-seta" />
    </p>
);
