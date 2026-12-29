const {
  EMISSAO_COMPLETA_URL,
  AGUARDA_RADIO_MS,
  AGUARDA_LOOKUP_CNPJ_MS,
  AGUARDA_WIDGET_MS,
  AGUARDA_RADIOS_TRIBUTACAO_MS,
  hojeFormatado,
  paraMoeda,
  selecionarSelect2,
  selecionarChosen,
  marcarRadio,
  avancar,
} = require('./dom-helpers');

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

// Usado pela descricao do servico nacional (com {MES}/{ANO}).
function montarDescricao(template, data = new Date()) {
  return template
    .replace('{MES}', MESES[data.getMonth()])
    .replace('{ANO}', String(data.getFullYear()));
}

// Compartilhado por EmitirNacional e EmitirNacionalParaPF: a alíquota do
// ISSQN nacional e' sempre calculada automaticamente pelo site a partir do
// código de tributação - nunca informamos um valor fixo.
function montarServicoNacional({ config, valor, data }) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
  }
  return {
    descricao: montarDescricao(config.servicoDescricao, data),
    valor,
    aliquota: null,
  };
}

// Etapa "Pessoas": preenche o Tomador via CPF/CNPJ e aguarda o lookup
// automático (nome + endereço) que o site faz a partir do documento.
// Idêntico para nacional PJ e PF - o campo aceita os dois formatos.
async function preencherTomadorNacional(page, cliente) {
  await page.goto(EMISSAO_COMPLETA_URL);
  await page.waitForLoadState('networkidle');

  await page.fill('#DataCompetencia', hojeFormatado());
  await page.locator('#DataCompetencia').blur();
  await page.waitForTimeout(AGUARDA_RADIO_MS);

  // O portal só exibe esta pergunta depois da data de competência preenchida.
  await marcarRadio(page, 'PreencherInfoIBSCBS', '1');
  await page.waitForTimeout(AGUARDA_RADIO_MS);

  // Quem emite é sempre o prestador. Sem isso os campos do tomador ficam desabilitados.
  await marcarRadio(page, 'TipoEmitente', '1');
  await page.waitForTimeout(AGUARDA_RADIO_MS);

  await marcarRadio(page, 'Tomador.LocalDomicilio', '1');
  await page.waitForTimeout(AGUARDA_RADIO_MS);
  await page.fill('#Tomador_Inscricao', cliente.cpfCnpj);
  await page.locator('#Tomador_Inscricao').blur();
  // Aguarda o lookup automático (nome + endereço) que o site faz a partir do documento.
  await page.waitForTimeout(AGUARDA_LOOKUP_CNPJ_MS);
  const nomePreenchido = await page.inputValue('#Tomador_Nome');
  if (!nomePreenchido) {
    throw new Error(
      `Tomador não encontrado para o documento "${cliente.cpfCnpj}" - o site não retornou nome/endereço automaticamente.`
    );
  }

  // Para PF (e alguns PJ), o lookup automático não retorna o endereço - é
  // preciso marcar "Informar endereço" e preencher CEP/Número manualmente.
  // Opcional: só roda se o cliente tiver esse dado em clientes.json.
  if (cliente.endereco) {
    await page.locator('label:has(input[name="Tomador.InformarEndereco"])').first().click();
    await page.waitForTimeout(AGUARDA_RADIO_MS);
    await page.fill('input[name="Tomador.EnderecoNacional.CEP"]', cliente.endereco.cep);
    await page.locator('input[name="Tomador.EnderecoNacional.CEP"]').blur();
    await page.waitForTimeout(AGUARDA_LOOKUP_CNPJ_MS);
    await page.fill('input[name="Tomador.EnderecoNacional.Numero"]', cliente.endereco.numero);
  }

  await marcarRadio(page, 'EhCompraGovernamental', '0');
  await page.waitForTimeout(AGUARDA_RADIO_MS);

  await marcarRadio(page, 'DestinatarioEhOAdquirente', '1');
  await page.waitForTimeout(AGUARDA_RADIO_MS);

  await avancar(page, 'Etapa Pessoas');
}

// Etapa "Serviço": local de prestação (sempre o município do prestador,
// configurado em MUNICIPIO_PRESTACAO_*), código de tributação nacional e
// descrição. Sem exportação/imunidade - sempre "Não".
async function preencherServicoNacional(page, config, servico) {
  await selecionarSelect2(
    page,
    'LocalPrestacao_CodigoMunicipioPrestacao',
    config.municipioPrestacaoBusca,
    config.municipioPrestacaoNome
  );
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarSelect2(
    page,
    'ServicoPrestado_CodigoTributacaoNacional',
    config.codigoTributacaoBusca,
    config.codigoTributacaoNome
  );
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarChosen(page, 'ServicoPrestado_CodigoComplementarMunicipal', config.codigoComplementarMunicipalNome);
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await marcarRadio(page, 'ServicoPrestado.HaExportacaoImunidadeNaoIncidencia', '0');
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarChosen(page, 'ServicoPrestado_CodigoNBS', config.codigoNbsNome);
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  // Situação e classificação ficam nesta etapa; o indicador de operação só
  // é liberado pelo portal depois delas.
  await selecionarChosen(page, 'ServicoPrestado_CodigoSituacaoTributaria', config.codigoSituacaoTributariaNome);
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarChosen(page, 'ServicoPrestado_CodigoClassificacaoTributaria', config.codigoClassificacaoTributariaNome);
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarChosen(page, 'ServicoPrestado_CodigoIndOp', config.codigoIndOpNome);
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#ServicoPrestado_Descricao', servico.descricao);
  await page.locator('#ServicoPrestado_Descricao').blur();

  await avancar(page, 'Etapa Serviço');
}

// Etapa "Tributação": valor do serviço, ISSQN (suspensão/retenção/benefício
// sempre "Não"), PIS/COFINS com alíquota básica, IRRF e Contribuições
// Sociais calculados por percentual fixo, e valores aproximados de
// tributos. O único ponto que varia entre nacional PJ e PF é o tipo de
// retenção do PIS/COFINS/CSLL - passado como parâmetro.
async function preencherTributacaoNacional(page, config, servico, { tipoRetencao }) {
  await page.fill('#Valores_ValorServico', paraMoeda(servico.valor));
  await page.locator('#Valores_ValorServico').blur();
  await page.waitForTimeout(1000);

  for (const nome of ['ISSQN.HaSuspensao', 'ISSQN.HaRetencao', 'ISSQN.HaBeneficioMunicipal']) {
    const jaMarcado = await page.locator(`input[name="${nome}"][value="0"]`).isChecked();
    if (!jaMarcado) {
      await marcarRadio(page, nome, '0');
    }
  }
  await page.waitForTimeout(AGUARDA_RADIOS_TRIBUTACAO_MS);

  await selecionarChosen(page, 'TributacaoFederal_PISCofins_SituacaoTributaria', 'Operação Tributável com Alíquota Básica');
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#TributacaoFederal_PISCofins_BaseDeCalculo', paraMoeda(servico.valor));
  await page.fill('#TributacaoFederal_PISCofins_AliquotaPIS', paraMoeda(config.pisAliquota));
  await page.locator('#TributacaoFederal_PISCofins_AliquotaPIS').blur();
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#TributacaoFederal_PISCofins_AliquotaCOFINS', paraMoeda(config.cofinsAliquota));
  await page.locator('#TributacaoFederal_PISCofins_AliquotaCOFINS').blur();
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarChosen(page, 'TributacaoFederal_PISCofins_TipoRetencao', tipoRetencao);
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  const irrf = servico.valor * (config.irrfPercentual / 100);
  const contribuicoesSociais = servico.valor * (config.contribuicoesSociaisPercentual / 100);
  await page.fill('#TributacaoFederal_ValorIRRF', paraMoeda(irrf));
  await page.locator('#TributacaoFederal_ValorIRRF').blur();

  // Quando o tipo de retenção é "Não Retido" (PF), não há PIS/COFINS/CSLL
  // retido a informar e o próprio site marca este campo como readonly (não
  // "disabled") - tentar preenchê-lo travaria esperando ele "ficar
  // editável". isDisabled() não pega readonly, por isso usamos isEditable(),
  // que considera os dois. Só preenchemos quando o site o deixa editável
  // (caso "Retidos", PJ).
  const csllEditavel = await page.locator('#TributacaoFederal_ValorCSLL').isEditable();
  if (csllEditavel) {
    await page.fill('#TributacaoFederal_ValorCSLL', paraMoeda(contribuicoesSociais));
    await page.locator('#TributacaoFederal_ValorCSLL').blur();
  }

  await marcarRadio(page, 'ValorTributos.TipoValorTributos', '2');
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#ValorTributos_PercentualTotalFederal', paraMoeda(config.tributosAproxFederal));
  await page.fill('#ValorTributos_PercentualTotalMunicipal', paraMoeda(config.tributosAproxMunicipal));
  await page.fill('#ValorTributos_PercentualTotalEstadual', paraMoeda(config.tributosAproxEstadual));
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await avancar(page, 'Etapa Tributação');
}

module.exports = {
  montarDescricao,
  montarServicoNacional,
  preencherTomadorNacional,
  preencherServicoNacional,
  preencherTributacaoNacional,
};
