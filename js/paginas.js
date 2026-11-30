/* ============================================================
 * Arquivo: js/paginas.js
 * Sistema de Agendamento de Consultas Médicas (trabalho de faculdade)
 *
 * Navegação entre as páginas do site. Páginas públicas: Início, Especialidades e Médicos.
 * Páginas do sistema (só com login): Buscar, Agendar, Relatório, Cadastros e Log.
 * Também controla a janela de login e os números exibidos no Início.
 * ============================================================ */
/* Navegação entre páginas: Início, Especialidades e Médicos (públicas) e o sistema (buscar, agendar, relatório). */
(function () {
  // PUB: ligação entre a letra de cada aba pública e o id da sua seção na página.
  const PUB = { h: 'home', e: 'esp', m: 'med' };
  // clickTab: aciona uma aba como se o usuário tivesse clicado nela.
  const clickTab = t => document.querySelector('.tabs button[data-t="' + t + '"]').click();
  // iniciais: pega as iniciais do nome (sem o 'Dr(a).') para o avatar do médico.
  const iniciais = n => n.replace(/^Dr\(a\)\.\s*/, '').split(' ').slice(0, 2).map(p => p[0]).join('');
  // dmy: AAAA-MM-DD -> DD/MM/AAAA.
  const dmy = d => d.split('-').reverse().join('/');

  // Mostra uma página e esconde as outras
  function mostrar(t) {
    const publica = !!PUB[t];
    $('pub').classList.toggle('hide', !publica);
    $('sys').classList.toggle('hide', publica);
    Object.keys(PUB).forEach(k => $(PUB[k]).classList.toggle('hide', k !== t));
    if (t === 'h') ready.then(preencher);
    window.scrollTo(0, 0);
  }
  // Cada clique numa aba chama 'mostrar', que troca a página visível.
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.t)));

  // Login em janela sobreposta; depois de entrar, abre a página que a pessoa queria
  const abrirLogin = () => { $('login').classList.remove('hide'); $('lu').focus(); };
  const fechar = () => $('login').classList.add('hide');
  // ir: abre a página t. Se ela exige login e a pessoa não entrou, guarda o destino (pendente) e abre o login.
  function ir(t) {
    if (t === 'login') return abrirLogin();
    if (PUB[t]) return clickTab(t);
    if (window.usuarioAtual) { if (PERMISSOES[USERS[window.usuarioAtual].papel].includes(t)) clickTab(t); return; }
    window.pendente = t; abrirLogin();
  }
  // Cliques em elementos com data-esp (cartão de especialidade) ou data-ir (links de navegação).
  document.addEventListener('click', e => {
    const d = e.target.closest('[data-esp]');
    if (d) { e.preventDefault(); $('mf').value = d.dataset.esp; medicos(); return clickTab('m'); }
    const a = e.target.closest('[data-ir]');
    if (a) { e.preventDefault(); ir(a.dataset.ir); }
  });
  // Botão principal do Início e controles da janela de login (fechar com X, clique fora ou Esc).
  $('cta').onclick = () => ir('a');
  $('entrar').onclick = abrirLogin;
  $('lx').onclick = fechar;
  $('login').addEventListener('mousedown', e => { if (e.target === $('login')) fechar(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fechar(); });

  // Especialidades e médicos (a partir do cadastro de médicos, que é lido dos arquivos; só médicos ativos)
  let nomes = [];
  // medicos: lista os médicos ativos, filtrando pela especialidade escolhida.
  function medicos() {
    const f = $('mf').value, l = meds.filter(m => !m.st && (!f || m.esp === f));
    $('med-grid').innerHTML = l.map(m => '<article class="dc"><div class="av">' + esc(iniciais(m.nome)) + '</div><h3>' + esc(m.nome) + '</h3><p class="es">' + esc(m.esp) + '</p><p class="cr">' + esc(m.crm) + '</p></article>').join('');
    $('mc').textContent = l.length + ' profissional(is)';
  }
  // montarPublico: monta a página de Especialidades e o filtro de Médicos a partir do cadastro.
  function montarPublico() {
    const esp = {};
    meds.filter(m => !m.st).forEach(m => (esp[m.esp] = esp[m.esp] || []).push(m));
    nomes = Object.keys(esp).sort();
    $('esp-grid').innerHTML = nomes.map(e => '<a class="dep" href="#" data-esp="' + esc(e) + '"><span class="ico"></span><h3>' + esc(e) + '</h3><p>' + esp[e].length + ' médico(s) · ver profissionais</p></a>').join('');
    const sel = $('mf').value;
    $('mf').innerHTML = '<option value="">Todas as especialidades</option>' + nomes.map(e => '<option>' + esc(e) + '</option>').join('');
    $('mf').value = nomes.indexOf(sel) > -1 ? sel : '';
    medicos();
  }
  window.montarPublico = montarPublico;   // o cadastro de médicos chama esta função depois de alterar a lista
  $('mf').onchange = medicos;
  ready.then(montarPublico);

  // Números da página inicial (vêm dos dados reais do sistema)
  function preencher() {
    // último agendamento ativo: o código maior que ainda não foi cancelado
    let s = tPk.seq - 1, r = lerRecs([s]).rows[0];
    while (r.st && s > 0) r = lerRecs([--s]).rows[0];
    const ativos = meds.filter(m => !m.st).length;
    $('hs-n').textContent = $('s-n').textContent = tPk.n.toLocaleString('pt-BR');
    $('hs-m').textContent = $('s-m').textContent = ativos;
    $('s-e').textContent = nomes.length;
    $('s-h').textContent = Math.max(tPk.h, tCpf.h, tCrm.h, tData.h);
    $('lt-i').textContent = iniciais(r.nome);
    $('lt-n').textContent = r.nome;
    $('lt-d').textContent = 'Consulta nº ' + r.id + ' · ' + dmy(r.data) + ' às ' + r.hora;
    $('lt-m').textContent = r.med + ' · ' + r.esp;
  }
  ready.then(preencher);
  // Clicar na marca (logo) volta ao Início.
  $('brand').onclick = e => { e.preventDefault(); clickTab('h'); };
})();
