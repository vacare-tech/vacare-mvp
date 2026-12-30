"use client";

import { useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";

export default function EsqueciSenhaPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      });

      if (resetError) {
        console.error("Reset password error:", resetError.message);
        const msg = resetError.message.toLowerCase();
        if (
          msg.includes("rate limit") ||
          msg.includes("over_email_send_rate_limit") ||
          msg.includes("too many requests")
        ) {
          throw new Error(
            "Muitos pedidos de envio de e-mail recentes. Aguarde alguns minutos antes de tentar novamente."
          );
        }
        throw new Error(resetError.message);
      }

      setSuccess(true);
    } catch (err) {
      setError(
        err.message ||
          "Ocorreu um erro ao solicitar a recuperação de senha. Tente novamente mais tarde."
      );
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
              Recuperação de Senha
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#324855]">
              Esqueceu sua senha?
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Informe seu e-mail cadastrado para receber as instruções de redefinição.
            </p>
          </div>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {success ? (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm leading-relaxed">
                Se existir uma conta com este e-mail, enviamos um link para redefinir sua senha. Confira também a caixa de spam.
              </div>
              <Link
                href="/login"
                className="block w-full text-center bg-[#324855] hover:bg-[#23333d] text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md"
              >
                Voltar para o login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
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

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer"
              >
                {loading ? "Enviando..." : "Enviar instruções"}
              </button>

              <div className="mt-6 text-center text-sm text-gray-500 border-t border-gray-100 pt-6">
                Lembrou sua senha?{" "}
                <Link href="/login" className="font-bold text-[#E35336] hover:underline">
                  Faça login
                </Link>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
