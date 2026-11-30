/* ============================================================
 * Arquivo: js/ordenacao.js
 * Sistema de Agendamento de Consultas Médicas (trabalho de faculdade)
 *
 * Três algoritmos de ordenação por comparação, usados no relatório diário.
 * Todos recebem um comparador c(a,b) (negativo se a<b, zero se igual, positivo se a>b).
 * O relatório conta quantas vezes o comparador é chamado, para comparar os algoritmos.
 * ============================================================ */
/* Ordenação por comparação: Merge Sort, Quick Sort e Heap Sort (relatório diário). */
// ---------- Ordenação por comparação (relatório diário) ----------
// Os três recebem um comparador cmp(a,b) e devolvem um novo vetor ordenado.
// sw(a,i,j): troca de lugar os elementos i e j do vetor.
const sw=(a,i,j)=>{const t=a[i];a[i]=a[j];a[j]=t};
// Merge Sort: divide ao meio, ordena cada metade e intercala. O(n log n) sempre; estável.
function mergeSort(a,c){if(a.length<2)return a;const m=a.length>>1,l=mergeSort(a.slice(0,m),c),r=mergeSort(a.slice(m),c),o=[];let i=0,j=0;
 // Intercalação: compara o primeiro de cada metade e leva o menor; <=0 mantém a ordem original dos iguais (estável).
 while(i<l.length&&j<r.length)o.push(c(l[i],r[j])<=0?l[i++]:r[j++]);return o.concat(l.slice(i),r.slice(j))}
// Quick Sort: pivô = mediana de três, partição de Hoare; recursão só no lado menor. O(n log n) médio.
function quickSort(a,c){a=a.slice();(function q(lo,hi){while(lo<hi){const m=(lo+hi)>>1;
  if(c(a[m],a[lo])<0)sw(a,m,lo);if(c(a[hi],a[lo])<0)sw(a,hi,lo);if(c(a[hi],a[m])<0)sw(a,hi,m);
  // p = pivô (mediana de três, já posicionada em a[m]); i e j caminham das pontas para o centro.
  const p=a[m];let i=lo,j=hi;
  // Partição de Hoare: acha um elemento grande à esquerda e um pequeno à direita e troca os dois.
  while(i<=j){while(c(a[i],p)<0)i++;while(c(a[j],p)>0)j--;if(i<=j){sw(a,i,j);i++;j--}}
  // Recursão só no lado menor e laço no maior: a pilha de chamadas nunca passa de O(log n).
  if(j-lo<hi-i){q(lo,j);lo=i}else{q(i,hi);hi=j}}})(0,a.length-1);return a}
// Heap Sort: monta um max-heap e remove o maior repetidamente. O(n log n) sempre; sem memória extra.
function heapSort(a,c){a=a.slice();const sift=(i,n)=>{for(;;){const l=2*i+1,r=l+1;let g=i;
  if(l<n&&c(a[l],a[g])>0)g=l;if(r<n&&c(a[r],a[g])>0)g=r;if(g===i)return;sw(a,i,g);i=g}};
 // 1) monta o max-heap; 2) troca a raiz (maior) com o último elemento, reduz o heap e reorganiza (sift).
 for(let i=(a.length>>1)-1;i>=0;i--)sift(i,a.length);for(let e=a.length-1;e>0;e--){sw(a,0,e);sift(0,e)}return a}
// Ordem do relatório: horário; empate -> CRM; empate -> código da consulta.
// Critério do relatório diário: primeiro o horário; se empatar, o CRM do médico; se ainda empatar, o código da consulta.
const porHora=(a,b)=>a.hora<b.hora?-1:a.hora>b.hora?1:a.crm<b.crm?-1:a.crm>b.crm?1:a.id-b.id;
