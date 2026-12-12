import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ProvedorCarrinho } from "./lib/carrinho";
import { Inicio } from "./paginas/Inicio";
import { Painel } from "./paginas/Painel";

export default function App() {
    return (
        <BrowserRouter>
            <ProvedorCarrinho>
                <Routes>
                    <Route path="/" element={<Inicio />} />
                    <Route path="/painel" element={<Painel />} />
                    <Route path="*" element={<Inicio />} />
                </Routes>
            </ProvedorCarrinho>
        </BrowserRouter>
    );
}
