export const BANNER_MIN_WIDTH = 600;
export const BANNER_MIN_HEIGHT = 400;
export const FOTO_PERFIL_MIN_WIDTH = 200;
export const FOTO_PERFIL_MIN_HEIGHT = 200;
export const TAMANHO_MAX_IMAGEM_MB = 4;
export const HERO_MIN_WIDTH = 1000;
export const HERO_MIN_HEIGHT = 500;
export const HERO_MAX_MB = 5;

const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'];

function tamanhoValido(file) {
  return file.size <= TAMANHO_MAX_IMAGEM_MB * 1024 * 1024;
}

function lerDimensoes(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width:img.naturalWidth, height:img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler a imagem.'));
    };
    img.src = url;
  });
}

export async function validarImagemBanner(file) {
  if (!file) return { ok:false, erro:'Selecione uma imagem.' };
  if (!TIPOS_PERMITIDOS.includes(file.type)) {
    return { ok:false, erro:'Formato inválido. Use JPG, PNG ou WebP.' };
  }
  if (!tamanhoValido(file)) {
    return { ok:false, erro:'Imagem maior que 4 MB.' };
  }
  try {
    const dimensoes = await lerDimensoes(file);
    if (
      dimensoes.width < BANNER_MIN_WIDTH ||
      dimensoes.height < BANNER_MIN_HEIGHT
    ) {
      return {
        ok:false,
        erro:`Imagem muito pequena (${dimensoes.width}×${dimensoes.height} px). O banner precisa ter no mínimo ${BANNER_MIN_WIDTH}×${BANNER_MIN_HEIGHT} px.`,
      };
    }
    return { ok:true, dimensoes };
  } catch (error) {
    return { ok:false, erro:error.message || 'Não foi possível ler a imagem.' };
  }
}

export async function validarFotoPerfil(file) {
  if (!file) return { ok:false, erro:'Selecione uma imagem.' };
  if (!TIPOS_PERMITIDOS.includes(file.type)) {
    return { ok:false, erro:'Formato inválido. Use JPG, PNG ou WebP.' };
  }

  if (!tamanhoValido(file)) {
    return { ok:false, erro:'Imagem maior que 4 MB.' };
  }

  try {
    const dimensoes = await lerDimensoes(file);
    if (
      dimensoes.width < FOTO_PERFIL_MIN_WIDTH ||
      dimensoes.height < FOTO_PERFIL_MIN_HEIGHT
    ) {
      return {
        ok:false,
        erro:`Foto muito pequena (${dimensoes.width}×${dimensoes.height} px). Use no mínimo ${FOTO_PERFIL_MIN_WIDTH}×${FOTO_PERFIL_MIN_HEIGHT} px.`,
      };
    }
    return { ok:true, dimensoes };
  } catch (error) {
    return { ok:false, erro:error.message || 'Não foi possível ler a imagem.' };
  }
}

export async function validarImagemHero(file) {
  if (!file) return { ok:false, erro:'Selecione uma imagem.' };
  if (!TIPOS_PERMITIDOS.includes(file.type)) return { ok:false, erro:'Formato inválido. Use JPG, PNG ou WebP.' };
  if (file.size > HERO_MAX_MB * 1024 * 1024) return { ok:false, erro:'Imagem maior que 5 MB.' };
  try {
    const dimensoes = await lerDimensoes(file);
    if (dimensoes.width < HERO_MIN_WIDTH || dimensoes.height < HERO_MIN_HEIGHT) {
      return {
        ok:false,
        erro:`Imagem pequena (${dimensoes.width}×${dimensoes.height} px). Recomendamos no mínimo ${HERO_MIN_WIDTH}×${HERO_MIN_HEIGHT} px.`,
      };
    }
    return { ok:true, dimensoes };
  } catch (error) {
    return { ok:false, erro:error.message || 'Não foi possível ler a imagem.' };
  }
}
