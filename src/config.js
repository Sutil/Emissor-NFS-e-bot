// Configuração central. Lê variáveis do arquivo .env (não versionado) e resolve
// os endpoints da API conforme o ambiente escolhido.
//
// IMPORTANTE: os caminhos exatos dos endpoints e a versão do leiaute devem ser
// confirmados na documentação oficial (Swagger da "API do Contribuinte" do
// Sefin Nacional). Os valores abaixo são os padrões conhecidos e ficam
// sobrescrevíveis por variáveis de ambiente para você ajustar sem mexer no código.

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Carrega .env se existir (Node >= 20.6 tem process.loadEnvFile)
const envPath = resolve(process.cwd(), '.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const AMBIENTES = {
  // Produção restrita = ambiente de testes/homologação do Padrão Nacional.
  // tpAmb no XML: 2 (homologação).
  'producao-restrita': {
    tpAmb: 2,
    baseUrl:
      process.env.NFSE_BASE_URL_HOMOLOG ||
      'https://sefin.producaorestrita.nfse.gov.br',
  },
  // Produção real. tpAmb no XML: 1.
  producao: {
    tpAmb: 1,
    baseUrl:
      process.env.NFSE_BASE_URL_PRODUCAO || 'https://sefin.nfse.gov.br',
  },
};

const nomeAmbiente = (process.env.NFSE_AMBIENTE || 'producao-restrita').trim();
const ambiente = AMBIENTES[nomeAmbiente];
if (!ambiente) {
  throw new Error(
    `NFSE_AMBIENTE inválido: "${nomeAmbiente}". Use "producao-restrita" ou "producao".`
  );
}

export const config = {
  ambiente: nomeAmbiente,
  tpAmb: ambiente.tpAmb,
  baseUrl: ambiente.baseUrl.replace(/\/$/, ''),

  // Caminho base da API do contribuinte (Sefin Nacional). Confirme na doc oficial.
  apiPath: process.env.NFSE_API_PATH || '/sefinnacional',

  // Versão da aplicação emissora informada no XML (campo verAplic).
  verAplic: process.env.NFSE_VER_APLIC || 'emissor-nfse-e-bot-0.1.0',

  // Versão do leiaute da DPS/NFS-e. CONFIRME a versão vigente na doc oficial.
  versaoLeiaute: process.env.NFSE_VERSAO_LEIAUTE || '1.00',

  // Certificado digital A1
  certificado: {
    caminho: process.env.NFSE_CERT_PATH || '',
    senha: process.env.NFSE_CERT_SENHA || '',
  },

  // Pasta onde os XMLs (DPS assinada, NFS-e recebida) e DANFSe são salvos
  pastaSaida: process.env.NFSE_PASTA_SAIDA || './saida',
};

export function endpoint(path) {
  return `${config.baseUrl}${config.apiPath}${path}`;
}
