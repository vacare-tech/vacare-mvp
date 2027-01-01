"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";
import { traduzirErroAuth } from "@/lib/traduzirErroAuth";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const nextUrl = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const verificado = searchParams.get("verificado") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        console.error("Auth login error:", authError.message);
        throw authError;
      }

      router.push(nextUrl);
    } catch (err) {
      setError(traduzirErroAuth(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-[#FFD0C7]/50 p-8">
      <div className="text-center mb-8">
        <span className="inline-block bg-[#FFD0C7]/40 text-[#E35336] px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3">
          Área do Viajante
        </span>
        <h1 className="text-2xl md:text-3xl font-extrabold text-[#324855]">
          Entrar na Vacare
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Acesse sua conta para explorar e reservar suas viagens.
        </p>
      </div>

      {verificado && (
        <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          E-mail confirmado! Faça login para acessar sua conta.
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-5">
        <div>
          <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
            E-mail
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu@email.com"
            className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336] transition"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-[#324855] uppercase">
              Senha
            </label>
            <Link
              href="/esqueci-senha"
              className="text-xs font-medium text-[#E35336] hover:underline"
            >
              Esqueci minha senha
            </Link>
          </div>
          <div className="relative">
          <input
            type={mostrarSenha ? "text" : "password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full border border-gray-300 rounded-xl px-4 py-3 pr-12 text-sm focus:outline-none focus:border-[#E35336] transition"
          />
          <button
            type="button"
            aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
            onClick={() => setMostrarSenha((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#E35336]"
          >
            {mostrarSenha ? "◉" : "◎"}
          </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer"
        >
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </form>

      <div className="mt-8 text-center text-sm text-gray-500 border-t border-gray-100 pt-6">
        Ainda não tem uma conta?{" "}
        <Link href="/cadastro" className="font-bold text-[#E35336] hover:underline">
          Cadastre-se aqui
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-[#324855]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Suspense fallback={<div className="text-sm text-gray-500">Carregando...</div>}>
          <LoginForm />
        </Suspense>
      </main>
    </div>
  );
}
