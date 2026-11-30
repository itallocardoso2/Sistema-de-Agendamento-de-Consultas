/*
 * Assistente de ajuda (chatbot simples, sem IA externa).
 * Funciona por palavras-chave: o texto digitado é comparado com uma lista de
 * assuntos e a resposta correspondente é exibida. As respostas levam em conta
 * o perfil de quem está logado (Administrador, Atendente ou Médico).
 * Não guarda mensagens e não envia nada para a internet.
 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const TABS = { b: 'Buscar consulta', a: 'Agendar', r: 'Relatório diário', c: 'Cadastros', l: 'Log' };

  // ---------- Quem está logado (vem do auth.js) ----------
  const user = () => (typeof USERS !== 'undefined' && window.usuarioAtual && USERS[window.usuarioAtual]) || null;
  const papel = () => (user() ? user().papel : null);
  const pode = t => !!papel() && PERMISSOES[papel()].indexOf(t) > -1;
  const quem = t => Object.keys(PERMISSOES).filter(p => PERMISSOES[p].indexOf(t) > -1).map(p => NOME_PAPEL[p]).join(' ou ');
  const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
  const small = () => window.matchMedia && window.matchMedia('(max-width:600px)').matches;

  // Ações dentro das telas (cancelar, remarcar, prontuário...) têm permissão própria (ACOES, em auth.js)
  const NOMEACAO = { agendar: 'agendar consultas', remarcar: 'remarcar consultas', cancelar: 'cancelar consultas', prontuario: 'consultar prontuários', pacientes: 'cadastrar pacientes', medicos: 'cadastrar médicos' };
  const podeAcao = a => !!papel() && ACOES[papel()].indexOf(a) > -1;
  const quemAcao = a => Object.keys(ACOES).filter(p => ACOES[p].indexOf(a) > -1).map(p => NOME_PAPEL[p]).join(' ou ');
  function acaoAcesso(acao, passos, tab) {
    if (!user()) return { text: passos + '\n\nPrimeiro, entre no sistema com seu usuário e senha.' };
    if (!podeAcao(acao)) return { text: 'Seu perfil (' + NOME_PAPEL[papel()] + ') não tem permissão para ' + NOMEACAO[acao] + '. Se precisar, peça a um usuário com perfil ' + quemAcao(acao) + '.' };
    return tab && pode(tab) ? { text: passos, go: tab } : { text: passos };
  }

  // Respostas das telas: explica os passos e respeita as permissões do perfil
  function acesso(tab, passos) {
    if (!user()) return { text: passos + '\n\nPrimeiro, entre no sistema com seu usuário e senha.' };
    if (!pode(tab)) return { text: 'Seu perfil (' + NOME_PAPEL[papel()] + ') não tem acesso a "' + TABS[tab] + '". Se precisar dessa função, peça a um usuário com perfil ' + quem(tab) + '.' };
    return { text: passos, go: tab };
  }

  // ---------- Base de conhecimento ----------
  // Palavras-chave sem acento. Sem "$" casa o começo da palavra (agend → agendar, agendamento);
  // com "$" a palavra tem de ser exatamente aquela.
  const INTENTS = [
    { kw: ['cancel', 'remarc', 'reagend', 'desmarc', 'adiar'],
      ans: () => acaoAcesso('cancelar', 'Para cancelar ou remarcar uma consulta:\n1) Em "Buscar consulta" (ou no relatório diário), encontre a consulta.\n2) Na coluna "Ações", clique em Remarcar ou Cancelar.\n3) Remarcar: escolha a nova data e hora (sem conflito de horário). Cancelar: confirme.\n\nSó consultas de hoje em diante podem ser canceladas ou remarcadas. A consulta cancelada sai dos índices em Árvore B.', 'b') },
    { kw: ['prontuario', 'historico', 'diagnostic', 'registro medico'],
      ans: () => acaoAcesso('prontuario', 'Para ver o prontuário:\n1) Encontre uma consulta já realizada (data anterior a hoje).\n2) Na coluna "Ações", clique em Prontuário.\n\nO conteúdo é fictício. Por ser dado de saúde (sensível pela LGPD), só Médico e Administrador têm acesso.', 'b') },
    { kw: ['cadastr', 'inativ', 'reativ', 'novo paciente', 'novo medico', 'editar paciente', 'editar medico'],
      ans: () => acesso('c', 'Para cadastrar ou editar pacientes e médicos:\n1) Abra a aba "Cadastros".\n2) Pacientes: digite o CPF e clique em Buscar; para cadastrar, preencha o nome e clique em Salvar. O botão Inativar impede novos agendamentos.\n3) Médicos (somente Administrador): preencha CRM, nome e especialidade, ou use Editar/Inativar na lista.\n\nTambém dá para agendar direto: se o CPF não existir, o paciente é cadastrado automaticamente.') },
    { kw: ['log$', 'logs', 'auditoria', 'divisao', 'divisoes', 'split', 'operacoes da arvore'],
      ans: () => acesso('l', 'A aba "Log" (somente Administrador) mostra, para cada índice em Árvore B, quantas inserções, remoções, divisões (split), fusões e redistribuições de nós já ocorreram, além das últimas operações feitas no sistema.') },
    { kw: ['busc', 'procur', 'pesquis', 'encontr', 'localiz', 'consultar', 'achar'],
      ans: () => acesso('b', 'Para buscar uma consulta:\n1) Abra a aba "Buscar consulta".\n2) Em "Buscar por", escolha CPF do paciente, CRM do médico, Data ou período da consulta ou Nº da consulta.\n3) Digite o valor e clique em Buscar (ou aperte Enter). Na data, preencha "Até" para buscar um período.\n\nDica: logo abaixo do campo há exemplos clicáveis para testar.') },
    { kw: ['agend', 'marcar', 'marcacao', 'nova consulta', 'criar consulta', 'inserir'],
      ans: () => acesso('a', 'Para agendar uma consulta:\n1) Clique em "Agendar consulta", no topo da página.\n2) Preencha CPF (11 dígitos), nome do paciente, médico, unidade, data e hora.\n3) Clique em Agendar. Uma mensagem em verde confirma o número da consulta.\n\nDepois, busque pelo CPF na aba "Buscar consulta" para conferir. Se aparecer "Preencha CPF, nome, data e hora", falta algum campo.\n\nRegras: horário de 07:00 às 18:00, de 30 em 30 minutos; datas a partir de hoje; sem conflito de horário para o médico nem para o paciente; paciente inativo não pode agendar.') },
    { kw: ['relatorio', 'agenda do dia', 'atendimentos', 'diario', 'imprimir'],
      ans: () => acesso('r', 'Para ver o relatório diário:\n1) Abra a aba "Relatório diário".\n2) Escolha a data e clique em "Gerar relatório".\n3) Os atendimentos do dia aparecem ordenados por horário, com o algoritmo de ordenação que você escolher (Merge, Quick ou Heap Sort).\n\nAs consultas cadastradas vão de 01/10/2026 a 31/12/2026.') },
    { kw: ['cpf'],
      ans: () => ({ text: 'O CPF tem 11 dígitos. Você pode digitar com ou sem pontos e traço (12345678900 ou 123.456.789-00): o sistema formata sozinho.\n\nNa aba "Buscar consulta" há CPFs de exemplo para clicar e testar.' }) },
    { kw: ['crm'],
      ans: () => ({ text: 'O CRM identifica o médico, no formato CRM-MA 10100.\n\nPara buscar, escolha "CRM do médico" e digite nesse formato (ou clique num exemplo). Ao agendar, escolha o médico na lista, que mostra o CRM e a especialidade.' }) },
    { kw: ['data$', 'datas', 'calendario', 'periodo', 'dia e hora'],
      ans: () => ({ text: 'Nos campos de data, toque no ícone do calendário e escolha o dia. Nos resultados, as datas aparecem como dia/mês/ano.\n\nNa busca por data, o campo "Até" é opcional: preencha para ver um período inteiro. As consultas iniciais cobrem de 01/10/2026 a 31/12/2026.' }) },
    { kw: ['nenhuma', 'nao achou', 'nao achei', 'nao acho', 'nao encontr', 'sem resultado', 'vazi'],
      ans: () => ({ text: 'Se aparecer "Nenhuma consulta encontrada", confira:\n• CPF com 11 dígitos;\n• CRM no formato CRM-MA 10100;\n• data dentro do período de 01/10/2026 a 31/12/2026.\n\nPara testar, use os exemplos clicáveis da aba "Buscar consulta".' }) },
    { kw: ['sumiu', 'sumir', 'some$', 'somem', 'salv', 'apag', 'recarreg', 'fechei', 'persist', 'guard', 'memoria'],
      ans: () => ({ text: 'Os dados ficam gravados nos arquivos de dados e de índice, no armazenamento do navegador (IndexedDB). Eles continuam lá ao recarregar a página ou clicar em "Sair". O administrador pode restaurar os dados iniciais pelo link no rodapé.' }) },
    { kw: ['sair$', 'sai$', 'saio$', 'saindo', 'logout', 'deslog', 'trocar de usuario', 'encerrar sessao', 'desconect'],
      ans: () => ({ text: 'Clique em "Sair", no canto superior direito, para encerrar a sessão. Depois você pode entrar com outro usuário.\n\nAs consultas agendadas continuam gravadas depois de sair.' }) },
    { kw: ['login', 'logar', 'senha', 'usuario', 'entrar$', 'entro$', 'autentic', 'credencia'],
      ans: () => user()
        ? { text: 'Você já está logado como ' + user().nome + '. Para entrar com outro usuário, clique em "Sair" no canto superior direito.' }
        : { text: 'Clique em "Entrar", no canto superior direito, digite usuário e senha e confirme.\n\nSe errar, aparece "Usuário ou senha incorretos". É só tentar de novo.' } },
    { kw: ['permiss', 'perfil', 'posso', 'pode$', 'acesso', 'aba$', 'abas$', 'nao aparece', 'nao vejo', 'liberad', 'bloquead', 'tipo de usuario', 'administrador', 'atendente', 'medico$'],
      ans: () => user()
        ? { text: 'Você entrou como ' + user().nome + (user().nome === NOME_PAPEL[papel()] ? '' : ' (perfil ' + NOME_PAPEL[papel()] + ')') + '. Seu perfil pode usar: ' + lista(PERMISSOES[papel()].map(k => TABS[k])) + '.\nAções permitidas: ' + lista(ACOES[papel()].map(a => NOMEACAO[a])) + '.\n\nAs outras telas não aparecem de propósito: o acesso é controlado por perfil.' }
        : { text: 'O sistema tem três perfis:\n• Administrador: acesso a tudo (inclui cadastro de médicos e o log);\n• Atendente: busca, agenda, remarca, cancela e cadastra pacientes;\n• Médico: busca consultas, vê o relatório diário e consulta prontuários.\n\nEntre com um usuário para ver o que o seu perfil pode fazer.' } },
    { kw: ['arvore', 'indice', 'indices', 'nos lidos', 'altura', 'merge', 'sequencial', 'significa', 'numeros', 'estatistic', 'chaves'],
      ans: () => ({ text: 'Em "Detalhes técnicos da indexação", logo abaixo do título, aparecem o total de consultas e a altura de cada índice em Árvore B (código da consulta, CPF, CRM e Data). Quanto menor a altura, menos leituras de disco numa busca.\n\nNa busca, o sistema compara as páginas de disco lidas com o índice e as lidas numa busca sequencial. Cada inserção, remoção e divisão de nó é registrada no log (aba Log, para o Administrador). O relatório diário ordena os atendimentos por horário com Merge Sort, Quick Sort ou Heap Sort, à sua escolha.' }) },
    { kw: ['lgpd', 'privacid', 'seguranc', 'ficticio', 'dados pessoais', 'sigilo', 'proteg', 'reais$', 'confiavel'],
      ans: () => ({ text: 'Este assistente não guarda suas mensagens e não precisa de dados pessoais: evite digitar CPF ou nomes reais aqui no chat.\n\nOs dados dos pacientes só aparecem para quem entrou no sistema, com acesso controlado por perfil.' }) },
    { kw: ['celular', 'mobile', 'iphone', 'android', 'ios$', 'smartphone', 'telefone', 'tablet', 'cortado'],
      ans: () => ({ text: 'O layout se adapta à tela do celular. Nas telas pequenas, cada consulta aparece como um bloco com todos os dados. Se algo ficar cortado, tente girar o aparelho.' }) },
    { kw: ['erro', 'nao funciona', 'nao consigo', 'nao deixa', 'travou', 'bug', 'problema', 'falha', 'nao abre'],
      ans: () => ({ text: 'Vamos conferir:\n1) Você está na aba certa?\n2) Todos os campos foram preenchidos?\n3) Seu perfil tem acesso a essa função? (pergunte "o que meu perfil pode fazer?")\n\nSe continuar, recarregue a página e tente de novo.' }) },
    { kw: ['obrigad', 'valeu', 'brigad', 'agradec'],
      ans: () => ({ text: 'De nada! Se tiver outra dúvida, é só perguntar.' }) },
    { kw: ['tchau', 'ate logo', 'ate mais', 'flw'],
      ans: () => ({ text: 'Até logo! Quando precisar, é só abrir o assistente de novo.' }) },
    { kw: ['oi$', 'ola$', 'bom dia', 'boa tarde', 'boa noite', 'e ai', 'ajuda', 'ajudar', 'socorro', 'menu', 'inicio'],
      ans: () => ({ text: 'Olá! Posso explicar como buscar e agendar consultas, ver o relatório, entrar e sair do sistema ou o que cada perfil pode fazer. Escolha uma opção abaixo ou digite sua dúvida.' }) }
  ];

  const FALLBACK = { text: 'Não entendi bem. Tente perguntar com outras palavras, por exemplo "como agendar?" ou "como buscar por CPF?", ou escolha uma das opções abaixo.' };
  const SENSIVEL = { text: 'Por segurança, não digite CPF ou outros dados pessoais aqui no chat: ele não precisa deles e não guarda nada. Use os campos da própria tela do sistema.' };

  // norm: deixa o texto em minúsculas e sem acentos/pontuação, para comparar com as palavras-chave.
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // pontos: soma pontos para cada palavra-chave encontrada (frase com espaço vale 2). Termina com $ = palavra exata.
  function pontos(texto, kws) {
    const t = ' ' + texto + ' ';
    let s = 0;
    kws.forEach(k => {
      const exato = k.charAt(k.length - 1) === '$';
      const w = exato ? k.slice(0, -1) : k;
      if (exato ? t.indexOf(' ' + w + ' ') > -1 : t.indexOf(' ' + w) > -1) s += w.indexOf(' ') > -1 ? 2 : 1;
    });
    return s;
  }
  // resolver: escolhe o assunto com mais pontos e devolve a resposta; se nenhum pontuar, devolve o FALLBACK.
  function resolver(texto) {
    const n = norm(texto);
    let melhor = null, max = 0;
    INTENTS.forEach(i => { const p = pontos(n, i.kw); if (p > max) { max = p; melhor = i; } });
    return melhor ? melhor.ans() : FALLBACK;
  }

  // ---------- Interface ----------
  // CHIPS: botões de atalho com perguntas frequentes [texto do botão, pergunta enviada].
  const CHIPS = [
    ['Como buscar uma consulta?', 'como buscar uma consulta'],
    ['Como agendar?', 'como agendar uma consulta'],
    ['Como cancelar ou remarcar?', 'como cancelar ou remarcar uma consulta'],
    ['Como ver o relatório?', 'como ver o relatorio diario'],
    ['O que meu perfil pode fazer?', 'o que meu perfil pode fazer'],
    ['Como entrar?', 'como entrar no sistema'],
    ['Meus dados somem?', 'meus dados somem']
  ];

  // Monta a interface do chat: botão flutuante (fab) e a caixa de conversa (box).
  const fab = document.createElement('button');
  fab.id = 'bot-fab'; fab.type = 'button';
  fab.setAttribute('aria-label', 'Abrir assistente de ajuda');
  fab.setAttribute('aria-expanded', 'false');
  fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 10h6M9 14h4"/></svg>';

  const box = document.createElement('section');
  box.id = 'bot'; box.className = 'hide';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Assistente de ajuda');
  box.innerHTML = '<div class="bot-h"><div><strong>Assistente de ajuda</strong><span>Tire suas dúvidas sobre o sistema</span></div>' +
    '<button type="button" class="bot-x" aria-label="Fechar assistente">&times;</button></div>' +
    '<div id="bot-msgs" role="log" aria-live="polite"></div>' +
    '<div id="bot-chips"></div>' +
    '<form id="bot-form" autocomplete="off"><input id="bot-in" type="text" maxlength="200" placeholder="Digite sua dúvida..." aria-label="Digite sua dúvida">' +
    '<button type="submit" class="bsend">Enviar</button></form>';
  document.body.appendChild(fab);
  document.body.appendChild(box);

  const msgs = $('bot-msgs'), inp = $('bot-in');
  let saudou = false, ultimoUser = null;

  function rolar() { msgs.scrollTop = msgs.scrollHeight; }
  // addMsg: adiciona uma bolha de mensagem (u = usuário, b = assistente).
  function addMsg(texto, cls) {
    const d = document.createElement('div');
    d.className = 'bm ' + cls;
    d.textContent = texto;          // textContent: nunca interpreta HTML digitado
    msgs.appendChild(d); rolar();
    return d;
  }
  // addGo: botão que abre diretamente a aba citada na resposta.
  function addGo(t) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'bgo';
    b.textContent = 'Abrir "' + TABS[t] + '"';
    b.onclick = () => {
      const tb = document.querySelector('.tabs button[data-t="' + t + '"]');
      if (tb) tb.click();
      if (small()) fechar();
    };
    msgs.appendChild(b); rolar();
  }
  function responder(r) { addMsg(r.text, 'b'); if (r.go) addGo(r.go); }

  // enviar: esconde números longos (CPF) antes de exibir e responde após um pequeno atraso.
  function enviar(bruto) {
    const texto = bruto.trim().slice(0, 200);
    if (!texto) return;
    const sensivel = /\d[\d.\-\s]{7,}\d/.test(texto);
    addMsg(texto.replace(/\d[\d.\-\s]{7,}\d/g, '[dado oculto]'), 'u');   // não exibe números longos (ex.: CPF)
    const dig = addMsg('Digitando…', 'b t');
    setTimeout(() => { dig.remove(); responder(sensivel ? SENSIVEL : resolver(texto)); }, 350);
  }

  // saudacao: primeira mensagem, personalizada com o nome e o perfil de quem está logado.
  function saudacao() {
    ultimoUser = window.usuarioAtual || null; saudou = true;
    const u = user();
    addMsg(u
      ? 'Olá, ' + u.nome + '! Sou o assistente de ajuda. Com o perfil ' + NOME_PAPEL[u.papel] + ', você pode usar: ' + lista(PERMISSOES[u.papel].map(k => TABS[k])) + '.\n\nToque numa opção abaixo ou digite sua dúvida.'
      : 'Olá! Sou o assistente de ajuda do sistema. Posso explicar como entrar e como usar cada tela.\n\nToque numa opção abaixo ou digite sua dúvida.', 'b');
  }

  function abrir() {
    box.classList.remove('hide');
    fab.setAttribute('aria-expanded', 'true');
    if (!saudou || ultimoUser !== (window.usuarioAtual || null)) saudacao();
    if (!small()) inp.focus();
  }
  function fechar() {
    box.classList.add('hide');
    fab.setAttribute('aria-expanded', 'false');
    fab.focus();
  }

  CHIPS.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'bchip'; b.textContent = c[0];
    b.onclick = () => enviar(c[1]);
    $('bot-chips').appendChild(b);
  });

  fab.onclick = () => (box.classList.contains('hide') ? abrir() : fechar());
  box.querySelector('.bot-x').onclick = fechar;
  $('bot-form').addEventListener('submit', e => { e.preventDefault(); enviar(inp.value); inp.value = ''; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.classList.contains('hide')) fechar(); });
})();
