// Zip sem compressão ("store"): JPEG já vem comprimido, então comprimir de novo só gastaria tempo.
// Basta para baixar as fotos da festa de uma vez, sem biblioteca. Limite do formato: 4 GB e 65 535 arquivos.

const tabela = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();

const crc32 = (dados: Uint8Array) => {
    let c = 0xffffffff;
    for (let i = 0; i < dados.length; i++) c = tabela[(c ^ dados[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};

// Data e hora no formato do MS-DOS, que o zip usa.
const dataDos = (d: Date) => ({
    hora: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    dia: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
});

export type ArquivoZip = { nome: string; dados: Uint8Array; data?: Date };

export const montarZip = (arquivos: ArquivoZip[]): Blob => {
    const codificar = new TextEncoder();
    const partes: BlobPart[] = [];
    const central: Uint8Array[] = [];
    let deslocamento = 0;

    for (const a of arquivos) {
        const nome = codificar.encode(a.nome);
        const crc = crc32(a.dados);
        const { hora, dia } = dataDos(a.data ?? new Date());
        const tamanho = a.dados.length;

        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0x0800, true); // nomes em UTF-8
        local.setUint16(8, 0, true); // sem compressão
        local.setUint16(10, hora, true);
        local.setUint16(12, dia, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, tamanho, true);
        local.setUint32(22, tamanho, true);
        local.setUint16(26, nome.length, true);
        local.setUint16(28, 0, true);
        partes.push(local.buffer, nome as BlobPart, a.dados as BlobPart);

        const c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true);
        c.setUint16(4, 20, true);
        c.setUint16(6, 20, true);
        c.setUint16(8, 0x0800, true);
        c.setUint16(10, 0, true);
        c.setUint16(12, hora, true);
        c.setUint16(14, dia, true);
        c.setUint32(16, crc, true);
        c.setUint32(20, tamanho, true);
        c.setUint32(24, tamanho, true);
        c.setUint16(28, nome.length, true);
        c.setUint32(42, deslocamento, true);
        const entrada = new Uint8Array(46 + nome.length);
        entrada.set(new Uint8Array(c.buffer), 0);
        entrada.set(nome, 46);
        central.push(entrada);

        deslocamento += 30 + nome.length + tamanho;
    }

    const tamanhoCentral = central.reduce((s, e) => s + e.length, 0);
    const fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054b50, true);
    fim.setUint16(8, arquivos.length, true);
    fim.setUint16(10, arquivos.length, true);
    fim.setUint32(12, tamanhoCentral, true);
    fim.setUint32(16, deslocamento, true);

    return new Blob([...partes, ...(central as BlobPart[]), fim.buffer], { type: "application/zip" });
};
