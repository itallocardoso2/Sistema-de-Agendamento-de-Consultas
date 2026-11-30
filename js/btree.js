/* ============================================================
 * Arquivo: js/btree.js
 * Sistema de Agendamento de Consultas Médicas (trabalho de faculdade)
 *
 * Este é o arquivo central do trabalho. Ele tem duas partes:
 * 1) PagedFile: simula um arquivo em disco dividido em páginas de 4096 bytes.
 * 2) BTree: Árvore B que guarda seus nós nessas páginas (um nó = uma página).
 * Cada leitura/escrita de página é contada (reads/writes), e é isso que a tela
 * de busca mostra para comparar a Árvore B com uma busca sequencial.
 *
 * Operações da Árvore B: find (busca exata), range (busca por faixa),
 * insert (com divisão de nós), remove (com empréstimo e fusão de nós).
 * Cada operação importante avisa o log (RF09) por meio de this.ev().
 * ============================================================ */
/* Camada de armazenamento (arquivo paginado) e Árvore B em arquivo (inserção, busca, remoção e log de operações). */
// ---------- Armazenamento em arquivo paginado (simula o disco) ----------
// Cada "arquivo" é uma sequência de páginas de PAGE bytes, a menor unidade de leitura/escrita.
// Ler ou gravar uma página = 1 acesso a disco (contado em reads/writes). Os arquivos são
// gravados no IndexedDB do navegador, então sobrevivem ao recarregar a página.
// Constantes de tamanho (em bytes):
// PAGE  = tamanho da página de disco (menor unidade de leitura/escrita)
// KEY   = tamanho de cada chave da árvore (16 bytes de valor + 4 bytes do código)
// HDR   = cabeçalho de cada nó (tipo folha/interno e quantidade de chaves)
// RECSZ = tamanho fixo de um registro de dados (consulta, paciente ou médico)
// RPP   = registros por página = 4096 / 96 = 42
const PAGE=4096,KEY=20,HDR=8,RECSZ=96,RPP=Math.floor(PAGE/RECSZ); // RPP = registros por página de dados
// Conversores texto <-> bytes (UTF-8), usados para gravar strings nos registros.
const enc=new TextEncoder(),dec=new TextDecoder();
// PagedFile: um 'arquivo' em memória organizado em páginas. Faz o papel do disco.
class PagedFile{
 // name = nome do arquivo; buf = conteúdo já existente (ao carregar do IndexedDB).
 // n = quantidade de páginas em uso; reads/writes = contadores de acessos.
 constructor(name,buf){this.name=name;this.buf=buf||new ArrayBuffer(PAGE*8);this.n=buf?buf.byteLength/PAGE:0;this.reads=0;this.writes=0}
 // Reserva uma página nova no fim do arquivo. Se o buffer encheu, ele dobra de tamanho.
 alloc(){if((this.n+1)*PAGE>this.buf.byteLength){const nb=new ArrayBuffer(this.buf.byteLength*2);new Uint8Array(nb).set(new Uint8Array(this.buf));this.buf=nb}return this.n++}
 // Devolve uma 'janela' (DataView) sobre os 4096 bytes da página p, sem contar acesso.
 view(p){return new DataView(this.buf,p*PAGE,PAGE)}
 rd(p){this.reads++;return this.view(p)}   // leitura de página (conta 1 acesso)
 wr(p){this.writes++;return this.view(p)}  // escrita de página (conta 1 acesso)
 // Copia só as páginas usadas; é isso que vai para o IndexedDB ao salvar.
 dump(){return this.buf.slice(0,this.n*PAGE)}
}

// ---------- Árvore B em arquivo ----------
// Cada nó ocupa exatamente UMA página. Layout: [cabeçalho 8 B][chaves][valores][filhos].
// O grau mínimo t NÃO é escolhido à mão: sai do tamanho da página, para encher o bloco de disco.
//   chaves = KEY(20 B) + valor(4 B) por entrada, mais 4 B por ponteiro de filho:
//   maxChaves = floor((4096 - 8 - 4) / 28) = 145  ->  t = 73  ->  até 146 filhos por nó.
// Cada nó guarda de t-1 a 2t-1 chaves (a raiz pode ter menos). A página 0 guarda os metadados.
// A chave é sempre única: (valor do campo preenchido a 16 bytes) + (código da consulta, 4 bytes).
// Assim índices secundários com valores repetidos (CRM, data) funcionam como busca por faixa.
// mkKey(valor, código): monta a chave de 20 bytes = valor preenchido até 16 bytes + código em 4 bytes.
// Como o código é sempre diferente, a chave é única mesmo quando o valor (CPF, CRM, data) se repete.
const mkKey=(s,id)=>s.padEnd(16,"\0")+String.fromCharCode((id>>>24)&255,(id>>>16)&255,(id>>>8)&255,id&255);
// BTree: Árvore B em arquivo. Todos os nós ficam em páginas do PagedFile recebido.
class BTree{
 // Calcula o grau mínimo t a partir do tamanho da página (ver explicação acima).
 // this.root = página da raiz; this.h = altura; this.n = quantidade de chaves; this.mk = máximo de chaves por nó.
 // this.oV e this.oC = posições, dentro da página, da área de valores e da área de filhos.
 // Se o arquivo é novo, cria a página 0 (metadados) e uma raiz vazia; se já existe, lê os metadados e confere o formato.
 constructor(file){this.f=file;this.on=null;this.seq=0;const mk=Math.floor((PAGE-HDR-4)/(KEY+8));this.t=Math.floor((mk+1)/2);this.mk=2*this.t-1;
  this.oV=HDR+this.mk*KEY;this.oC=this.oV+this.mk*4;
  if(file.n===0){file.alloc();this.root=file.alloc();this.h=1;this.n=0;this.st(this.node(this.root,true));this.meta()}
  else{const d=file.view(0);if(d.getUint32(0)!==0x42545245||d.getUint32(20)!==this.t)throw new Error("índice inválido");
   this.root=d.getUint32(8);this.h=d.getUint32(12);this.n=d.getUint32(16);this.seq=d.getUint32(24)}}
 // Grava os metadados na página 0 (raiz, altura, total de chaves, t e último código). Chamado a cada inserção/remoção.
 meta(){const d=this.f.wr(0);d.setUint32(0,0x42545245);d.setUint32(4,PAGE);d.setUint32(8,this.root);d.setUint32(12,this.h);d.setUint32(16,this.n);d.setUint32(20,this.t);d.setUint32(24,this.seq)}   // seq = último código de consulta gerado (não volta atrás quando há remoção)
 // RF09: cada inserção, remoção, divisão (split), fusão e redistribuição chama o callback 'on' (registrado em dados.js).
 // Avisa o log de operações (definido em dados.js), se houver um registrado em this.on.
 ev(op,det){if(this.on)this.on(op,det)}
 // Cria um nó em memória: p = número da página, leaf = é folha?, keys/vals = chaves e valores, ch = filhos.
 node(p,leaf){return{p,leaf,keys:[],vals:[],ch:[]}}
 // ld = lê a página p do arquivo e monta o nó; st = grava o nó de volta na sua página.
 ld(p){const d=this.f.rd(p),n=d.getUint16(2),x=this.node(p,d.getUint8(0)===1);
  for(let i=0;i<n;i++){x.keys.push(String.fromCharCode.apply(null,new Uint8Array(this.f.buf,d.byteOffset+HDR+i*KEY,KEY)));x.vals.push(d.getUint32(this.oV+i*4))}
  if(!x.leaf)for(let i=0;i<=n;i++)x.ch.push(d.getUint32(this.oC+i*4));return x}
 st(x){const d=this.f.wr(x.p),n=x.keys.length;d.setUint8(0,x.leaf?1:0);d.setUint16(2,n);
  for(let i=0;i<n;i++){const k=x.keys[i];for(let j=0;j<KEY;j++)d.setUint8(HDR+i*KEY+j,k.charCodeAt(j));d.setUint32(this.oV+i*4,x.vals[i])}
  if(!x.leaf)for(let i=0;i<=n;i++)d.setUint32(this.oC+i*4,x.ch[i])}
 // Posição da primeira chave >= k (busca binária dentro do nó, já em memória).
 lb(a,k){let l=0,h=a.length;while(l<h){const m=(l+h)>>1;if(a[m]<k)l=m+1;else h=m}return l}
 // Busca exata: desce da raiz até achar a chave. Custo = 1 página por nível (<= altura).
 find(k){let p=this.root,v=0;for(;;){const x=this.ld(p);v++;const i=this.lb(x.keys,k);
  if(i<x.keys.length&&x.keys[i]===k)return{val:x.vals[i],v};if(x.leaf)return{val:null,v};p=x.ch[i]}}
 // Busca por faixa [lo,hi] em ordem (percurso in-order, podando subárvores fora da faixa).
 range(lo,hi){const out=[];let v=0;const go=p=>{const x=this.ld(p);v++;let i=this.lb(x.keys,lo);
  for(;i<x.keys.length;i++){if(!x.leaf&&!go(x.ch[i]))return false;if(x.keys[i]>hi)return false;out.push(x.vals[i])}
  return x.leaf?true:go(x.ch[x.keys.length])};go(this.root);return{vals:out,v}}
 // Divide o filho cheio y = x.ch[i]: a chave do meio sobe para x e y vira dois nós (y e z).
 split(x,i,y){const t=this.t,z=this.node(this.f.alloc(),y.leaf),mk=y.keys[t-1],mv=y.vals[t-1];
  z.keys=y.keys.slice(t);z.vals=y.vals.slice(t);if(!y.leaf){z.ch=y.ch.slice(t);y.ch=y.ch.slice(0,t)}
  y.keys=y.keys.slice(0,t-1);y.vals=y.vals.slice(0,t-1);
  x.keys.splice(i,0,mk);x.vals.splice(i,0,mv);x.ch.splice(i+1,0,z.p);this.st(y);this.st(z);this.st(x);
  this.ev("divisão","página "+y.p+" cheia: dividida em "+y.p+" e "+z.p+" (chave do meio sobe para a página "+x.p+")");return z}
 // Inserção em passada única: nós cheios são divididos na descida, então nunca é preciso subir de volta.
 insert(k,v){let r=this.ld(this.root);
  if(r.keys.length===this.mk){const s=this.node(this.f.alloc(),false);s.ch=[r.p];this.split(s,0,r);this.root=s.p;this.h++;r=s}
  let x=r;for(;;){const i=this.lb(x.keys,k);
   if(x.leaf){x.keys.splice(i,0,k);x.vals.splice(i,0,v);this.st(x);this.ev("inserção","chave "+fmtKey(k)+" na página "+x.p);break}
   let c=this.ld(x.ch[i]);if(c.keys.length===this.mk){const z=this.split(x,i,c);if(k>x.keys[i])c=z}x=c}
  this.n++;this.meta()}
 // ---------- Remoção (cancelar/remarcar consulta) ----------
 // Algoritmo clássico de remoção em Árvore B: antes de descer para um filho, garante que ele tenha pelo menos t chaves
 // (pegando emprestado de um irmão ou fundindo com ele). Assim a remoção também é feita em uma passada só.
 // Páginas liberadas por fusão não são reaproveitadas (o arquivo não encolhe).
 remove(k){const r=this.ld(this.root);const ok=this.del(r,k);
  if(ok){if(r.keys.length===0&&!r.leaf){this.root=r.ch[0];this.h--}this.n--;this.meta();this.ev("remoção","chave "+fmtKey(k)+" removida")}
  return ok}
 // Maior chave da subárvore de x (desce sempre pelo filho da direita). Usado na remoção (antecessor).
 maior(x){while(!x.leaf)x=this.ld(x.ch[x.keys.length]);return{k:x.keys[x.keys.length-1],v:x.vals[x.keys.length-1]}}
 // Menor chave da subárvore de x (desce sempre pelo filho da esquerda). Usado na remoção (sucessor).
 menor(x){while(!x.leaf)x=this.ld(x.ch[0]);return{k:x.keys[0],v:x.vals[0]}}
 // Funde y, a chave separadora x.keys[i] e z (irmão da direita) dentro de y.
 fundir(x,i,y,z){y.keys.push(x.keys[i],...z.keys);y.vals.push(x.vals[i],...z.vals);if(!y.leaf)y.ch.push(...z.ch);
  x.keys.splice(i,1);x.vals.splice(i,1);x.ch.splice(i+1,1);this.st(y);this.st(x);
  this.ev("fusão","páginas "+y.p+" e "+z.p+" fundidas na página "+y.p)}
 // del: remoção recursiva a partir do nó x. Três casos:
 // A) a chave está em x e x é folha -> só remove;
 // B) a chave está em x e x é interno -> troca pelo antecessor/sucessor ou funde os filhos;
 // C) a chave não está em x -> desce para o filho certo, garantindo que ele tenha pelo menos t chaves.
 del(x,k){const t=this.t,i=this.lb(x.keys,k),achou=i<x.keys.length&&x.keys[i]===k;
  // Caso A/B: a chave foi encontrada neste nó.
  if(achou){
   // Caso A: nó folha, basta tirar a chave e gravar a página.
   if(x.leaf){x.keys.splice(i,1);x.vals.splice(i,1);this.st(x);return true}
   // Caso B: nó interno. y = filho da esquerda da chave.
   const y=this.ld(x.ch[i]);
   if(y.keys.length>=t){const p=this.maior(y);x.keys[i]=p.k;x.vals[i]=p.v;this.st(x);return this.del(y,p.k)}   // substitui pelo antecessor
   // Se o filho da esquerda tem poucas chaves, tenta o da direita (z).
   const z=this.ld(x.ch[i+1]);
   if(z.keys.length>=t){const p=this.menor(z);x.keys[i]=p.k;x.vals[i]=p.v;this.st(x);return this.del(z,p.k)}  // ou pelo sucessor
   // Os dois filhos têm o mínimo de chaves: funde y + chave + z e remove dentro do nó fundido.
   this.fundir(x,i,y,z);return this.del(y,k)}
  // Caso C: chegou numa folha sem achar a chave -> ela não existe na árvore.
  if(x.leaf)return false;
  // c = filho por onde a busca vai descer.
  let c=this.ld(x.ch[i]);
  // O filho está com o mínimo de chaves. Antes de descer, ele precisa ganhar uma chave: empréstimo de irmão ou fusão.
  if(c.keys.length<t){
   const e=i>0?this.ld(x.ch[i-1]):null,d=i<x.keys.length?this.ld(x.ch[i+1]):null;
   if(e&&e.keys.length>=t){   // empresta do irmão da esquerda
    c.keys.unshift(x.keys[i-1]);c.vals.unshift(x.vals[i-1]);if(!c.leaf)c.ch.unshift(e.ch.pop());
    x.keys[i-1]=e.keys.pop();x.vals[i-1]=e.vals.pop();this.st(e);this.st(c);this.st(x);
    this.ev("redistribuição","página "+c.p+" recebeu uma chave da página "+e.p)}
   else if(d&&d.keys.length>=t){   // empresta do irmão da direita
    c.keys.push(x.keys[i]);c.vals.push(x.vals[i]);if(!c.leaf)c.ch.push(d.ch.shift());
    x.keys[i]=d.keys.shift();x.vals[i]=d.vals.shift();this.st(d);this.st(c);this.st(x);
    this.ev("redistribuição","página "+c.p+" recebeu uma chave da página "+d.p)}
   // Nenhum irmão tem chave sobrando: funde o filho com o irmão da direita...
   else if(d)this.fundir(x,i,c,d);
   else{this.fundir(x,i-1,e,c);c=e}}
  // Agora o filho tem pelo menos t chaves: continua a remoção dentro dele.
  return this.del(c,k)}
}
// Texto legível de uma chave (valor + código da consulta) para o log.
const fmtKey=k=>{const v=k.slice(0,16).replace(/\0/g,""),id=(k.charCodeAt(16)<<24|k.charCodeAt(17)<<16|k.charCodeAt(18)<<8|k.charCodeAt(19))>>>0;return v+(id?" #"+id:"")}
