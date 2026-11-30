/* ============================================================
 * Arquivo: js/app.js
 * Sistema de Agendamento de Consultas Médicas (trabalho de faculdade)
 *
 * Interface do sistema (telas Buscar, Agendar, Relatório, Cadastros e Log).
 * Este arquivo só cuida da tela e das regras de entrada (validações, permissões);
 * quem mexe nos arquivos e nos índices é o dados.js, e quem faz a Árvore B é o btree.js.
 * ============================================================ */
/* Interface: busca, agendamento, relatório diário, cadastros e log de operações. */
// ---------- UI ----------
// $ = atalho para getElementById. esc = troca & < > " por entidades HTML (evita injeção de código na tela).
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
// HOJE no formato AAAA-MM-DD (usa o fuso do computador). Serve para decidir se uma consulta já passou.
const _h=new Date(),HOJE=_h.getFullYear()+"-"+String(_h.getMonth()+1).padStart(2,"0")+"-"+String(_h.getDate()).padStart(2,"0");
// fmtD: converte AAAA-MM-DD em DD/MM/AAAA para exibir.
const fmtD=d=>d.split("-").reverse().join("/");
const MAXL=200;   // máximo de consultas desenhadas na tela de uma vez
// Permissões por ação (definidas em auth.js). Quem não está logado não pode nada.
const can=a=>{try{return ACOES[USERS[window.usuarioAtual].papel].indexOf(a)>-1}catch(e){return false}};
// Horário de atendimento: 07:00 às 18:00, de 30 em 30 minutos.
const horaOk=h=>{const[a,b]=h.split(":").map(Number);return!(a<7||a>18||(a===18&&b>0)||b%30)};
const MSGHORA="Escolha um horário entre 07:00 e 18:00, em intervalos de 30 minutos.";
// toast: aviso rápido que some sozinho depois de 4,5 s (erro = vermelho).
function toast(t,erro){let e=$("toast");if(!e){e=document.createElement("div");e.id="toast";e.setAttribute("role","status");document.body.appendChild(e)}
 e.textContent=t;e.className=erro?"err":"";clearTimeout(e._t);e._t=setTimeout(()=>e.className="hide",4500)}

// stats: preenche os 'Detalhes técnicos' (altura de cada índice, t, chaves por nó, etc.).
function stats(){const c=[["Consultas ativas",tPk.n],["Página de disco",PAGE+" B"],["Chaves por nó (máx.)",tPk.mk+" (t="+tPk.t+")"],["Altura · primário",tPk.h],["Altura · CPF",tCpf.h],["Altura · CRM",tCrm.h],["Altura · Data",tData.h],["Pacientes · médicos",tPac.n+" · "+tMed.n],["Armazenamento",PERSIST?"arquivos no IndexedDB":"só memória"]];
 $("stats").innerHTML=c.map(([a,b])=>`<div class="chip">${a}: <b>${b}</b></div>`).join("")}

// Tabela de consultas (usada na busca e no relatório). data-l = rótulo exibido no celular.
// A coluna "Ações" só aparece para quem tem alguma permissão: remarcar/cancelar (consultas de hoje em diante) e prontuário (consultas já realizadas).
function table(rows){const td=(l,v,c)=>`<td data-l="${l}"${c?` class="${c}"`:""}><span class="v">${v}</span></td>`,ac=can("remarcar")||can("cancelar")||can("prontuario"),tot=rows.length;rows=rows.slice(0,MAXL);
 const botoes=c=>{if(c.data<HOJE)return can("prontuario")?`<button class="ac" data-a="pront" data-id="${c.id}">Prontuário</button>`:"—";
  return(can("remarcar")?`<button class="ac" data-a="remarcar" data-id="${c.id}">Remarcar</button>`:"")+(can("cancelar")?`<button class="ac dg" data-a="cancelar" data-id="${c.id}">Cancelar</button>`:"")||"—"};
 return`<div class="tw"><table class="tb"><thead><tr><th>Nº</th><th>Data</th><th>Hora</th><th>Paciente</th><th>Médico</th><th>Especialidade</th><th>Situação</th>${ac?"<th>Ações</th>":""}</tr></thead><tbody>${rows.map(c=>{
 return`<tr>${td("Nº",c.id,"n")}${td("Data",fmtD(c.data))}${td("Hora",c.hora)}${td("Paciente",`<strong>${esc(c.nome)}</strong><small>CPF ${esc(c.cpf)}</small>`)}${td("Médico",`<strong>${esc(c.med)}</strong><small>${esc(c.crm)} · ${esc(c.unid)}</small>`)}${td("Especialidade",esc(c.esp))}${td("Situação",(c.data<HOJE?'<span class="st done">Realizada</span>':'<span class="st">Agendada</span>'))}${ac?td("Ações",botoes(c),"ac"):""}</tr>`}).join("")}</tbody></table></div>`
 +(tot>MAXL?`<p class="note">Mostrando as primeiras ${MAXL} de ${tot} consultas. Refine a busca (por exemplo, um período menor) para ver as demais.</p>`:"")}

// Textos usados na tela de busca (nomes dos índices e dicas de preenchimento).
const NOMEIDX={id:"primário (código)",cpf:"secundário (CPF)",crm:"secundário (CRM)",data:"secundário (Data)"},PH={cpf:"ex.: 123.456.789-00",crm:"ex.: CRM-MA 10100",data:"",id:"ex.: 1"};
// AM: exemplos clicáveis de CPF e CRM, tirados dos dados reais.
let AM={cpf:[],crm:[]};
// ex: ajusta o campo de busca ao tipo escolhido (texto, número ou data) e mostra os exemplos.
function ex(){const by=$("by").value,q=$("q");q.type=by==="data"?"date":by==="id"?"number":"text";q.placeholder=PH[by];q.value="";$("q2").value="";$("q2w").classList.toggle("hide",by!=="data");
 const s=by==="cpf"?AM.cpf:by==="crm"?AM.crm:by==="id"?["1","2"]:["2026-10-15","2026-11-20"];
 $("ex").innerHTML="Exemplos: "+s.map(v=>`<a>${v}</a>`).join("");$("ex").querySelectorAll("a").forEach(a=>a.onclick=()=>{q.value=a.textContent;busca()})}

// Busca pelo índice escolhido e compara páginas de disco lidas: Árvore B x busca sequencial no arquivo de dados.
// Na busca por data, "Até" é opcional: sem ele busca o dia; com ele busca o período (intervalo de datas na Árvore B).
async function busca(){await ready;const by=$("by").value;let v=$("q").value.trim();if(!v){$("bres").innerHTML='<p class="note">Informe um valor para a busca.</p>';return}
 // Escolhe o índice conforme 'Buscar por' e começa a medir o tempo.
 const t0=performance.now(),tr={id:tPk,cpf:tCpf,crm:tCrm,data:tData}[by];let r,per="";
 // Código da consulta: busca exata (find) no índice primário.
 if(by==="id"){const n=parseInt(v.replace(/\D/g,""),10),f=n>0&&n<=0xFFFFFFFF?tr.find(mkKey("",n)):{val:null,v:0};r={vals:f.val===null?[]:[f.val],v:f.v}}
 // Data ou período: busca por faixa no índice de datas (RF04).
 else if(by==="data"){const v2=$("q2").value.trim()||v;if(v2<v){$("bres").innerHTML='<p class="note">A data final não pode ser anterior à data inicial.</p>';return}
  r=faixaDatas(v,v2);if(v2!==v)per=" · período de "+fmtD(v)+" a "+fmtD(v2)}
 // CPF ou CRM: normaliza o texto digitado e faz busca por faixa no índice secundário.
 else{if(by==="cpf"){const d=v.replace(/\D/g,"");if(d.length===11)v=fmtCpf(d)}if(by==="crm"){v=v.toUpperCase();if(/^\d+$/.test(v))v="CRM-MA "+v}r=v.length<=16?faixa(tr,v):{vals:[],v:0}}
 // Lê os registros apontados pelo índice e mostra a comparação: páginas lidas com a Árvore B x busca sequencial.
 const L=lerRecs(r.vals),seq=DATA.n,ms=(performance.now()-t0).toFixed(2);
 $("bres").innerHTML=`<div class="m"><div><b>${r.v+L.pages}</b><span>páginas lidas com o índice (${r.v} no índice + ${L.pages} nos dados)</span></div><div class="s"><b>${seq}</b><span>páginas lidas numa busca sequencial</span></div></div>
 <div class="path">Índice ${NOMEIDX[by]} · altura ${tr.h} · até ${tr.mk+1} filhos por nó${per} · ${ms} ms</div>
 ${L.rows.length?`<p><b>${L.rows.length}</b> consulta(s) encontrada(s)</p>`+table(L.rows):"<p>Nenhuma consulta encontrada para este valor.</p>"}`}

// Relatório: busca a data no índice, lê os registros e ordena por horário. Roda os 3 algoritmos e compara.
// relatorio: acha as consultas do dia pelo índice de datas, lê os registros e ordena por horário.
async function relatorio(){await ready;const d=$("rdata").value;if(!d){$("rres").innerHTML='<p class="note">Escolha a data do relatório.</p>';return}const sel=$("ralg").value,r=faixa(tData,d),L=lerRecs(r.vals);
 // ALG: os três algoritmos de ordenação (ordenacao.js). cmps guarda quantas comparações cada um fez.
 const ALG={merge:["Merge Sort",mergeSort],quick:["Quick Sort",quickSort],heap:["Heap Sort",heapSort]},cmps={};let rows=[];
 // Roda os três sobre os mesmos dados, contando as comparações; exibe o resultado do algoritmo escolhido.
 for(const k in ALG){let c=0;const o=ALG[k][1](L.rows,(a,b)=>(c++,porHora(a,b)));cmps[k]=c;if(k===sel)rows=o}
 $("rres").innerHTML=`<p class="note">${rows.length} atendimentos em ${fmtD(d)} · localizados com ${r.v} nós do índice e ${L.pages} páginas de dados · ordenados por horário com <b>${ALG[sel][0]}</b>.</p>
 <p class="note">Comparações realizadas: ${Object.keys(ALG).map(k=>ALG[k][0]+" "+cmps[k]).join(" · ")}</p>`+(rows.length?table(rows):"")}

// Agendar = validar, recusar conflito de horário, gravar no arquivo de dados e inserir nos 4 índices.
// Se o CPF ainda não tem cadastro, o paciente é cadastrado automaticamente (RF01).
// agendar: valida, recusa conflito de horário, grava a consulta e insere nos 4 índices (addC).
async function agendar(){await ready;const d=$("acpf").value.replace(/\D/g,""),nome=$("anome").value.trim(),data=$("adata").value,hora=$("ahora").value,msg=$("amsg"),erro=t=>{msg.style.color="var(--err)";msg.textContent=t};
 // Validações de preenchimento (CPF com 11 dígitos, nome, data e hora).
 if(d.length!==11||!nome||!data||!hora){msg.style.color="var(--mut)";msg.textContent="Preencha CPF (11 dígitos), nome, data e hora.";return}
 // Regra: não agenda em data que já passou.
 if(data<HOJE)return erro("Não é possível agendar em uma data que já passou.");
 // Regra: horário de 07:00 a 18:00, de 30 em 30 minutos.
 if(!horaOk(hora))return erro(MSGHORA);
 // Médico escolhido (precisa estar ativo).
 const m=MED[$("acrm").value];if(!m)return erro("Escolha um médico ativo.");
 // Procura o paciente já cadastrado; paciente inativo não pode agendar.
 const cpf=fmtCpf(d);let p=PAC[cpf],extra="";
 if(p&&p.st)return erro("Paciente inativo. Reative o cadastro na aba Cadastros antes de agendar.");
 // Regra: o médico e o paciente não podem ter outra consulta no mesmo dia e hora.
 const err=conflito(cpf,m.crm,data,hora);if(err)return erro(err);
 // Paciente novo é cadastrado automaticamente (RF01).
 if(!p){p=addPac(cpf,nome);extra=" Paciente cadastrado automaticamente."}else if(p.nome!==nome)extra=" Paciente já cadastrado como "+p.nome+".";
 // Grava a consulta (addC), salva no IndexedDB e atualiza as telas.
 const un=+$("aun").value,id=addC(cpf,p.nome,m,data,hora,un);await salvar();stats();pintarLog();
 msg.style.color="var(--ok)";msg.textContent=`Consulta nº ${id} agendada com sucesso: ${fmtD(data)} às ${hora}, com ${m.nome} (${UNID[un]}).${extra}`}

// ---------- Cancelar, remarcar e prontuário (ações na tabela de consultas) ----------
// overlay/fecharOv: abrem e fecham a janela sobreposta (prontuário e remarcação).
function overlay(h){$("ovb").innerHTML=h;$("ov").classList.remove("hide")}
function fecharOv(){$("ov").classList.add("hide");$("ovb").innerHTML=""}
// refazer: repete a busca ou o relatório aberto, para a tabela refletir a mudança feita.
function refazer(){if(!$("b").classList.contains("hide"))busca();else if(!$("r").classList.contains("hide"))relatorio()}
// acao: trata os botões da tabela. a = 'pront' (prontuário), 'cancelar' ou 'remarcar'; id = código da consulta.
async function acao(a,id){await ready;const r=getC(id);if(!r||r.st){toast("Consulta não encontrada ou já cancelada.",1);refazer();return}
 // Prontuário: só para consultas já realizadas e só para quem tem permissão (LGPD: dado de saúde).
 if(a==="pront"){if(!can("prontuario")||r.data>=HOJE)return;const t=prontuario(r);
  overlay(`<h2 class="ct">Prontuário · consulta nº ${r.id}</h2><dl class="pront"><dt>Paciente</dt><dd>${esc(r.nome)} · CPF ${esc(r.cpf)}</dd><dt>Atendimento</dt><dd>${fmtD(r.data)} às ${r.hora} · ${esc(r.med)} (${esc(r.esp)}) · ${esc(r.unid)}</dd>
  <dt>Queixa principal</dt><dd>${esc(t.queixa)}</dd><dt>Avaliação</dt><dd>${esc(t.diag)}</dd><dt>Conduta</dt><dd>${esc(t.conduta)}</dd><dt>Retorno</dt><dd>em ${t.retorno} dias, se necessário</dd></dl>
  <p class="note">Texto fictício, gerado a partir do número da consulta, apenas para demonstração. Dados de saúde são sensíveis (LGPD): o acesso é restrito aos perfis Médico e Administrador.</p>
  <div class="actions"><button class="go big" id="ovno">Fechar</button></div>`);$("ovno").onclick=fecharOv;return}
 // Cancelar e remarcar só valem de hoje em diante.
 if(r.data<HOJE){toast("Consultas já realizadas não podem ser canceladas nem remarcadas.",1);return}
 // Cancelar: confirma, remove a consulta dos 4 índices (cancelarC) e salva.
 if(a==="cancelar"){if(!can("cancelar"))return;if(!confirm(`Cancelar a consulta nº ${r.id} de ${r.nome}, em ${fmtD(r.data)} às ${r.hora}?`))return;
  cancelarC(id);await salvar();stats();pintarLog();toast(`Consulta nº ${id} cancelada e removida dos índices.`);refazer();return}
 // Remarcar: abre a janela com nova data e hora; só o índice de data muda (remarcarC).
 if(a==="remarcar"){if(!can("remarcar"))return;
  overlay(`<h2 class="ct">Remarcar consulta nº ${r.id}</h2><p>${esc(r.nome)} · ${esc(r.med)}<br>Atual: ${fmtD(r.data)} às ${r.hora}</p>
  <div class="grid"><label>Nova data<input id="rmd" type="date" min="${HOJE}" value="${r.data}"></label><label>Nova hora<input id="rmh" type="time" step="1800" min="07:00" max="18:00" value="${r.hora}"></label></div>
  <div class="actions"><button class="go big" id="rmok">Confirmar</button><button class="go big alt" id="rmno">Voltar</button><div class="msg" id="rmmsg"></div></div>`);
  $("rmno").onclick=fecharOv;
  // Confirmar a remarcação: valida data, hora e conflito antes de gravar.
  $("rmok").onclick=async()=>{const d=$("rmd").value,h=$("rmh").value,m=$("rmmsg"),e=t=>{m.style.color="var(--err)";m.textContent=t};
   if(!d||!h)return e("Informe a nova data e a nova hora.");if(d<HOJE)return e("Não é possível remarcar para uma data que já passou.");if(!horaOk(h))return e(MSGHORA);
   if(d===r.data&&h===r.hora)return e("Escolha uma data ou hora diferente da atual.");
   // O último parâmetro (r.id) faz a própria consulta não contar como conflito.
   const c=conflito(r.cpf,r.crm,d,h,r.id);if(c)return e(c);
   // Tudo certo: grava a nova data/hora, salva e atualiza a tela.
   remarcarC(id,d,h);await salvar();stats();pintarLog();fecharOv();toast(`Consulta nº ${id} remarcada para ${fmtD(d)} às ${h}.`);refazer()}}}
// Um único listener de clique em cada área de resultado (delegação de eventos): vale para os botões criados depois.
["bres","rres"].forEach(i=>$(i).addEventListener("click",e=>{const b=e.target.closest("button[data-a]");if(b)acao(b.dataset.a,+b.dataset.id)}));
// Clicar fora da janela ou apertar Esc fecha.
$("ov").addEventListener("click",e=>{if(e.target===$("ov"))fecharOv()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("ov").classList.contains("hide"))fecharOv()});

// Prontuário fictício (RF06): texto padronizado por especialidade, escolhido pelo número da consulta.
const PRT={"Clínico Geral":[["Febre e dor de garganta há 3 dias","Faringite viral","Repouso, hidratação e analgésico se necessário"],["Cansaço e dores no corpo","Síndrome gripal","Hidratação, repouso e acompanhamento dos sintomas"],["Avaliação de rotina","Exame físico sem alterações","Manter hábitos saudáveis e retornar se houver sintomas"]],
"Cardiologia":[["Palpitações ocasionais","Extrassístoles benignas ao exame","Reduzir cafeína e repetir eletrocardiograma no retorno"],["Dor no peito ao esforço leve","Investigação de dor torácica","Solicitar teste ergométrico"],["Controle de pressão arterial","Hipertensão em acompanhamento","Manter a medicação prescrita e dieta com pouco sal"]],
"Pediatria":[["Tosse e coriza","Resfriado comum","Lavagem nasal e observação"],["Consulta de rotina do lactente","Crescimento adequado para a idade","Manter o esquema vacinal em dia"],["Dor de ouvido","Suspeita de otite média aguda","Analgesia e reavaliação em 48 horas"]],
"Ortopedia":[["Dor no joelho ao caminhar","Tendinite patelar","Fisioterapia e gelo local"],["Dor lombar após esforço","Lombalgia mecânica","Analgesia e alongamentos orientados"],["Torção de tornozelo","Entorse leve","Imobilização leve e repouso relativo"]],
"Dermatologia":[["Manchas avermelhadas na pele","Dermatite de contato","Evitar o agente causador e usar o creme prescrito"],["Acne persistente","Acne vulgar moderada","Tratamento tópico e proteção solar"],["Coceira no couro cabeludo","Dermatite seborreica","Xampu medicamentoso por 4 semanas"]],
"Ginecologia":[["Consulta de rotina","Exame sem alterações","Manter o acompanhamento anual"],["Cólicas intensas","Dismenorreia primária","Analgesia e acompanhamento do ciclo"],["Atraso menstrual","Investigação inicial","Solicitar exames laboratoriais"]],
"Neurologia":[["Dores de cabeça frequentes","Cefaleia tensional","Orientações de sono e hidratação; diário das crises"],["Formigamento nas mãos","Investigação de neuropatia","Solicitar exames laboratoriais"],["Tontura ao levantar","Hipotensão postural","Aumentar a hidratação e levantar devagar"]],
"Oftalmologia":[["Visão embaçada de longe","Miopia","Prescrição de óculos"],["Olho vermelho e coceira","Conjuntivite alérgica","Colírio lubrificante e compressas frias"],["Cansaço visual no computador","Astenopia","Pausas a cada 20 minutos e lágrima artificial"]]};
// prontuario: escolhe um texto fictício pela especialidade e pelo número da consulta (não é gravado em lugar nenhum).
function prontuario(r){const T=PRT[r.esp]||PRT["Clínico Geral"],t=T[r.id%T.length];return{queixa:t[0],diag:t[1],conduta:t[2],retorno:[7,15,30,60][r.id%4]}}

// ---------- Cadastros: pacientes (RF01) e médicos (RF02) ----------
// montarMedicos: preenche a lista de médicos ATIVOS da tela de agendamento.
function montarMedicos(){const a=meds.filter(m=>!m.st);$("acrm").innerHTML=a.map(m=>`<option value="${esc(m.crm)}">${esc(m.nome)} — ${esc(m.esp)} (${esc(m.crm)})</option>`).join("")}
// pm: mensagem da tela de pacientes (verde = ok, vermelho = erro).
const pm=(t,erro)=>{const e=$("pmsg");e.style.color=erro?"var(--err)":"var(--ok)";e.textContent=t};
// pStatus: mostra o botão Inativar/Reativar conforme a situação do paciente.
function pStatus(p){$("pstat").classList.toggle("hide",!p);if(p)$("pstat").textContent=p.st?"Reativar paciente":"Inativar paciente"}
// cpfDig: só os dígitos do CPF digitado.
const cpfDig=()=>$("pcpf").value.replace(/\D/g,"");
// pBusca: busca o paciente pelo CPF usando o índice em Árvore B (tPac).
async function pBusca(){await ready;const d=cpfDig();if(d.length!==11){pStatus(null);return pm("Informe o CPF com 11 dígitos.",1)}
 const p=buscaPac(fmtCpf(d));if(!p){pStatus(null);$("pnome").value="";return pm("Paciente não cadastrado. Preencha o nome e clique em Salvar paciente para cadastrar.",1)}
 $("pnome").value=p.nome;pStatus(p);pm(`Paciente ${p.st?"INATIVO":"ativo"} · localizado pelo índice em Árvore B (${p.v} nó(s) lido(s)).`,p.st)}
// pSalva: cadastra paciente novo ou atualiza o nome de um existente.
async function pSalva(){await ready;const d=cpfDig(),nome=$("pnome").value.trim();if(d.length!==11||nome.length<3)return pm("Informe o CPF (11 dígitos) e o nome do paciente.",1);
 const cpf=fmtCpf(d),p=PAC[cpf];if(p){setPac(cpf,nome,p.st);pm("Cadastro atualizado.")}else{addPac(cpf,nome);pm("Paciente cadastrado.")}
 await salvar();stats();pintarLog();pStatus(PAC[cpf])}
// pToggle: inativa/reativa o paciente (não apaga). Paciente inativo não agenda.
async function pToggle(){await ready;const p=PAC[fmtCpf(cpfDig())];if(!p)return;setPac(p.cpf,p.nome,p.st?0:1);await salvar();pStatus(p);pintarLog();pm(p.st?"Paciente inativado: não é possível agendar novas consultas.":"Paciente reativado.")}
// mm: mensagem da tela de médicos.
const mm=(t,erro)=>{const e=$("mmsg");e.style.color=erro?"var(--err)":"var(--ok)";e.textContent=t};
// listaMed: tabela de médicos com os botões Editar e Inativar/Reativar (só o administrador).
function listaMed(){$("mlista").innerHTML=`<div class="tw"><table class="tb"><thead><tr><th>CRM</th><th>Nome</th><th>Especialidade</th><th>Situação</th><th>Ações</th></tr></thead><tbody>${meds.map(m=>
 `<tr><td data-l="CRM" class="n"><span class="v">${esc(m.crm)}</span></td><td data-l="Nome"><span class="v"><strong>${esc(m.nome)}</strong></span></td><td data-l="Especialidade"><span class="v">${esc(m.esp)}</span></td>
 <td data-l="Situação"><span class="v">${m.st?'<span class="st done">Inativo</span>':'<span class="st">Ativo</span>'}</span></td>
 <td data-l="Ações" class="ac"><span class="v"><button class="ac" data-m="edit" data-crm="${esc(m.crm)}">Editar</button><button class="ac${m.st?"":" dg"}" data-m="st" data-crm="${esc(m.crm)}">${m.st?"Reativar":"Inativar"}</button></span></td></tr>`).join("")}</tbody></table></div>`}
// mSalva: valida o CRM (formato CRM-UF número) e cadastra ou atualiza o médico.
async function mSalva(){await ready;let crm=$("mcrm").value.trim().toUpperCase(),nome=$("mnome").value.trim(),esp=$("mesp").value;if(/^\d+$/.test(crm))crm="CRM-MA "+crm;
 if(!/^CRM-[A-Z]{2} \d{3,6}$/.test(crm)||nome.length<3)return mm("Informe o CRM (ex.: CRM-MA 10100) e o nome do médico.",1);
 const m=MED[crm];if(m){setMed(crm,nome,esp,m.st);mm("Cadastro do médico atualizado.")}else{addMed(crm,nome,esp);mm("Médico cadastrado.")}
 await salvar();montarMedicos();listaMed();stats();pintarLog();if(window.montarPublico)montarPublico()}
// Cliques nos botões da lista de médicos: Editar (preenche o formulário) ou Inativar/Reativar.
$("mlista").addEventListener("click",async e=>{const b=e.target.closest("button[data-m]");if(!b||!can("medicos"))return;const m=MED[b.dataset.crm];if(!m)return;
 if(b.dataset.m==="edit"){$("mcrm").value=m.crm;$("mnome").value=m.nome;$("mesp").value=m.esp;mm("Edite os dados e clique em Salvar médico.");$("mnome").focus();return}
 setMed(m.crm,m.nome,m.esp,m.st?0:1);await salvar();montarMedicos();listaMed();pintarLog();if(window.montarPublico)montarPublico();mm(m.st?"Médico inativado: não aparece mais para novos agendamentos.":"Médico reativado.")});
// pintarCad: mostra a área de médicos só para quem tem a permissão 'medicos'.
function pintarCad(){$("medbox").classList.toggle("hide",!can("medicos"));if(can("medicos"))listaMed()}

// ---------- Log de operações da Árvore B (RF09) ----------
const NOMEIDXLOG={pk:"Primário (código)",cpf:"Secundário (CPF)",crm:"Secundário (CRM)",data:"Secundário (Data)",pac:"Pacientes (CPF)",med:"Médicos (CRM)"};
// pintarLog: desenha os contadores por índice e as últimas 100 operações. Só desenha se a aba Log está aberta.
function pintarLog(){if(!$("lres")||$("l").classList.contains("hide"))return;const ks=Object.keys(NOMEIDXLOG).filter(k=>LOG.c[k]);
 const hh=t=>new Date(t).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"});
 $("lres").innerHTML=`<p class="note">Contadores desde a criação dos arquivos (inclui a carga inicial) e as últimas ${LOG.itens.length} operações registradas. Na carga inicial só as divisões de nós são detalhadas.</p>
 <div class="tw"><table class="tb"><thead><tr><th>Índice</th><th>Inserções</th><th>Remoções</th><th>Divisões (split)</th><th>Fusões</th><th>Redistribuições</th></tr></thead><tbody>${ks.map(k=>{const c=LOG.c[k];
  return`<tr><td data-l="Índice"><span class="v"><strong>${NOMEIDXLOG[k]}</strong></span></td><td data-l="Inserções" class="n"><span class="v">${c.ins}</span></td><td data-l="Remoções" class="n"><span class="v">${c.rem}</span></td><td data-l="Divisões" class="n"><span class="v">${c.div}</span></td><td data-l="Fusões" class="n"><span class="v">${c.fus}</span></td><td data-l="Redistrib." class="n"><span class="v">${c.red}</span></td></tr>`}).join("")}</tbody></table></div>
 <h3 class="sub3">Últimas operações</h3>
 <div class="tw"><table class="tb"><thead><tr><th>Quando</th><th>Índice</th><th>Operação</th><th>Detalhe</th></tr></thead><tbody>${LOG.itens.slice(-100).reverse().map(i=>
  `<tr><td data-l="Quando" class="n"><span class="v">${hh(i.t)}</span></td><td data-l="Índice"><span class="v">${NOMEIDXLOG[i.idx]||esc(i.idx)}</span></td><td data-l="Operação"><span class="v"><strong>${esc(i.op)}</strong></span></td><td data-l="Detalhe"><span class="v">${esc(i.det)}</span></td></tr>`).join("")}</tbody></table></div>`}

// ---------- Eventos ----------
// Troca de aba: marca o botão ativo e mostra só a seção correspondente.
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tabs button").forEach(x=>x.classList.toggle("on",x===b));
 ["b","a","r","c","l"].forEach(s=>$(s).classList.toggle("hide",s!==b.dataset.t));if(b.dataset.t==="c")pintarCad();if(b.dataset.t==="l")pintarLog()});
// Ligação dos botões e campos às funções acima.
$("by").onchange=ex;$("bgo").onclick=busca;$("q").onkeydown=$("q2").onkeydown=e=>{if(e.key==="Enter")busca()};$("ago").onclick=agendar;$("rgo").onclick=relatorio;
$("pbusca").onclick=pBusca;$("psalva").onclick=pSalva;$("pstat").onclick=pToggle;$("msalva").onclick=mSalva;
$("acpf").oninput=()=>{const d=$("acpf").value.replace(/\D/g,"");if(d.length===11&&PAC[fmtCpf(d)]){const p=PAC[fmtCpf(d)];$("anome").value=p.nome}};   // preenche o nome de quem já é cadastrado
// Restaurar dados iniciais (só administrador): apaga o IndexedDB e recarrega a página.
$("reset").onclick=async()=>{try{await idbRun("readwrite",st=>st.clear())}catch(e){}location.reload()};
// Preenche as listas de unidades e de especialidades.
$("aun").innerHTML=UNID.map((u,i)=>`<option value="${i}">${u}</option>`).join("");$("mesp").innerHTML=ESP.map(e=>`<option>${e}</option>`).join("");
// Data padrão do agendamento e do relatório = hoje; no agendamento, o mínimo também é hoje.
$("adata").value=$("adata").min=HOJE;$("rdata").value=HOJE;
// Quando os dados estão prontos: monta os exemplos de busca, a lista de médicos e as estatísticas.
ready.then(()=>{const r=lerRecs([0,1]).rows;AM={cpf:[r[0].cpf,r[1].cpf],crm:[meds[0].crm,meds[5].crm]};montarMedicos();stats();ex()});
