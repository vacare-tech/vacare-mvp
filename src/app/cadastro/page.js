"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";
import { traduzirErroAuth } from "@/lib/traduzirErroAuth";

export default function CadastroPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (password.length < 8) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }

    setLoading(true);

    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });

      if (authError) {
        // Log internal error securely without exposing raw message to user
        console.error("Auth signUp error:", authError.message);
        throw authError;
      }

      // Neutral messaging to prevent user enumeration / exposing raw error or existence
      setSuccessMessage(
        "Cadastro realizado com sucesso! Se o e-mail não estiver em uso, verifique sua caixa de entrada para confirmar seu cadastro antes de fazer login."
      );
    } catch (err) {
      console.error("Cadastro unexpected error:", err);
      setError(traduzirErroAuth(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8F8] text-[#324855]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-[#FFD0C7]/50 p-8">
          <div className="text-center mb-8">
            <span className="inline-block bg-[#FFD0C7]/40 text-[#E35336] px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-3">
              Junte-se ao Bando
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#324855]">
              Criar Conta na Vacare
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Viaje com segurança, autonomia e comunidade
            </p>
          </div>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mb-6 p-4 rounded-xl bg-green-50 border border-green-200 text-green-700 text-sm leading-relaxed">
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSignUp} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
                Nome Completo
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex: Luana Lage"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336] transition"
              />
            </div>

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
              <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
                Senha (mínimo 8 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336] transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer"
            >
              {loading ? "Cadastrando..." : "Criar Conta"}
            </button>
          </form>

          <div className="mt-8 text-center text-sm text-gray-500 border-t border-gray-100 pt-6">
            Já possui uma conta?{" "}
            <Link href="/login" className="font-bold text-[#E35336] hover:underline">
              Entrar aqui
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
