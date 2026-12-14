import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ProvedorCarrinho } from "./lib/carrinho";
import { Inicio } from "./paginas/Inicio";

// O painel dos noivos não entra no pacote que os convidados baixam.
const Painel = lazy(() => import("./paginas/Painel").then((m) => ({ default: m.Painel })));

export default function App() {
    return (
        <BrowserRouter>
            <ProvedorCarrinho>
                <Routes>
                    <Route path="/" element={<Inicio />} />
                    <Route
                        path="/painel"
                        element={
                            <Suspense fallback={<div className="carregando" aria-busy="true" />}>
                                <Painel />
                            </Suspense>
                        }
                    />
                    <Route path="*" element={<Inicio />} />
                </Routes>
            </ProvedorCarrinho>
        </BrowserRouter>
    );
}
