export function traduzirErroAuth(error) {
  if (!error) return "Ocorreu um erro. Tente novamente em instantes.";

  const code = (error.code || "").toLowerCase();
  const message = (error.message || String(error) || "").toLowerCase();

  // same_password / "different from the old password"
  if (code === "same_password" || message.includes("different from the old password")) {
    return "A nova senha precisa ser diferente da senha atual.";
  }

  // weak_password / "at least 6 characters"
  if (code === "weak_password" || message.includes("at least 6 characters") || message.includes("password should be")) {
    return "A senha deve ter pelo menos 6 caracteres.";
  }

  // invalid_credentials / "Invalid login credentials"
  if (code === "invalid_credentials" || message.includes("invalid login credentials") || message.includes("invalid credentials")) {
    return "E-mail ou senha incorretos.";
  }

  // email_not_confirmed / "Email not confirmed"
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Confirme seu e-mail antes de entrar. Verifique também a caixa de spam.";
  }

  // user_already_exists / "already registered"
  if (code === "user_already_exists" || message.includes("already registered") || message.includes("user already registered")) {
    return "Já existe uma conta cadastrada com este e-mail.";
  }

  // over_request_rate_limit / over_email_send_rate_limit / "rate limit"
  if (
    code === "over_request_rate_limit" ||
    code === "over_email_send_rate_limit" ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  ) {
    return "Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.";
  }

  // otp_expired / "expired" / "invalid"
  if (
    code === "otp_expired" ||
    message.includes("expired") ||
    message.includes("invalid") ||
    message.includes("token")
  ) {
    return "Este link é inválido ou já expirou. Solicite um novo link.";
  }

  // Fallback padrão (nunca exibir error.message cru em inglês)
  return "Ocorreu um erro. Tente novamente em instantes.";
}
