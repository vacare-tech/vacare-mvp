'use client';

import { useState } from 'react';

export default function AvatarUsuario({ fotoUrl, nome, tamanho = 40 }) {
  const [falhou, setFalhou] = useState(false);
  const inicial = String(nome || 'Usuário').trim().charAt(0).toUpperCase() || 'U';
  const estilo = { width:tamanho, height:tamanho };
  if (fotoUrl && !falhou) {
    return (
      <img
        src={fotoUrl}
        alt={`Foto de ${nome || 'usuário'}`}
        onError={() => setFalhou(true)}
        style={estilo}
        className="rounded-full object-cover border border-[#FFD0C7]"
      />
    );
  }
  return (
    <div
      style={estilo}
      className="rounded-full bg-[#FFD0C7] text-[#324855] font-extrabold flex items-center justify-center border border-[#FFD0C7]"
      aria-label={`Avatar de ${nome || 'usuário'}`}
    >
      {inicial}
    </div>
  );
}
