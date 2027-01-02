'use client';

import { useEffect, useId, useRef, useState } from 'react';

// Cache em memória: assim a mesma UF não faz a requisição do IBGE várias vezes.
const cacheEstados = { data: null, promise: null };
const cacheMunicipios = {};

async function buscarEstados() {
  if (cacheEstados.data) return cacheEstados.data;
  if (!cacheEstados.promise) {
    cacheEstados.promise = fetch(
      'https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome'
    )
      .then((res) => {
        if (!res.ok) throw new Error('Não foi possível carregar os estados.');
        return res.json();
      })
      .then((data) => {
        cacheEstados.data = data;
        return data;
      });
  }
  return cacheEstados.promise;
}

async function buscarMunicipios(uf) {
  if (cacheMunicipios[uf]) return cacheMunicipios[uf];
  const resposta = await fetch(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`
  );
  if (!resposta.ok) throw new Error('Não foi possível carregar os municípios.');
  const dados = await resposta.json();
  cacheMunicipios[uf] = dados;
  return dados;
}

function interpretarValorInicial(valor) {
  const texto = String(valor || '').trim();
  const match = texto.match(/^(.*)\s+-\s+([A-Z]{2})$/);
  if (!match) return { uf: '', municipio: texto, referencia: '' };

  const antesDaUf = match[1].trim();
  const uf = match[2];
  const virgula = antesDaUf.indexOf(',');
  if (virgula >= 0) {
    return {
      uf,
      referencia: antesDaUf.slice(0, virgula).trim(),
      municipio: antesDaUf.slice(virgula + 1).trim(),
    };
  }
  return { uf, municipio: antesDaUf, referencia: '' };
}

export default function SeletorCidade({
  label,
  value,
  onChange,
  required = false,
}) {
  const id = useId();
  const estadoInicialRef = useRef(interpretarValorInicial(value));
  const ultimoValorEmitidoRef = useRef(value || '');
  const [estados, setEstados] = useState([]);
  const [municipios, setMunicipios] = useState([]);
  const [uf, setUf] = useState(estadoInicialRef.current.uf);
  const [municipio, setMunicipio] = useState(estadoInicialRef.current.municipio);
  const [referencia, setReferencia] = useState(estadoInicialRef.current.referencia);
  const [erro, setErro] = useState('');

  useEffect(() => {
    const valorAtual = value || '';
    if (valorAtual === ultimoValorEmitidoRef.current) return;
    const inicial = interpretarValorInicial(value);
    setUf(inicial.uf);
    setMunicipio(inicial.municipio);
    setReferencia(inicial.referencia);
    ultimoValorEmitidoRef.current = valorAtual;
  }, [value]);

  useEffect(() => {
    buscarEstados()
      .then(setEstados)
      .catch((err) => setErro(err.message));
  }, []);

  useEffect(() => {
    if (!uf) {
      setMunicipios([]);
      return;
    }
    buscarMunicipios(uf)
      .then(setMunicipios)
      .catch((err) => setErro(err.message));
  }, [uf]);

  function montarTexto(novaUf, novoMunicipio, novaReferencia) {
    const cidade = String(novoMunicipio || '').trim();
    if (!novaUf) return cidade;
    if (!cidade) return '';
    const referenciaLimpa = String(novaReferencia || '').trim();
    return `${referenciaLimpa ? `${referenciaLimpa}, ` : ''}${cidade} - ${novaUf}`;
  }

  function emitirValor(novoValor) {
    ultimoValorEmitidoRef.current = novoValor;
    onChange(novoValor);
  }

  function alterarUf(novaUf) {
    setUf(novaUf);
    setMunicipio('');
    setReferencia('');
    setErro('');
    emitirValor('');
  }

  function alterarMunicipio(novoMunicipio) {
    setMunicipio(novoMunicipio);
    setErro('');
    emitirValor(montarTexto(uf, novoMunicipio, referencia));
  }

  function alterarReferencia(novaReferencia) {
    setReferencia(novaReferencia);
    setErro('');
    emitirValor(montarTexto(uf, municipio, novaReferencia));
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold text-[#324855] uppercase tracking-wider">
        {label} {required ? '*' : ''}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={`${id}-uf`}
            className="block text-[11px] font-bold text-gray-500 mb-1"
          >
            UF
          </label>
          <select
            id={`${id}-uf`}
            required={required}
            value={uf}
            onChange={(e) => alterarUf(e.target.value)}
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
          >
            <option value="">Selecione a UF</option>
            {estados.map((estado) => (
              <option key={estado.sigla} value={estado.sigla}>
                {estado.sigla} - {estado.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${id}-municipio`}
            className="block text-[11px] font-bold text-gray-500 mb-1"
          >
            Município
          </label>
          <input
            id={`${id}-municipio`}
            required={required}
            list={`${id}-lista-municipios`}
            value={municipio}
            onChange={(e) => alterarMunicipio(e.target.value)}
            placeholder="Digite para buscar"
            disabled={!uf}
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm disabled:bg-gray-100 focus:outline-none focus:border-[#E35336]"
          />
          <datalist id={`${id}-lista-municipios`}>
            {municipios.map((item) => (
              <option key={item.id} value={item.nome} />
            ))}
          </datalist>
        </div>
      </div>

      <div>
        <label
          htmlFor={`${id}-referencia`}
          className="block text-[11px] font-bold text-gray-500 mb-1"
        >
          Bairro/distrito ou ponto de referência (opcional)
        </label>
        <input
          id={`${id}-referencia`}
          value={referencia}
          onChange={(e) => alterarReferencia(e.target.value)}
          placeholder="Ex: Centro, Terminal Rodoviário..."
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#E35336]"
        />
      </div>

      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  );
}
