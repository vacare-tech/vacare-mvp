import Link from 'next/link';

export default function Navbar() {
  return (
    <header className="bg-white">
      {/* Top Utility Bar */}
      <div className="hidden md:flex justify-end items-center px-6 py-2 border-b border-gray-100 bg-[#F8F8F8] text-[13px] font-semibold">
        <Link href="/sobre" className="text-[#324855] hover:text-[#E35336] transition ml-5">Sobre Nós</Link>
        <Link href="/contato" className="text-[#324855] hover:text-[#E35336] transition ml-5">Contato</Link>
      </div>

      {/* Main Header */}
      <nav className="shadow-sm px-6 py-4 flex justify-between items-center">
        <Link href="/" className="text-[28px] font-extrabold text-[#E35336] tracking-tight">
          Vacare
        </Link>
        <div className="flex items-center gap-6">
          <span className="hidden md:flex items-center text-[#324855] text-sm font-semibold">
            <span className="text-[#E35336] mr-2">✓</span> Sistema de Viagens Verificadas
          </span>
          <Link href="/organizador" className="bg-[#E35336] text-[#FFD0C7] px-6 py-2.5 rounded-lg font-bold hover:bg-[#324855] hover:text-white transition shadow-md">
            Seja um Organizador
          </Link>
        </div>
      </nav>
    </header>
  );
}
