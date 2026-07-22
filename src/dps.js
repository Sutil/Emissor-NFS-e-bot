// Construção do XML da DPS (Declaração de Prestação de Serviços) no Padrão
// Nacional da NFS-e. A DPS é o documento que o contribuinte gera e assina; ao
// enviá-la à API, o fisco a converte na NFS-e e devolve a chave de acesso.
//
// ATENÇÃO: o conjunto exato de campos obrigatórios e a versão vigente do
// leiaute variam conforme o XSD oficial e o município. Este builder cobre a
// estrutura essencial. Valide o XML gerado contra o XSD oficial (use
// `npm run gerar-xml` para inspecionar antes de enviar) e complete os campos
// que seu caso exigir.

import { config } from './config.js';

const esc = (v) =>
  String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const zero = (v, n) => String(v ?? '').replace(/\D/g, '').padStart(n, '0').slice(-n);
const dec = (v) => Number(v).toFixed(2);
const so = (v) => String(v ?? '').replace(/\D/g, ''); // só dígitos

// Monta o atributo Id do infDPS (composição de 45 dígitos definida no leiaute):
//   "DPS" + cLocEmi(7) + tpInsc(1) + nInsc(14) + serie(5) + nDPS(15)
export function montarIdDps({ cLocEmi, tpInsc, nInsc, serie, nDPS }) {
  return (
    'DPS' +
    zero(cLocEmi, 7) +
    String(tpInsc) +
    zero(nInsc, 14) +
    zero(serie, 5) +
    zero(nDPS, 15)
  );
}

function tag(nome, valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  return `<${nome}>${esc(valor)}</${nome}>`;
}

function blocoEndereco(end) {
  if (!end) return '';
  return (
    '<end>' +
    '<endNac>' +
    tag('cMun', so(end.codMunicipio)) +
    tag('CEP', so(end.cep)) +
    '</endNac>' +
    tag('xLgr', end.logradouro) +
    tag('nro', end.numero) +
    tag('xCpl', end.complemento) +
    tag('xBairro', end.bairro) +
    '</end>'
  );
}

function blocoPessoa(nomeBloco, p) {
  if (!p) return '';
  const doc = so(p.cnpj || p.cpf);
  const docTag = p.cnpj ? tag('CNPJ', zero(doc, 14)) : tag('CPF', zero(doc, 11));
  return (
    `<${nomeBloco}>` +
    docTag +
    tag('IM', p.inscricaoMunicipal) +
    tag('xNome', p.nome) +
    blocoEndereco(p.endereco) +
    tag('fone', so(p.telefone)) +
    tag('email', p.email) +
    `</${nomeBloco}>`
  );
}

/**
 * Constrói o XML (não assinado) da DPS a partir de uma "nota" normalizada.
 * @returns {{ xml: string, id: string }}
 */
export function construirDps(nota) {
  const prest = nota.prestador;
  const toma = nota.tomador;
  const serv = nota.servico;
  const val = nota.valores;

  if (!prest?.cnpj && !prest?.cpf) throw new Error('prestador.cnpj (ou cpf) é obrigatório.');
  if (!serv?.descricao) throw new Error('servico.descricao é obrigatório.');
  if (val?.valorServico == null) throw new Error('valores.valorServico é obrigatório.');

  const cLocEmi = so(prest.endereco?.codMunicipio || nota.codMunicipioEmissao);
  if (!cLocEmi) throw new Error('Código IBGE do município de emissão é obrigatório (prestador.endereco.codMunicipio).');

  const tpInsc = prest.cnpj ? 2 : 1;
  const nInsc = so(prest.cnpj || prest.cpf);
  const serie = nota.serie ?? 1;
  const nDPS = nota.numero;
  if (nDPS == null) throw new Error('numero (nDPS) é obrigatório e deve ser sequencial por série.');

  const id = montarIdDps({ cLocEmi, tpInsc, nInsc, serie, nDPS });

  const dhEmi = nota.dataHoraEmissao || new Date().toISOString().replace('Z', '-00:00');
  const dCompet = nota.competencia || dhEmi.slice(0, 10);

  const prestXml =
    '<prest>' +
    (prest.cnpj ? tag('CNPJ', zero(nInsc, 14)) : tag('CPF', zero(nInsc, 11))) +
    tag('IM', prest.inscricaoMunicipal) +
    tag('xNome', prest.nome) +
    blocoEndereco(prest.endereco) +
    tag('fone', so(prest.telefone)) +
    tag('email', prest.email) +
    '<regTrib>' +
    tag('opSimpNac', prest.optanteSimplesNacional ?? 2) + // 1=Sim / 2=Não (confirme domínio no XSD)
    tag('regEspTrib', prest.regimeEspecialTributacao ?? 0) +
    '</regTrib>' +
    '</prest>';

  const tomaXml = blocoPessoa('toma', toma);

  const servXml =
    '<serv>' +
    '<locPrest>' +
    tag('cLocPrestacao', so(serv.codMunicipioPrestacao || cLocEmi)) +
    '</locPrest>' +
    '<cServ>' +
    tag('cTribNac', serv.codTributacaoNacional) +
    tag('cTribMun', serv.codTributacaoMunicipal) +
    tag('xDescServ', serv.descricao) +
    tag('cNBS', serv.codNBS) +
    '</cServ>' +
    '</serv>';

  const aliq = val.aliquotaISSQN;
  const valoresXml =
    '<valores>' +
    '<vServPrest>' +
    tag('vServ', dec(val.valorServico)) +
    '</vServPrest>' +
    '<trib>' +
    '<tribMun>' +
    tag('tribISSQN', val.tributacaoISSQN ?? 1) + // 1=Operação tributável (confirme no XSD)
    (aliq != null ? tag('pAliq', dec(aliq)) : '') +
    tag('tpRetISSQN', val.issRetido ? 1 : 2) +
    '</tribMun>' +
    '<totTrib>' +
    tag('indTotTrib', val.indicadorTotalTributos ?? 0) +
    '</totTrib>' +
    '</trib>' +
    '</valores>';

  const infDps =
    `<infDPS Id="${id}">` +
    tag('tpAmb', config.tpAmb) +
    tag('dhEmi', dhEmi) +
    tag('verAplic', config.verAplic) +
    tag('serie', zero(serie, 5)) +
    tag('nDPS', nDPS) +
    tag('dCompet', dCompet) +
    tag('tpEmit', nota.tipoEmitente ?? 1) + // 1=Prestador
    tag('cLocEmi', cLocEmi) +
    prestXml +
    tomaXml +
    servXml +
    valoresXml +
    '</infDPS>';

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="${config.versaoLeiaute}">` +
    infDps +
    '</DPS>';

  return { xml, id };
}
