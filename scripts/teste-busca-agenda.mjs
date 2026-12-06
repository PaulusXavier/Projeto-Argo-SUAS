// Teste da BUSCA COMPLETA DA AGENDA (bloco AGSR de js/app.js): casamento sem acento, várias palavras,
// "frase", -excluir, #tipo, datas/horários, erro de digitação, filtros, ordem, marcação e o pedido ao mascote.
// Uso: npm run test:busca-agenda   (sem dependências; precisa de Node 18+)
import { readFileSync } from 'node:fs';
import { runInContext, createContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(RAIZ, 'js/app.js'), 'utf8');

// Recorta uma função inteira pelo nome (casa as chaves).
function funcao(nome) {
  const i = src.indexOf('\nfunction ' + nome + '(');
  if (i < 0) throw new Error('função não encontrada: ' + nome);
  let j = src.indexOf('{', i), d = 0;
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (d === 0) break; } }
  return src.slice(i, j + 1);
}
const ini = src.indexOf('/* ===== AGSR-INICIO'), fim = src.indexOf('/* ===== AGSR-FIM');
if (ini < 0 || fim < 0) throw new Error('marcadores do bloco AGSR não encontrados em js/app.js');
const bloco = src.slice(ini, fim);
const catsIni = src.indexOf('const AGENDA_CATS = {');
const cats = src.slice(catsIni, src.indexOf('};', catsIni) + 2);

const hoje = new Date();
const ANO = hoje.getFullYear();
const ctx = { console, Date, Map, Set, Math, Array, String, Object, RegExp, Number, JSON, setTimeout, clearTimeout };
createContext(ctx);
runInContext(`
  const AGENDA_YEAR = ${ANO};
  const AGENDA_MONTH_NAMES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  const AGENDA_DATA_INFO = { '${ANO}-04-21': { label: 'TIRADENTES', type: 'feriado' }, '${ANO}-05-01': { label: 'DIA DO TRAB.', type: 'feriado' }, '${ANO}-05-20': { label: 'BOLSA', type: 'pagamento' } };
  const AGENDA_DATA_BY_YEAR = { '${ANO - 1}': { '${ANO - 1}-04-21': { label: 'TIRADENTES', type: 'feriado' } } };
  const AGENDA_MDS_META = { categorias: { cad: 'CadÚnico' }, datas: [{ d: '${ANO}-06-30', t: 'Revisão cadastral', cat: 'cad', obs: 'prazo final da revisão' }] };
  let agendaNotesCache = {};
  let agendaSyncCode = 'x', agendaSyncState = 'ok';
  const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const argoAgendaKind = i => i.type;
  const agendaFullName = i => i.label;
  const agendaDayTitle = k => AGENDA_DATA_INFO[k] ? AGENDA_DATA_INFO[k].label : '';
  const agendaMdsText = it => it.t;
  const agendaMdsCatName = it => AGENDA_MDS_META.categorias[it.cat] || 'MDS';
  const agendaRelativeLabel = () => '';
  const agendaCatBadge = c => '<i>' + c + '</i>';
  const agendaJoinPt = p => p.join(', ');
  ${cats}
  ${funcao('argoNorm')}
  ${funcao('agendaCatFromTag')}
  ${funcao('agendaCleanCat')}
  ${funcao('agendaCleanTime')}
  ${funcao('agendaIsoKey')}
  ${funcao('agendaDateFromKey')}
  ${bloco}
  ${funcao('argoAgSearchQuery')}
`.replace('function agsrEnsureStyle', 'function agsrEnsureStyle'), ctx);

let ok = 0, falhas = 0;
const confere = (nome, cond, det) => { if (cond) ok++; else { falhas++; console.log('✗ ' + nome + (det ? ' → ' + det : '')); } };
const run = (c) => runInContext(c, ctx);
const K = (m, d) => ANO + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');

run(`agendaNotesCache = {
  '${K(3, 10)}': [{ text: 'Visita domiciliar à família Silva', time: '09:30', cat: 'visita' }, { text: 'Ligar para o CRAS Centenário', done: true }],
  '${K(3, 15)}': [{ text: 'Reunião de equipe sobre o PAIF', time: '14:30', cat: 'reuniao' }],
  '${K(11, 2)}': [{ text: 'Entregar relatório do Conselho Tutelar', cat: 'prazo' }, { text: 'Grupo de convivência idosos', cat: 'grupo' }],
  '${ANO - 1}-12-05': [{ text: 'Visita ao CREAS para encaminhamento' }],
  '${ANO + 1}-01-20': [{ text: 'Planejar capacitação' }]
};
function grafiaSearchNotes() { return [{ id: 'g1', title: 'Roteiro de acolhimento', date: '${K(3, 12)}', text: 'Escuta qualificada e visita inicial', anexos: 1 }]; }`);

const busca = (q, f) => JSON.parse(run(`JSON.stringify((() => { const R = agsrRunQuery(${JSON.stringify(q)}, ${JSON.stringify(f || {})}); return { ids: R.results.map(r => r.id), fuzzy: R.fuzzy, n: R.results.length, src: R.results.map(r => r.src), keys: R.results.map(r => r.key), facets: R.facets }; })())`));

// ---- casamento básico
let r = busca('visita');
confere('"visita" acha nas anotações (todos os anos) e no Grafia', r.n >= 3 && r.src.includes('nota') && r.src.includes('grafia'), JSON.stringify(r));
confere('inclui o ano anterior', r.keys.some(k => k.startsWith((ANO - 1) + '-')), JSON.stringify(r.keys));
r = busca('VISITÁ');
confere('sem diferenciar acento/maiúscula', r.n >= 3, JSON.stringify(r));
r = busca('reuniao equipe');
confere('várias palavras (todas)', r.n === 1 && r.ids[0] === 'n|' + K(3, 15) + '|0', JSON.stringify(r));
r = busca('equipe visita');
confere('palavras que não aparecem juntas → nada', r.n === 0, JSON.stringify(r));
r = busca('reun');
confere('parte da palavra', r.n === 1, JSON.stringify(r));

// ---- frase, exclusão, tipo
r = busca('"visita domiciliar"');
confere('frase exata', r.n === 1 && r.src[0] === 'nota', JSON.stringify(r));
r = busca('"domiciliar visita"');
confere('frase na ordem errada → nada', r.n === 0, JSON.stringify(r));
r = busca('visita -domiciliar');
confere('excluir palavra', r.ids.indexOf('n|' + K(3, 10) + '|0') < 0 && r.n >= 2, JSON.stringify(r));
r = busca('#visita');
confere('#tipo sem texto', r.n === 1 && r.ids[0] === 'n|' + K(3, 10) + '|0', JSON.stringify(r));
r = busca('#reun equipe');
confere('#tipo por prefixo + palavra', r.n === 1, JSON.stringify(r));
r = busca('#grupo visita');
confere('#tipo + palavra que não combina → nada', r.n === 0, JSON.stringify(r));

// ---- datas e horários
r = busca('14:30');
confere('horário 14:30', r.n === 1 && r.ids[0] === 'n|' + K(3, 15) + '|0', JSON.stringify(r));
r = busca('14h30');
confere('horário 14h30', r.n === 1, JSON.stringify(r));
r = busca('15/03');
confere('data 15/03', r.ids.indexOf('n|' + K(3, 15) + '|0') >= 0, JSON.stringify(r));
r = busca('15/3/' + ANO);
confere('data 15/3/ano (sem zero)', r.ids.indexOf('n|' + K(3, 15) + '|0') >= 0, JSON.stringify(r));
r = busca('março visita');
confere('nome do mês + palavra', r.n >= 2 && r.keys.every(k => k.slice(5, 7) === '03'), JSON.stringify(r));
r = busca('novembro');
confere('mês acha as anotações dele', r.ids.indexOf('n|' + K(11, 2) + '|0') >= 0, JSON.stringify(r));

// ---- datas oficiais, MDS, outros anos
r = busca('tiradentes');
confere('feriado do ano atual e do anterior', r.n === 2 && r.src.every(s => s === 'data'), JSON.stringify(r));
r = busca('revisão cadastral');
confere('prazo do MDS', r.n === 1 && r.src[0] === 'data', JSON.stringify(r));
r = busca('revisao');
confere('MDS sem acento', r.n === 1, JSON.stringify(r));
r = busca('cadunico');
confere('categoria do MDS entra na busca', r.n === 1, JSON.stringify(r));

// ---- tolerância a erro de digitação
r = busca('visitta');
confere('erro de digitação → aproximado', r.fuzzy && r.n >= 3, JSON.stringify(r));
r = busca('reuniao equpe');
confere('erro em uma das palavras', r.fuzzy && r.n === 1, JSON.stringify(r));
r = busca('xyzabc');
confere('lixo continua sem resultado', r.n === 0 && !r.fuzzy, JSON.stringify(r));
r = busca('ana');
confere('palavra curta não vira aproximada', !r.fuzzy, JSON.stringify(r));

// ---- filtros
r = busca('visita', { source: 'nota' });
confere('filtro: só anotações', r.n === 2 && r.src.every(s => s === 'nota'), JSON.stringify(r));
r = busca('visita', { source: 'grafia' });
confere('filtro: só Grafia', r.n === 1 && r.src[0] === 'grafia', JSON.stringify(r));
r = busca('', { status: 'done' });
confere('filtro: feitas, sem texto', r.n === 1 && r.ids[0] === 'n|' + K(3, 10) + '|1', JSON.stringify(r));
r = busca('', { status: 'open' });
confere('filtro: pendentes exclui Grafia e datas', r.src.every(s => s === 'nota') && r.ids.indexOf('n|' + K(3, 10) + '|1') < 0, JSON.stringify(r));
r = busca('', { cat: 'grupo' });
confere('filtro: tipo Grupo', r.n === 1, JSON.stringify(r));
r = busca('visita', { period: 'y' + (ANO - 1) });
confere('filtro: só o ano anterior', r.n === 1 && r.keys[0].startsWith((ANO - 1) + '-'), JSON.stringify(r));
r = busca('', { source: 'data' });
confere('filtro: Datas e prazos sem texto lista as datas', r.n >= 3 && r.src.every(s => s === 'data'), JSON.stringify(r));
r = busca('visita');
confere('contagens por fonte', r.facets.source.all === r.n && r.facets.source.nota + r.facets.source.grafia + r.facets.source.data === r.n, JSON.stringify(r.facets));

// ---- ordem
r = busca('', { source: 'nota', sort: 'old' });
confere('mais antigas primeiro', r.keys[0] === (ANO - 1) + '-12-05', JSON.stringify(r.keys));
r = busca('', { source: 'nota', sort: 'new' });
confere('mais recentes primeiro', r.keys[0] === (ANO + 1) + '-01-20', JSON.stringify(r.keys));
r = busca('visita domiciliar', { sort: 'rel' });
confere('relevância: quem tem as duas palavras vem antes', r.ids[0] === 'n|' + K(3, 10) + '|0', JSON.stringify(r));

// ---- marcação do texto achado
const marca = (t, q, fuzzy) => run(`agsrMarkHtml(${JSON.stringify(t)}, agsrTerms(agsrParse(${JSON.stringify(q)})), ${!!fuzzy}, 0)`);
confere('marca com acento (busca sem acento)', marca('Reunião de equipe', 'reuniao') === '<mark>Reunião</mark> de equipe', marca('Reunião de equipe', 'reuniao'));
confere('escapa HTML', marca('a <b>visita</b>', 'visita') === 'a &lt;b&gt;<mark>visita</mark>&lt;/b&gt;', marca('a <b>visita</b>', 'visita'));
confere('marca palavra aproximada', marca('Visita ao CREAS', 'visitta', true).includes('<mark>Visita</mark>'), marca('Visita ao CREAS', 'visitta', true));
const longo = 'início '.repeat(30) + 'visita importante ' + 'fim '.repeat(30);
const trecho = run(`agsrMarkHtml(${JSON.stringify(longo)}, ['visita'], false, 120)`);
confere('texto longo vira trecho com reticências', trecho.includes('<mark>visita</mark>') && trecho.startsWith('…') && trecho.endsWith('…') && trecho.length < 400, trecho);

// ---- destaque no calendário usa a mesma regra
run(`agendaSearchQuery = 'visita -domiciliar'`);
confere('célula: anotação com a palavra e sem a excluída', run(`agsrEntryHit('Visita ao CREAS', '', '')`) === true);
confere('célula: anotação com a palavra excluída', run(`agsrEntryHit('Visita domiciliar', '', '')`) === false);
run(`agendaSearchQuery = '#visita'`);
confere('célula: só #tipo', run(`agsrEntryHit('qualquer coisa', '', 'visita')`) === true && run(`agsrEntryHit('qualquer coisa', '', 'grupo')`) === false);
run(`agendaSearchQuery = 'tiradentes'; agsrCollect()`);
confere('dia de feriado casa pelo nome', run(`agsrDayHit('${K(4, 21)}')`) === true && run(`agsrDayHit('${K(4, 22)}')`) === false);

// ---- mascote: extrai o que procurar
const q = (t) => run(`argoAgSearchQuery(argoNorm(${JSON.stringify(t)}))`);
confere('mascote: "procure nas minhas anotações por visita"', q('procure nas minhas anotações por visita') === 'visita', q('procure nas minhas anotações por visita'));
confere('mascote: "buscar na agenda reunião de equipe"', q('buscar na agenda reunião de equipe') === 'reuniao de equipe', q('buscar na agenda reunião de equipe'));
confere('mascote: "pesquise as notas do Grafia sobre acolhimento"', q('pesquise as notas do Grafia sobre acolhimento') === 'acolhimento', q('pesquise as notas do Grafia sobre acolhimento'));
confere('mascote: sem termo → vazio', q('procure nas anotações') === '', q('procure nas anotações'));

console.log(falhas ? '\n' + falhas + ' falha(s), ' + ok + ' ok.' : 'Busca da agenda: ' + ok + ' verificações ok.');
process.exit(falhas ? 1 : 0);
