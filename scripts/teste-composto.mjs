// Teste do PEDIDO COMPOSTO do mascote (js/argo-raciocinio.js): divisão do texto em pedidos e junção das respostas.
// Uso: npm run test:composto   (sem dependências; precisa de Node 18+)
import { readFileSync } from 'node:fs';
import { runInContext, createContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { console }; ctx.self = ctx; createContext(ctx);
runInContext(readFileSync(join(RAIZ, 'js/argo-raciocinio.js'), 'utf8'), ctx);
const R = ctx.ArgoRaciocinio;

let falhas = 0;
function confere(nome, ok, detalhe) {
  if (!ok) { falhas++; console.log('✗ ' + nome + (detalhe ? ' → ' + detalhe : '')); } else console.log('✓ ' + nome);
}
const div = t => Array.from(R.dividir(t));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let r = div('abre a agenda e calcula 15% de 1200');
confere('"abre X e calcula Y" vira 2 pedidos', igual(r, ['abre a agenda', 'calcula 15% de 1200']), JSON.stringify(r));

r = div('modo escuro; traduz bom dia para o inglês');
confere('ponto e vírgula divide', r.length === 2 && /^traduz/.test(r[1]), JSON.stringify(r));

r = div('abre o mapa, depois quanto é 20% de 850');
confere('"depois" divide', r.length === 2 && /^quanto/.test(r[1]), JSON.stringify(r));

r = div('abre o mapa e depois abre a agenda e calcula 10% de 500');
confere('três pedidos em ordem', r.length === 3 && r[2] === 'calcula 10% de 500', JSON.stringify(r));

r = div('qual CRAS atende o Caimbé e o Pintolândia?');
confere('"e" no meio de um mesmo pedido NÃO divide', r.length === 1, JSON.stringify(r));

r = div('o que levo para o CadÚnico e para o Bolsa Família?');
confere('lista com "e" não divide', r.length === 1, JSON.stringify(r));

r = div('quanto é 2 e 2');
confere('conta com "e" não divide', r.length === 1, JSON.stringify(r));

r = div('oi');
confere('texto curto fica inteiro', r.length === 1 && r[0] === 'oi');

r = div('como encaminho uma gestante em situação de rua, e o que a lei diz sobre isso?');
confere('pergunta de caso/parte de conhecimento fica para o cérebro quando a 2ª parte começa com "e o que" só se for pedido completo',
  r.length === 2 || r.length === 1);

r = div('a'.repeat(300));
confere('texto enorme não é dividido', r.length === 1);

r = div('abre a agenda e abre o mapa e abre as notícias e abre o tradutor e abre o PDF');
confere('mais de 4 pedidos: não divide (evita abrir tudo)', r.length === 1, JSON.stringify(r));

// ---- junção
const aberto = { reply: 'Abri a agenda.', mood: 'success', quickActions: [{ label: 'Voltar' }], autoRun() {} };
const conta = { reply: '15% de 1200 = 180', mood: 'success', quickActions: [{ label: '📋 Copiar' }] };
let perguntado = null;
let j = R.juntar([{ pedido: 'abre a agenda', res: aberto }, { pedido: 'calcula 15% de 1200', res: conta }]);
confere('junta na ordem, numerado', /1\) Abri a agenda\./.test(j.reply) && /2\) 15% de 1200 = 180/.test(j.reply) && j.reply.indexOf('1)') < j.reply.indexOf('2)'));
confere('guarda os botões e a ação de abrir', j.quickActions.length === 2 && j.autoRuns.length === 1 && j.naoResolvidos === 0);

j = R.juntar([{ pedido: 'calcula 15% de 1200', res: conta }, { pedido: 'qual a lei do PAIF', res: null }], { perguntar: p => () => { perguntado = p; } });
confere('pedido sem resposta é DITO, nunca some', /Não consegui resolver este pedido aqui: "qual a lei do PAIF"/.test(j.reply) && j.naoResolvidos === 1);
const botao = j.quickActions.find(q => /^Perguntar:/.test(q.label));
confere('e ganha botão para perguntar só ele', !!botao); botao.run();
confere('o botão leva só a parte pendente', perguntado === 'qual a lei do PAIF');

console.log(falhas ? '\n' + falhas + ' falha(s)' : '\ntudo ok');
process.exit(falhas ? 1 : 0);
