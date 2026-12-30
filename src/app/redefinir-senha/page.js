"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";

export default function RedefinirSenhaPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(true);
  const [linkValid, setLinkValid] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function checkSession() {
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();

        if (sessionError) {
          console.error("Session check error:", sessionError);
        }

        if (session) {
          if (isMounted) {
            setLinkValid(true);
            setValidating(false);
          }
          return;
        }

        const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
          if (!isMounted) return;
          if (event === "PASSWORD_RECOVERY" || session) {
            setLinkValid(true);
            setValidating(false);
          }
        });

        const timer = setTimeout(() => {
          if (isMounted && validating) {
            setValidating(false);
            setLinkValid(false);
          }
        }, 3500);

        return () => {
          authListener?.subscription?.unsubscribe();
          clearTimeout(timer);
        };
      } catch (err) {
        console.error("Error validating recovery session:", err);
        if (isMounted) {
          setValidating(false);
          setLinkValid(false);
        }
      }
    }

    checkSession();

    return () => {
      isMounted = false;
    };
  }, [validating]);

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("A nova senha deve ter no mínimo 6 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        throw new Error(updateError.message);
      }

      await supabase.auth.signOut();

      setSuccess(true);
      setTimeout(() => {
        router.push("/login");
      }, 3000);
    } catch (err) {
      setError(err.message || "Ocorreu um erro ao atualizar a senha. Tente novamente.");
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
              Redefinição de Senha
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#324855]">
              Nova Senha
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Digite sua nova senha abaixo para concluir a recuperação.
            </p>
          </div>

          {validating ? (
            <div className="text-center py-12">
              <div className="inline-block w-8 h-8 border-4 border-[#E35336] border-t-transparent rounded-full animate-spin mb-4"></div>
              <p className="text-sm text-gray-500">Validando link de recuperação...</p>
            </div>
          ) : !linkValid ? (
            <div className="space-y-6 text-center">
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm leading-relaxed">
                O link de redefinição é inválido ou expirou. Por favor, solicite um novo link.
              </div>
              <Link
                href="/esqueci-senha"
                className="block w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md text-center"
              >
                Solicitar novo link
              </Link>
            </div>
          ) : success ? (
            <div className="space-y-6 text-center">
              <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm leading-relaxed">
                Senha redefinida com sucesso! Redirecionando para o login...
              </div>
              <Link
                href="/login"
                className="block w-full bg-[#324855] hover:bg-[#23333d] text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md text-center"
              >
                Ir para o login agora
              </Link>
            </div>
          ) : (
            <div>
              {error && (
                <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}

              <form onSubmit={handleUpdatePassword} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
                    Nova Senha
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336] transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
                    Confirmar Nova Senha
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a nova senha"
                    className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#E35336] transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#E35336] hover:bg-[#c84126] text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {loading ? "Salvando..." : "Redefinir senha"}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
