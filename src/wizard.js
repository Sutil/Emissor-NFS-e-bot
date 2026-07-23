const EMISSAO_COMPLETA_URL = 'https://www.nfse.gov.br/EmissorNacional/DPS/Pessoas';

// Tempos de espera empiricos, necessarios porque varios campos deste
// formulario disparam lookups/validacoes assincronas sem nenhum sinal de
// "carregando" que o Playwright possa aguardar diretamente.
const AGUARDA_RADIO_MS = 300;
const AGUARDA_LOOKUP_CNPJ_MS = 4000;
const AGUARDA_WIDGET_MS = 500;
const AGUARDA_BUSCA_SELECT2_MS = 1200;
const AGUARDA_RADIOS_TRIBUTACAO_MS = 1500;
const AGUARDA_AVANCAR_MS = 500;

function hojeFormatado() {
  const hoje = new Date();
  const dia = String(hoje.getDate()).padStart(2, '0');
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${hoje.getFullYear()}`;
}

function paraMoeda(valor) {
  return valor.toFixed(2).replace('.', ',');
}

// Assume-se que qualquer mensagem com uma dessas classes visiveis na pagina
// significa que o formulario rejeitou o que foi preenchido. Verificado ao
// vivo em varias execucoes; se o site passar a usar essas classes para outro
// tipo de aviso permanente, isso passaria a bloquear o fluxo incorretamente.
async function lerErrosValidacao(page) {
  return page.$$eval(
    '.field-validation-error, .alert-danger, .text-danger',
    (els) => els.map((e) => e.textContent.trim()).filter(Boolean)
  );
}

// Widget "Select2": input real fica com display:none, um <span class="select2-container">
// estilizado aparece ao lado. Clicar nesse span abre uma busca; digita-se o termo e
// clica-se no resultado.
async function selecionarSelect2(page, selectId, textoBusca, textoOpcao) {
  await page.locator(`#${selectId}`).locator('xpath=following-sibling::span[contains(@class,"select2-container")]').first().click();
  await page.locator('.select2-search__field').fill(textoBusca);
  await page.waitForTimeout(AGUARDA_BUSCA_SELECT2_MS);
  const opcao = page.locator('.select2-results__option', { hasText: textoOpcao });
  if ((await opcao.count()) === 0) {
    throw new Error(`Nenhuma opção encontrada em #${selectId} buscando "${textoBusca}" (esperado: "${textoOpcao}")`);
  }
  await opcao.first().click({ timeout: 5000 });
}

// Widget "Chosen" (jQuery Chosen): mesma ideia do Select2, mas classes diferentes
// (div.chosen-container em vez de span.select2-container) e sem busca assíncrona -
// a lista de opções já vem pronta, só filtra pelo texto.
async function selecionarChosen(page, selectId, textoOpcao) {
  await page.locator(`#${selectId}`).locator('xpath=following-sibling::div[contains(@class,"chosen-container")]').first().click();
  const opcao = page.locator('.chosen-results li', { hasText: textoOpcao });
  if ((await opcao.count()) === 0) {
    throw new Error(`Nenhuma opção encontrada em #${selectId} contendo "${textoOpcao}"`);
  }
  await opcao.first().click({ timeout: 5000 });
}

async function marcarRadio(page, name, value) {
  const label = page.locator(`label:has(input[name="${name}"][value="${value}"])`);
  if ((await label.count()) === 0) {
    throw new Error(`Radio "${name}" com valor "${value}" não encontrado`);
  }
  await label.first().click({ timeout: 10000 });
}

function camposTomadorInternacional(cliente) {
  return {
    '#Tomador_Inscricao': cliente.cpfCnpj,
    '#Tomador_Nome': cliente.nome,
    '#Tomador_EnderecoExterior_Logradouro': cliente.endereco.logradouro,
    '#Tomador_EnderecoExterior_Numero': cliente.endereco.numero,
    '#Tomador_EnderecoExterior_Complemento': cliente.endereco.complemento || '',
    '#Tomador_EnderecoExterior_Bairro': cliente.endereco.bairro,
    '#Tomador_EnderecoExterior_Cidade': cliente.endereco.cidade,
    '#Tomador_EnderecoExterior_CodigoEnderecamentoPostal': cliente.endereco.codigoPostal,
    '#Tomador_EnderecoExterior_EstadoProvinciaRegiao': cliente.endereco.estadoProvincia,
  };
}

async function avancar(page, contexto) {
  const botao = page.locator('button:has-text("Avançar"), a:has-text("Avançar")').first();
  try {
    await botao.click({ timeout: 10000 });
  } catch (err) {
    const mensagens = await lerErrosValidacao(page);
    if (mensagens.length > 0) {
      throw new Error(`${contexto}: formulário rejeitado pelo site: ${mensagens.join('; ')}`);
    }
    throw new Error(`${contexto}: não foi possível clicar em "Avançar": ${err.message}`);
  }
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(AGUARDA_AVANCAR_MS);
  const erros = await lerErrosValidacao(page);
  if (erros.length > 0) {
    throw new Error(`${contexto}: formulário rejeitado pelo site: ${erros.join('; ')}`);
  }
}

// Etapa "Pessoas" do wizard: dados do Tomador (cliente).
// Nacional: só precisa do CNPJ - nome e endereço vêm automáticos de um lookup do site.
// Internacional: não há lookup, os dados de endereco.* do cliente são preenchidos manualmente
// (fluxo ainda não validado ao vivo - ver docs/superpowers/plans).
async function preencherTomador(page, cliente) {
  await page.goto(EMISSAO_COMPLETA_URL);
  await page.waitForLoadState('networkidle');

  await page.fill('#DataCompetencia', hojeFormatado());
  await page.locator('#DataCompetencia').blur();

  if (cliente.tipo === 'internacional') {
    await marcarRadio(page, 'Tomador.LocalDomicilio', '2');
    await marcarRadio(page, 'Tomador.NIFInformado', '0');
    const campos = camposTomadorInternacional(cliente);
    for (const [seletor, valor] of Object.entries(campos)) {
      const locator = page.locator(seletor);
      if ((await locator.count()) === 0) {
        throw new Error(`Campo do Tomador (internacional) não encontrado: ${seletor}`);
      }
      await locator.fill(valor ?? '');
    }
  } else {
    await marcarRadio(page, 'Tomador.LocalDomicilio', '1');
    await page.waitForTimeout(AGUARDA_RADIO_MS);
    await page.fill('#Tomador_Inscricao', cliente.cpfCnpj);
    await page.locator('#Tomador_Inscricao').blur();
    // Aguarda o lookup automático (nome + endereço) que o site faz a partir do CNPJ.
    await page.waitForTimeout(AGUARDA_LOOKUP_CNPJ_MS);
    const nomePreenchido = await page.inputValue('#Tomador_Nome');
    if (!nomePreenchido) {
      throw new Error(
        `Tomador não encontrado para o CNPJ "${cliente.cpfCnpj}" - o site não retornou nome/endereço automaticamente.`
      );
    }
  }

  await avancar(page, 'Etapa Pessoas');
}

// Etapa "Serviço": município de prestação, código de tributação nacional,
// se há exportação/imunidade (sempre Não neste fluxo) e a descrição do serviço.
//
// Só implementado para clientes nacionais - o fluxo internacional (que
// provavelmente exige responder "Sim" para exportação de serviço, entre
// outras diferenças) ainda não foi validado ao vivo.
async function preencherServico(page, config, cliente, servico) {
  if (cliente.tipo === 'internacional') {
    throw new Error(
      'Etapa Serviço ainda não implementada para clientes internacionais (fluxo não validado ao vivo).'
    );
  }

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

  await marcarRadio(page, 'ServicoPrestado.HaExportacaoImunidadeNaoIncidencia', '0');

  await page.fill('#ServicoPrestado_Descricao', servico.descricao);
  await page.locator('#ServicoPrestado_Descricao').blur();

  await avancar(page, 'Etapa Serviço');
}

// Etapa "Tributação": valor do serviço, respostas de suspensão/retenção/benefício
// municipal do ISSQN (sempre Não), PIS/COFINS e valores aproximados dos tributos.
// A alíquota do ISSQN é calculada automaticamente pelo site a partir do código de
// tributação nacional - não é informada manualmente.
//
// Só implementado para clientes nacionais - ver preencherServico.
async function preencherTributacao(page, config, cliente, servico) {
  if (cliente.tipo === 'internacional') {
    throw new Error(
      'Etapa Tributação ainda não implementada para clientes internacionais (fluxo não validado ao vivo).'
    );
  }

  await page.fill('#Valores_ValorServico', paraMoeda(servico.valor));
  await page.locator('#Valores_ValorServico').blur();
  await page.waitForTimeout(1000);

  await marcarRadio(page, 'ISSQN.HaSuspensao', '0');
  await marcarRadio(page, 'ISSQN.HaRetencao', '0');
  await marcarRadio(page, 'ISSQN.HaBeneficioMunicipal', '0');
  await page.waitForTimeout(AGUARDA_RADIOS_TRIBUTACAO_MS);

  await selecionarChosen(page, 'TributacaoFederal_PISCofins_SituacaoTributaria', 'Operação Tributável com Alíquota Básica');
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#TributacaoFederal_PISCofins_AliquotaPIS', paraMoeda(config.pisAliquota));
  await page.locator('#TributacaoFederal_PISCofins_AliquotaPIS').blur();
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#TributacaoFederal_PISCofins_AliquotaCOFINS', paraMoeda(config.cofinsAliquota));
  await page.locator('#TributacaoFederal_PISCofins_AliquotaCOFINS').blur();
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarChosen(page, 'TributacaoFederal_PISCofins_TipoRetencao', 'PIS/COFINS/CSLL Retidos');
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  const irrf = servico.valor * (config.irrfPercentual / 100);
  const contribuicoesSociais = servico.valor * (config.contribuicoesSociaisPercentual / 100);
  await page.fill('#TributacaoFederal_ValorIRRF', paraMoeda(irrf));
  await page.locator('#TributacaoFederal_ValorIRRF').blur();
  await page.fill('#TributacaoFederal_ValorCSLL', paraMoeda(contribuicoesSociais));
  await page.locator('#TributacaoFederal_ValorCSLL').blur();

  // Este radio nao teve seu atributo "value" confirmado ao vivo (o valor exato variou
  // entre sessoes) - selecionamos pelo texto do label, que e' estavel.
  const opcaoPercentual = page.locator('label:has-text("Configurar os valores percentuais correspondentes")');
  if ((await opcaoPercentual.count()) === 0) {
    throw new Error('Opção "Configurar os valores percentuais correspondentes" não encontrada');
  }
  await opcaoPercentual.first().click({ timeout: 10000 });
  await page.waitForTimeout(AGUARDA_WIDGET_MS);
  await page.fill('#ValorTributos_PercentualTotalFederal', paraMoeda(config.tributosAproxFederal));
  await page.fill('#ValorTributos_PercentualTotalEstadual', paraMoeda(config.tributosAproxEstadual));
  await page.fill('#ValorTributos_PercentualTotalMunicipal', paraMoeda(config.tributosAproxMunicipal));

  await avancar(page, 'Etapa Tributação');
}

module.exports = {
  preencherTomador,
  preencherServico,
  preencherTributacao,
  hojeFormatado,
  paraMoeda,
};
