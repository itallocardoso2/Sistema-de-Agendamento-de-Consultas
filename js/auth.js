/* ============================================================
 * Arquivo: js/auth.js
 * Sistema de Agendamento de Consultas Médicas (trabalho de faculdade)
 *
 * Login e permissões (RF10 e RF11).
 * ATENÇÃO: é um login de demonstração. As senhas ficam no próprio código e a
 * verificação acontece no navegador. Num sistema real, isso seria feito no servidor,
 * com senha criptografada (hash) e sessão segura.
 * ============================================================ */
// Usuários cadastrados e o que cada tipo pode acessar
const USERS = {
  admin:     { senha: 'admin123',  nome: 'Administrador', papel: 'admin' },
  atendente: { senha: 'aten123',   nome: 'Maria',         papel: 'atendente' },
  medico:    { senha: 'medico123', nome: 'Dr. João',      papel: 'medico' }
};

// Abas: b = Buscar, a = Agendar, r = Relatório diário, c = Cadastros, l = Log de operações
const PERMISSOES = {
  admin:     ['b', 'a', 'r', 'c', 'l'],
  atendente: ['b', 'a', 'c'],
  medico:    ['b', 'r']
};

// Ações dentro das telas (botões da tabela, cadastros). Dados de saúde (prontuário) só para Médico e Administrador.
// ACOES: o que cada perfil pode fazer dentro das telas. O prontuário (dado de saúde) é só do Médico e do Administrador (LGPD).
const ACOES = {
  admin:     ['agendar', 'remarcar', 'cancelar', 'prontuario', 'pacientes', 'medicos'],
  atendente: ['agendar', 'remarcar', 'cancelar', 'pacientes'],
  medico:    ['prontuario']
};

// Nome de cada perfil, para exibir na tela.
const NOME_PAPEL = { admin: 'Administrador', atendente: 'Atendente', medico: 'Médico' };

(function () {
  const $ = id => document.getElementById(id);

  // aplicar: depois do login, mostra só o que o perfil pode usar (abas, botão de restaurar dados) e abre a primeira tela permitida.
  function aplicar(login) {
    window.usuarioAtual = login;   // usado pelo assistente de ajuda
    const u = USERS[login];
    const liberadas = PERMISSOES[u.papel];

    $('login').classList.add('hide');
    $('userbar').classList.remove('hide');
    $('reset').classList.toggle('hide', u.papel !== 'admin');   // só o administrador restaura os dados iniciais
    $('uinfo').textContent = u.nome === NOME_PAPEL[u.papel] ? u.nome : u.nome + ' · ' + NOME_PAPEL[u.papel];

    // esconde as abas que esse tipo de usuário não pode usar
    document.querySelectorAll('.tabs button').forEach(b => {
      if (['b', 'a', 'r', 'c', 'l'].includes(b.dataset.t)) b.classList.toggle('hide', !liberadas.includes(b.dataset.t));
    });
    $('entrar').classList.add('hide');
    $('cta').classList.toggle('hide', !liberadas.includes('a'));
    // abre a página que a pessoa queria (se o perfil permitir) ou a primeira permitida
    const dest = liberadas.includes(window.pendente) ? window.pendente : liberadas[0];
    window.pendente = null;
    document.querySelector('.tabs button[data-t="' + dest + '"]').click();
  }

  // entrar: confere usuário e senha; se estiver certo, guarda a sessão (sessionStorage) e chama aplicar.
  function entrar() {
    const login = $('lu').value.trim().toLowerCase();
    const u = USERS[login];
    if (!u || u.senha !== $('lp').value) {
      $('lerr').textContent = 'Usuário ou senha incorretos.';
      return;
    }
    try{sessionStorage.setItem('usuario', login);}catch(e){}
    $('lerr').textContent = '';
    aplicar(login);
  }

  // Eventos: botão Entrar, tecla Enter na senha e botão Sair.
  $('lgo').addEventListener('click', entrar);
  $('lp').addEventListener('keydown', e => { if (e.key === 'Enter') entrar(); });
  $('logout').addEventListener('click', () => {
    try{sessionStorage.removeItem('usuario');}catch(e){}
    location.reload();
  });

  // se já estava logado nesta aba, entra direto
  let salvo = null; try{salvo = sessionStorage.getItem('usuario');}catch(e){}
  if (salvo && USERS[salvo]) aplicar(salvo);
})();
