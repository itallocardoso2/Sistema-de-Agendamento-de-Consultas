/* ============================================================
 * Arquivo: js/titulos.js
 * Sistema de Agendamento de Consultas Médicas (trabalho de faculdade)
 *
 * Pequeno arquivo que troca o título e o subtítulo da faixa azul conforme a aba aberta.
 * ============================================================ */
// Título e subtítulo do topo mudam conforme a aba aberta
(function () {
  // TEXTOS: [título, subtítulo] de cada aba do sistema, indexado pela letra da aba.
  const TEXTOS = {
    b: ['Encontre uma consulta', 'Busque pelo CPF do paciente, pelo CRM do médico ou pela data (ou período) da consulta.'],
    a: ['Agende uma nova consulta', 'Preencha os dados do paciente e escolha o médico, a data e o horário.'],
    r: ['Relatório diário', 'Veja os atendimentos de um dia, ordenados por horário.'],
    c: ['Cadastros', 'Cadastre, consulte e inative pacientes e médicos.'],
    l: ['Log de operações', 'Inserções, remoções e divisões de nós da Árvore B, para auditoria.']
  };
  // Ao clicar numa aba do sistema, atualiza o título; abas públicas não estão em TEXTOS e são ignoradas.
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      const t = TEXTOS[b.dataset.t];
      if (!t) return;
      document.getElementById('hero-t').textContent = t[0];
      document.getElementById('hero-s').textContent = t[1];
    });
  });
})();
