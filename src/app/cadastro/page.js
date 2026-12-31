"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { supabase } from "@/lib/supabase";
import {
  formatarCPF,
  limparCPF,
  validarCPF,
  formatarTelefoneCadastro,
  limparDigitos,
  telefoneValido,
} from "@/lib/validacoesViajante";

export default function CadastroPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [cpf, setCpf] = useState("");
  const [telefone, setTelefone] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarConfirmacao, setMostrarConfirmacao] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!fullName.trim() || !email.trim() || !password || !confirmPassword || !cpf || !telefone) {
      setError("Preencha todos os campos obrigatórios.");
      return;
    }

    if (password.length < 8) {
      setError("A senha deve ter no mínimo 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas não conferem.");
      return;
    }
    if (!validarCPF(cpf)) {
      setError("Informe um CPF válido com 11 dígitos.");
      return;
    }
    if (!telefoneValido(telefone)) {
      setError("Telefone deve ter 10 ou 11 dígitos.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/cadastro', {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({
          nome:fullName,
          cpf:limparCPF(cpf),
          telefone:limparDigitos(telefone),
          email,
          senha:password,
          emailRedirectTo:`${window.location.origin}/login`,
        }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        setError(json.erro || "Não foi possível concluir o cadastro.");
        return;
      }

      if (json.precisaConfirmarEmail) {
        setSuccessMessage(
          "Cadastro realizado com sucesso! Verifique sua caixa de entrada para confirmar seu e-mail antes de fazer login."
        );
      } else {
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email:email.trim().toLowerCase(),
          password,
        });
        if (loginError) throw loginError;
        router.push('/');
      }
    } catch (err) {
      console.error("Cadastro unexpected error:", err);
      setError(err?.message || "Não foi possível concluir o cadastro.");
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
                Nome Completo *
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
                Telefone / WhatsApp *
              </label>
              <input
                required
                value={telefone}
                onChange={(e)=>setTelefone(formatarTelefoneCadastro(e.target.value))}
                inputMode="tel"
                maxLength={15}
                placeholder="(00) 00000-0000"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
                CPF *
              </label>
              <input
                required
                value={cpf}
                onChange={(e) => setCpf(formatarCPF(e.target.value))}
                inputMode="numeric"
                maxLength={14}
                placeholder="000.000.000-00"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
                E-mail *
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
                Senha (mínimo 8 caracteres) *
              </label>
              <div className="relative">
              <input
                type={mostrarSenha ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 pr-12 text-sm"
              />
              <button type="button" aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"} onClick={() => setMostrarSenha((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#E35336]">
                {mostrarSenha ? "◉" : "◎"}
              </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#324855] uppercase mb-1.5">
                Confirmar senha *
              </label>
              <div className="relative">
                <input
                  required
                  minLength={8}
                  type={mostrarConfirmacao ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 pr-12 text-sm"
                />
                <button type="button" aria-label={mostrarConfirmacao ? "Ocultar senha" : "Mostrar senha"} onClick={() => setMostrarConfirmacao((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#E35336]">
                  {mostrarConfirmacao ? "◉" : "◎"}
                </button>
              </div>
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
