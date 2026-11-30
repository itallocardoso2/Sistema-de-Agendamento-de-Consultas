# Sistema de Agendamento de Consultas Médicas — Indexação com Árvore B

Projeto da Faculdade Anhanguera (Unidade Turu) — 4ª entrega. Uma rede hospitalar guarda milhões de agendamentos em disco e precisa
buscar por **CPF do paciente**, **CRM do médico** ou **data**, lendo o mínimo possível de páginas do disco.

## O que foi implementado
- **Árvore B em arquivo** (`js/btree.js`): cada nó ocupa uma página de 4096 bytes. O grau mínimo `t` é
  calculado a partir do tamanho da página (145 chaves por nó, `t = 73`, até 146 filhos), para a árvore
  ficar baixa (altura 2 com 4000 consultas).
- **Inserção e remoção na Árvore B** (remoção com empréstimo de chave dos irmãos e fusão de nós, mantendo a árvore
  balanceada). Conferido com testes automáticos: depois de milhares de inserções e remoções aleatórias todas as
  propriedades da árvore continuam valendo.
- **Índice primário** (código da consulta) e **índices secundários** (CPF, CRM e data). Chaves repetidas
  são tratadas com chave composta (valor + código) e busca por faixa.
- **Busca por data ou por período** (intervalo de datas na Árvore B), por CPF, CRM e nº da consulta.
- **Arquivo de dados** com registros de tamanho fixo (42 por página); cada consulta guarda situação e unidade de atendimento.
- **Cadastros** de pacientes (CPF como chave primária) e de médicos (índice por CRM), com edição e inativação.
- **Cancelar e remarcar consultas**, atualizando os índices correspondentes. Consulta cancelada sai dos 4 índices e
  fica registrada como cancelada no arquivo de dados; consultas já realizadas não podem ser alteradas.
- **Prontuário** (texto fictício) das consultas já realizadas, só para os perfis Médico e Administrador.
- **Log de operações** (aba Log, administrador): inserções, remoções, divisões (split), fusões e redistribuições de
  nós de cada índice, com contadores e as últimas operações.
- **Persistência**: os arquivos paginados e o log ficam no IndexedDB do navegador, gravados em uma única transação
  (ou grava tudo ou nada).
- **Relatório diário** (`js/ordenacao.js`): ordenação por comparação com **Merge Sort, Quick Sort e Heap Sort**,
  mostrando o número de comparações de cada um.
- Contagem de **páginas lidas** com índice x busca sequencial, e bloqueio de horário duplicado.
- Site com páginas **Início**, **Especialidades** e **Médicos** (públicas) e o sistema (buscar, agendar, relatório, cadastros e log) liberado após o login, por perfil.
- Login por perfil, com permissões por tela e por ação (tabela abaixo) e assistente de ajuda.
- Regras de agendamento: horário de 07:00 às 18:00 (de 30 em 30 minutos), datas a partir de hoje, sem conflito de
  horário para o mesmo médico ou paciente; paciente inativo não agenda; paciente novo é cadastrado automaticamente.

## Perfis e permissões
| Função | Administrador | Atendente | Médico |
|---|:-:|:-:|:-:|
| Buscar consultas | sim | sim | sim |
| Agendar, remarcar e cancelar consultas | sim | sim | não |
| Relatório diário | sim | não | sim |
| Cadastrar pacientes | sim | sim | não |
| Cadastrar médicos | sim | não | não |
| Consultar prontuário | sim | não | sim |
| Ver o log de operações | sim | não | não |

O acesso a dados de saúde segue o princípio da necessidade da LGPD: o prontuário só aparece para Médico e Administrador.
O login é demonstrativo (usuários e senhas no código, verificação no navegador); num sistema real seria feito em servidor.

## Como executar
Não precisa instalar nada. **Extraia o zip** (não abra de dentro dele) e abra `index.html` no navegador, ou publique a pasta no GitHub Pages (Settings → Pages).

O arquivo `Sistema-Agendamento.html` (versão em arquivo único, com CSS e JavaScript embutidos) abre sozinho, sem as pastas.

Usuários de demonstração: `admin / admin123`, `atendente / aten123`, `medico / medico123`.

## Estrutura
```
index.html          página principal
css/estilo.css      estilos
js/btree.js         arquivo paginado + Árvore B (inserção, busca, remoção e log)
js/ordenacao.js     Merge Sort, Quick Sort, Heap Sort
js/dados.js         dados fictícios, arquivo de dados, índices, cadastros, log, IndexedDB
js/app.js           interface do sistema (buscar, agendar, relatório, cancelar/remarcar, cadastros, log)
js/paginas.js       páginas Início, Especialidades e Médicos; navegação e janela de login
js/auth.js          login e permissões
js/assistente.js    assistente de ajuda
```

## Limitações
- Páginas liberadas por fusão de nós não são reaproveitadas (o arquivo de índice não encolhe).
- O prontuário é um texto fictício gerado a partir do número da consulta; não há edição de prontuário.
- Quem tem a permissão de cancelar não consegue cancelar consultas já realizadas (data anterior a hoje).
- Os "arquivos" ficam no armazenamento do navegador, não em uma pasta do computador.
- Todos os dados são fictícios.

## Equipe
Itallo Cardoso Freitas, Danilo da Silva Portela, Paulo Victor Fernandes Coelho Martins e Breno.
