/* ============================================================
 * Arquivo: js/dados.js
 * Sistema de Agendamento de Consultas Médicas (trabalho de faculdade)
 *
 * Camada de dados. Liga a Árvore B (btree.js) às regras do sistema:
 * - gera os dados fictícios (pacientes, médicos e 4000 consultas);
 * - grava consultas, pacientes e médicos em registros de tamanho fixo;
 * - mantém 6 índices em Árvore B (primário, CPF, CRM, data, pacientes e médicos);
 * - agenda, cancela e remarca consultas atualizando todos os índices;
 * - registra o log de operações (RF09);
 * - salva e carrega tudo do IndexedDB do navegador.
 * ============================================================ */
/* Dados fictícios, arquivos de dados, índices em Árvore B, cadastros, log de operações e persistência no IndexedDB. */
// ---------- Dados fictícios ----------
// Gerador pseudoaleatório com semente fixa: os mesmos dados a cada carregamento.
// rnd(): gerador pseudoaleatório (mulberry32). A semente fixa (42) faz os dados serem sempre os mesmos.
let seed=42;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
// R(n): número inteiro aleatório de 0 até n-1.
const R=n=>Math.floor(rnd()*n);
// Listas usadas para inventar nomes, especialidades e unidades. Todos os dados são fictícios (LGPD).
const FN=["Ana","Bruno","Carla","Diego","Elisa","Fábio","Gabriela","Hugo","Isabela","João","Karina","Lucas","Marina","Nelson","Olívia","Paulo","Rafaela","Sérgio","Talita","Vitor"];
const LN=["Silva","Souza","Costa","Pereira","Lima","Ferreira","Ribeiro","Alves","Rocha","Martins","Barros","Cardoso","Moura","Teixeira"];
const ESP=["Clínico Geral","Cardiologia","Pediatria","Ortopedia","Dermatologia","Ginecologia","Neurologia","Oftalmologia"];
const UNID=["Unidade Turu","Unidade Centro","Unidade Cohama"];   // unidades de atendimento (RF03)
// Formata 11 dígitos como 000.000.000-00.
const fmtCpf=d=>d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,"$1.$2.$3-$4");
// Cria 800 pacientes e 40 médicos fictícios (CRM de 10100 em diante, de 7 em 7).
const SEED_PAC=[],SEED_MED=[];
for(let i=0;i<800;i++){let d="";for(let k=0;k<11;k++)d+=R(10);SEED_PAC.push({cpf:fmtCpf(d),nome:FN[R(20)]+" "+LN[R(14)]+" "+LN[R(14)]})}
for(let i=0;i<40;i++)SEED_MED.push({crm:"CRM-MA "+(10100+i*7),nome:"Dr(a). "+FN[R(20)]+" "+LN[R(14)],esp:ESP[i%8]});
// Caches em memória dos cadastros (a fonte de verdade são os arquivos paginados + índices em Árvore B).
const PAC={},MED={},meds=[];

// ---------- Arquivos de dados + índices em Árvore B ----------
// dados  : consultas, registros de tamanho fixo (96 B), 42 por página, na ordem de criação (posição = código-1).
//          Cada registro guarda também a situação (0 = ativa, 1 = cancelada) e a unidade de atendimento.
// pk     : índice PRIMÁRIO  — código da consulta -> posição do registro.
// cpf, crm, data : índices SECUNDÁRIOS — (valor, código) -> posição do registro.
// pacd+pac : cadastro de pacientes (CPF é a chave primária, RF01).   medd+med : cadastro de médicos (índice por CRM, RF02).
// Variáveis globais: DATA/PACD/MEDD = arquivos de dados; tPk/tCpf/tCrm/tData/tPac/tMed = índices (Árvores B).
// PERSIST = os dados estão salvos no IndexedDB?  LOGDET = registrar todas as operações (não só divisões)?  LOG = contadores e itens do log.
let DATA,PACD,MEDD,tPk,tCpf,tCrm,tData,tPac,tMed,PERSIST=false,LOGDET=false,LOG={c:{},itens:[]};
// putStr: grava um texto em 'len' bytes fixos (corta se for maior, completa com zeros se for menor).
const putStr=(d,o,len,s)=>{let e=enc.encode(s);while(e.length>len){s=s.slice(0,-1);e=enc.encode(s)}for(let i=0;i<len;i++)d.setUint8(o+i,i<e.length?e[i]:0)};
// getStr: lê de volta o texto gravado, parando no primeiro byte zero.
const getStr=(d,o,len)=>{let n=0;while(n<len&&d.getUint8(o+n))n++;return dec.decode(new Uint8Array(d.buffer,d.byteOffset+o,n))};
// Registro de consulta: id(4) cpf(14) nome(40) crm(16) data(10) hora(5) situação(1) unidade(1)
// wrRec: grava a consulta no 'slot' (posição = código - 1). Página = slot / 42; posição na página = slot % 42.
function wrRec(slot,r){const p=Math.floor(slot/RPP);while(DATA.n<=p)DATA.alloc();const d=DATA.wr(p),o=(slot%RPP)*RECSZ;
 d.setUint32(o,r.id);putStr(d,o+4,14,r.cpf);putStr(d,o+18,40,r.nome);putStr(d,o+58,16,r.crm);putStr(d,o+74,10,r.data);putStr(d,o+84,5,r.hora);
 d.setUint8(o+89,r.st||0);d.setUint8(o+90,r.un||0)}
// rdRec: lê o registro de um slot e completa com dados do cadastro (nome do médico, especialidade, unidade).
function rdRec(d,slot){const o=(slot%RPP)*RECSZ,r={id:d.getUint32(o),cpf:getStr(d,o+4,14),nome:getStr(d,o+18,40),crm:getStr(d,o+58,16),data:getStr(d,o+74,10),hora:getStr(d,o+84,5),st:d.getUint8(o+89),un:d.getUint8(o+90)};
 const m=MED[r.crm]||{},p=PAC[r.cpf];r.med=m.nome||"?";r.esp=m.esp||"?";if(p)r.nome=p.nome;r.unid=UNID[r.un]||UNID[0];return r}
// Lê vários registros lendo cada página de dados uma única vez.
// lerRecs: lê vários registros contando cada página de dados uma única vez (é o 'páginas lidas' da busca).
function lerRecs(slots){const pg=new Set(),rows=slots.map(s=>{const p=Math.floor(s/RPP);pg.add(p);return rdRec(DATA.view(p),s)});DATA.reads+=pg.size;return{rows,pages:pg.size}}
// Lê uma consulta pelo código (usado em cancelar/remarcar).
// getC: acesso direto a uma consulta pelo código, sem usar índice (a posição é calculada).
function getC(id){const slot=id-1;if(!(id>=1)||slot>=DATA.n*RPP)return null;const r=rdRec(DATA.rd(Math.floor(slot/RPP)),slot);return r.id===id?r:null}

// Agendar = gravar o registro no arquivo de dados e inserir nos 4 índices.
function addC(cpf,nome,m,data,hora,un){const id=tPk.seq+1;tPk.seq=id;const slot=id-1;wrRec(slot,{id,cpf,nome,crm:m.crm,data,hora,st:0,un:un==null?id%3:un});
 tPk.insert(mkKey("",id),slot);tCpf.insert(mkKey(cpf,id),slot);tCrm.insert(mkKey(m.crm,id),slot);tData.insert(mkKey(data,id),slot);return id}
// Cancelar = remover a consulta dos 4 índices e marcá-la como cancelada no arquivo de dados (histórico).
function cancelarC(id){const r=getC(id);if(!r||r.st)return false;
 tPk.remove(mkKey("",id));tCpf.remove(mkKey(r.cpf,id));tCrm.remove(mkKey(r.crm,id));tData.remove(mkKey(r.data,id));
 r.st=1;wrRec(id-1,r);return true}
// Remarcar = mudar data e hora: só o índice de data muda (paciente e médico continuam os mesmos).
function remarcarC(id,data,hora){const r=getC(id);if(!r||r.st)return false;
 tData.remove(mkKey(r.data,id));r.data=data;r.hora=hora;wrRec(id-1,r);tData.insert(mkKey(data,id),id-1);return true}

// faixa: todas as chaves com o mesmo valor (do código 0 ao maior código possível). É assim que o índice secundário acha CPF/CRM repetidos.
const faixa=(t,v)=>t.range(mkKey(v,0),mkKey(v,0xFFFFFFFF));
const faixaDatas=(d1,d2)=>tData.range(mkKey(d1,0),mkKey(d2,0xFFFFFFFF));   // intervalo de datas (RF04)
// Impede dois atendimentos no mesmo horário para o mesmo médico ou o mesmo paciente (ign = consulta que está sendo remarcada).
function conflito(cpf,crm,data,hora,ign){const outra=r=>r.id!==ign&&r.data===data&&r.hora===hora;
 if(lerRecs(faixa(tCrm,crm).vals).rows.some(outra))return"Esse médico já tem consulta nesse horário.";
 if(lerRecs(faixa(tCpf,cpf).vals).rows.some(outra))return"Esse paciente já tem consulta nesse horário.";return""}

// ---------- Cadastro de pacientes (RF01) e de médicos (RF02) ----------
// Paciente: cpf(14) nome(40) situação(1).   Médico: crm(16) nome(40) especialidade(20) situação(1).
// Pacientes e médicos também são gravados em arquivos de registros fixos, cada um com seu índice em Árvore B.
function wrPac(slot,p){const pg=Math.floor(slot/RPP);while(PACD.n<=pg)PACD.alloc();const d=PACD.wr(pg),o=(slot%RPP)*RECSZ;putStr(d,o,14,p.cpf);putStr(d,o+14,40,p.nome);d.setUint8(o+54,p.st||0)}
function rdPac(slot){const d=PACD.view(Math.floor(slot/RPP)),o=(slot%RPP)*RECSZ;return{cpf:getStr(d,o,14),nome:getStr(d,o+14,40),st:d.getUint8(o+54),slot}}
function wrMed(slot,m){const pg=Math.floor(slot/RPP);while(MEDD.n<=pg)MEDD.alloc();const d=MEDD.wr(pg),o=(slot%RPP)*RECSZ;putStr(d,o,16,m.crm);putStr(d,o+16,40,m.nome);putStr(d,o+56,20,m.esp);d.setUint8(o+76,m.st||0)}
function rdMed(slot){const d=MEDD.view(Math.floor(slot/RPP)),o=(slot%RPP)*RECSZ;return{crm:getStr(d,o,16),nome:getStr(d,o+16,40),esp:getStr(d,o+56,20),st:d.getUint8(o+76),slot}}
// addPac: cadastra paciente = grava o registro no arquivo e insere o CPF no índice tPac.
function addPac(cpf,nome){const slot=tPac.n,p={cpf,nome,st:0,slot};wrPac(slot,p);tPac.insert(mkKey(cpf,0),slot);PAC[cpf]=p;return p}
// setPac: atualiza nome/situação no arquivo. A chave (CPF) não muda, então o índice não é alterado.
function setPac(cpf,nome,st){const p=PAC[cpf];p.nome=nome;p.st=st;wrPac(p.slot,p)}
// Busca de paciente pelo índice (Árvore B): devolve o cadastro e quantos nós foram lidos.
function buscaPac(cpf){const f=tPac.find(mkKey(cpf,0));return f.val===null?null:Object.assign(rdPac(f.val),{v:f.v})}
function addMed(crm,nome,esp){const slot=tMed.n,m={crm,nome,esp,st:0,slot};wrMed(slot,m);tMed.insert(mkKey(crm,0),slot);MED[crm]=m;meds.push(m);return m}
function setMed(crm,nome,esp,st){const m=MED[crm];m.nome=nome;m.esp=esp;m.st=st;wrMed(m.slot,m)}
// carregarCad: reconstrói as listas em memória (PAC, MED, meds) lendo os arquivos de cadastro.
function carregarCad(){Object.keys(PAC).forEach(k=>delete PAC[k]);Object.keys(MED).forEach(k=>delete MED[k]);meds.length=0;
 for(let s=0;s<tPac.n;s++){const p=rdPac(s);PAC[p.cpf]=p}
 for(let s=0;s<tMed.n;s++){const m=rdMed(s);MED[m.crm]=m;meds.push(m)}}

// ---------- Log de operações da Árvore B (RF09) ----------
// Contadores de cada índice (inserções, remoções, divisões, fusões, redistribuições) e as últimas operações (até 400).
// Durante a carga inicial só as divisões são detalhadas; depois, toda operação feita no sistema entra no log.
const LOGMAX=400,NOMEOP={"inserção":"ins","remoção":"rem","divisão":"div","fusão":"fus","redistribuição":"red"};
// logOp: soma 1 no contador do índice e, se for o caso, guarda a operação na lista (máximo de 400 itens).
function logOp(idx,op,det){const c=LOG.c[idx]||(LOG.c[idx]={ins:0,rem:0,div:0,fus:0,red:0});c[NOMEOP[op]]++;
 if(LOGDET||op==="divisão"){LOG.itens.push({t:Date.now(),idx,op,det});if(LOG.itens.length>LOGMAX)LOG.itens.shift()}}
// ligarLog: registra logOp como callback (on) de cada árvore; a partir daí toda operação cai no log.
function ligarLog(){const T={pk:tPk,cpf:tCpf,crm:tCrm,data:tData,pac:tPac,med:tMed};
 for(const k in T){if(!LOG.c[k])LOG.c[k]={ins:0,rem:0,div:0,fus:0,red:0};T[k].on=(op,det)=>logOp(k,op,det)}}

// ---------- Carga inicial ----------
// gerar: cria 4000 consultas fictícias em datas de out a dez/2026, sem conflito de horário para médico nem paciente.
function gerar(){const oc=new Set();let n=0;
 while(n<4000){const data=new Date(Date.UTC(2026,9,1+R(92))).toISOString().slice(0,10),h=8+R(10),hora=String(h).padStart(2,"0")+":"+(R(2)?"30":"00"),
   p=SEED_PAC[R(800)],m=SEED_MED[R(40)],k1=m.crm+data+hora,k2=p.cpf+data+hora;
  if(oc.has(k1)||oc.has(k2))continue;oc.add(k1);oc.add(k2);addC(p.cpf,p.nome,m,data,hora);n++}}
// novaBase: cria os arquivos e índices vazios (primeira execução ou restauração dos dados).
function novaBase(){DATA=new PagedFile("dados");PACD=new PagedFile("pacd");MEDD=new PagedFile("medd");
 tPk=new BTree(new PagedFile("pk"));tCpf=new BTree(new PagedFile("cpf"));tCrm=new BTree(new PagedFile("crm"));tData=new BTree(new PagedFile("data"));
 tPac=new BTree(new PagedFile("pac"));tMed=new BTree(new PagedFile("med"))}

// ---------- Persistência dos arquivos (IndexedDB) ----------
// NAMES: nome de cada arquivo no IndexedDB. VER: versão do formato; se mudar, a base é regenerada.
const NAMES=["dados","pk","cpf","crm","data","pacd","pac","medd","med"],VER=3;
// idbRun: executa uma operação no IndexedDB (banco 'agenda-btree', tabela 'f') e devolve uma Promise.
const idbRun=(mode,fn)=>new Promise((ok,no)=>{const r=indexedDB.open("agenda-btree",1);r.onupgradeneeded=()=>r.result.createObjectStore("f");r.onerror=()=>no(r.error);
 r.onsuccess=()=>{const tx=r.result.transaction("f",mode),q=fn(tx.objectStore("f"));tx.oncomplete=()=>ok(q&&q.result);tx.onerror=tx.onabort=()=>no(tx.error)}});
// arquivos: lista dos arquivos, na mesma ordem de NAMES.
const arquivos=()=>[DATA,tPk.f,tCpf.f,tCrm.f,tData.f,PACD,tPac.f,MEDD,tMed.f];
// Todos os arquivos e o log são gravados na MESMA transação: ou grava tudo ou nada (integridade, RNF03).
async function salvar(){try{await idbRun("readwrite",st=>{arquivos().forEach((f,i)=>st.put(f.dump(),NAMES[i]));st.put(LOG,"log");st.put(VER,"v")});PERSIST=true}catch(e){PERSIST=false}}
// boot: roda ao abrir a página. Tenta carregar os arquivos salvos; se não houver dados válidos,
// cria a base inicial (médicos, pacientes e 4000 consultas) e salva.
async function boot(){let ok=false;
 // 1) Tenta carregar tudo do IndexedDB (confere versão e tamanho das páginas).
 try{if(await idbRun("readonly",st=>st.get("v"))===VER){const b=[];for(const n of NAMES)b.push(await idbRun("readonly",st=>st.get(n)));
  if(b.every(x=>x&&x.byteLength>0&&x.byteLength%PAGE===0)){DATA=new PagedFile("dados",b[0]);PACD=new PagedFile("pacd",b[5]);MEDD=new PagedFile("medd",b[7]);
   [tPk,tCpf,tCrm,tData,tPac,tMed]=[1,2,3,4,6,8].map(i=>new BTree(new PagedFile(NAMES[i],b[i])));
   const lg=await idbRun("readonly",st=>st.get("log"));if(lg&&lg.c&&lg.itens)LOG=lg;
   carregarCad();ok=tPk.n>0;PERSIST=ok}}}catch(e){}
 // 2) Nada válido salvo: monta a base inicial do zero e grava.
 if(!ok){LOG={c:{},itens:[]};novaBase();ligarLog();Object.keys(PAC).forEach(k=>delete PAC[k]);Object.keys(MED).forEach(k=>delete MED[k]);meds.length=0;
  SEED_MED.forEach(m=>addMed(m.crm,m.nome,m.esp));SEED_PAC.forEach(p=>{if(!PAC[p.cpf])addPac(p.cpf,p.nome)});gerar();LOGDET=true;await salvar()}
 // Dados carregados do IndexedDB: só religa o log.
 else{ligarLog();LOGDET=true}
 // Zera os contadores de acesso para que a tela conte só o que o usuário fizer.
 arquivos().forEach(f=>f.reads=f.writes=0)}
// ready: Promise que termina quando os dados estão prontos. As telas usam 'await ready' antes de qualquer consulta.
const ready=boot();
