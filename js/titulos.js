// Título e subtítulo do topo mudam conforme a aba aberta
(function () {
  const TEXTOS = {
    b: ['Encontre uma consulta', 'Busque pelo CPF do paciente, pelo CRM do médico ou pela data (ou período) da consulta.'],
    a: ['Agende uma nova consulta', 'Preencha os dados do paciente e escolha o médico, a data e o horário.'],
    r: ['Relatório diário', 'Veja os atendimentos de um dia, ordenados por horário.'],
    c: ['Cadastros', 'Cadastre, consulte e inative pacientes e médicos.'],
    l: ['Log de operações', 'Inserções, remoções e divisões de nós da Árvore B, para auditoria.']
  };
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      const t = TEXTOS[b.dataset.t];
      if (!t) return;
      document.getElementById('hero-t').textContent = t[0];
      document.getElementById('hero-s').textContent = t[1];
    });
  });
})();
