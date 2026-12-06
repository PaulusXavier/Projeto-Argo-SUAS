/* ============================================================
   argo-raciocinio.js — PEDIDO COMPOSTO: "abre a agenda e calcula 15% de 1200", "traduz bom dia para o inglês; qual o modo escuro?".

   Lógica pura (sem DOM, sem rede, sem armazenamento). Só DIVIDE o texto em pedidos e JUNTA as respostas;
   quem resolve cada pedido são os roteadores locais do app (js/app.js, bloco "PEDIDO COMPOSTO").
   Regra de ouro: nada some em silêncio. Pedido que o aparelho não resolve é DITO na resposta, com botão para perguntar só ele.
   Teste: npm run test:composto

     ArgoRaciocinio.dividir(texto)          → [ 'parte 1', 'parte 2', ... ]     (1 item = não é pedido composto)
     ArgoRaciocinio.juntar(partes)          → { reply, mood, quickActions, autoRuns }
         partes: [{ pedido, res }]  res = resposta do roteador local ({ reply, mood, quickActions, autoRun }) ou null

   Sem lookbehind e sem BigInt de propósito (Safari/iOS antigos quebram o arquivo inteiro).
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArgoRaciocinio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var R = {};

  function sem(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // Começo de um pedido completo: verbo de comando ou palavra de pergunta. Só se parte nova começa assim ("e o Caimbé" não divide).
  var INICIO_PEDIDO = new RegExp('^(?:(?:por favor|tambem|depois|entao|ai|agora|ja|me|pode|poderia|consegue|quero|queria|preciso|gostaria de)\\s+)*(?:' +
    'abr(?:e|a|ir)|ve(?:ja|r)|mostr(?:a|e|ar)|va|vai|ir|leva|leve|levar|troc(?:a|ue|ar)|mud(?:a|e|ar)|ativ(?:a|e|ar)|desativ(?:a|e|ar)|' +
    'calcul(?:a|e|ar)|some|soma|subtra(?:i|ia)|divid(?:a|e)|multiplic(?:a|ue)|convert(?:a|e)|' +
    'traduz(?:a|ir|e)?|como se diz|diga|fala|fale|' +
    'quanto|quantos|quantas|qual|quais|quando|onde|que dia|que horas|' +
    'resum(?:e|a|ir)|repet(?:e|ir)|gera|gere|gerar|monta|monte|marca|marque|' +
    'tra(?:ca|ce)|tracar|distancia|rota|lista|liste|busca|busque|procura|procure|encontr(?:a|e)|me (?:diz|diga|fala|fale|mostra|mostre)|' +
    'tem |ha |existe|o que|quem' +
    ')\\b');

  // Separadores fortes: sempre dividem (se as duas pontas têm cara de pedido).
  var FORTE = /\s*;\s*|\s+(?:e depois|depois disso|depois|em seguida|e em seguida|e tambem|e ainda|alem disso|e entao)\s+|\s*\.\s+(?=[A-Za-zÀ-ú])|\s*\?\s+(?=[A-Za-zÀ-ú])/i;
  // Separadores fracos: só dividem se a parte seguinte começa com verbo/pergunta.
  var FRACO = /\s*,\s+|\s+e\s+|\s+mas\s+|\s+tambem\s+/i;

  function pareceLinha(p) { return sem(p).replace(/[^a-z0-9]/g, '').length >= 4; }

  function cortar(texto, sep) {
    var out = [], resto = texto, m, guard = 0;
    while (resto && guard++ < 20) {
      var re = new RegExp(sep.source, 'i'); m = re.exec(resto);
      if (!m) break;
      out.push({ txt: resto.slice(0, m.index), sepLen: m[0].length });
      resto = resto.slice(m.index + m[0].length);
    }
    out.push({ txt: resto, sepLen: 0 });
    return out;
  }

  // Divide em pedidos. Conservador: na dúvida devolve o texto inteiro (quem trata é o fluxo de sempre).
  R.dividir = function (texto) {
    var bruto = String(texto == null ? '' : texto).trim();
    if (!bruto || bruto.length > 260) return [bruto];
    // 1) separadores fortes
    var passo1 = cortar(bruto, FORTE).map(function (x) { return x.txt.trim(); }).filter(Boolean);
    var partes = [];
    passo1.forEach(function (p) {
      // 2) separadores fracos: junta de volta o pedaço que não começa como um pedido
      var pedacos = [], resto = p, guard = 0;
      while (resto && guard++ < 20) {
        var m = new RegExp(FRACO.source, 'i').exec(resto);
        if (!m) break;
        var depois = resto.slice(m.index + m[0].length);
        if (INICIO_PEDIDO.test(sem(depois)) && pareceLinha(resto.slice(0, m.index))) {
          pedacos.push(resto.slice(0, m.index)); resto = depois;
        } else {
          // não divide neste ponto: procura o próximo separador mais adiante
          var seguinte = new RegExp(FRACO.source, 'i').exec(resto.slice(m.index + m[0].length));
          if (!seguinte) break;
          var corte = m.index + m[0].length + seguinte.index;
          var depois2 = resto.slice(corte + seguinte[0].length);
          if (INICIO_PEDIDO.test(sem(depois2)) && pareceLinha(resto.slice(0, corte))) {
            pedacos.push(resto.slice(0, corte)); resto = depois2;
          } else break;
        }
      }
      pedacos.push(resto);
      pedacos.forEach(function (x) { x = x.trim().replace(/^[,;.\s]+|[,;\s]+$/g, ''); if (x) partes.push(x); });
    });
    // cada parte precisa ter conteúdo (as divisões fracas já exigiram verbo/pergunta na parte nova)
    if (partes.length < 2 || partes.length > 4) return [bruto];
    for (var i = 0; i < partes.length; i++) {
      if (!pareceLinha(partes[i])) return [bruto];
    }
    return partes;
  };

  function dedup(arr) {
    var vistos = {}, out = [];
    arr.forEach(function (q) { var k = q.label || ''; if (!vistos[k]) { vistos[k] = 1; out.push(q); } });
    return out;
  }

  // Junta as respostas na ordem do pedido. Parte sem resposta é dita, com botão para perguntar só ela.
  // opc.perguntar(pedido) → função do botão (o app passa; aqui só se guarda).
  R.juntar = function (partes, opc) {
    opc = opc || {};
    var linhas = [], quick = [], autoRuns = [], mood = 'success', sobrou = 0;
    partes.forEach(function (p, i) {
      var n = i + 1;
      if (p.res && p.res.reply) {
        var corpo = String(p.res.reply).trim();
        linhas.push(partes.length > 1 ? n + ') ' + corpo : corpo);
        (p.res.quickActions || []).forEach(function (q) { quick.push(q); });
        if (typeof p.res.autoRun === 'function') autoRuns.push(p.res.autoRun);
        if (p.res.mood === 'notfound' || p.res.mood === 'error') mood = 'info';
      } else {
        sobrou++; mood = 'info';
        linhas.push(n + ') Não consegui resolver este pedido aqui: "' + p.pedido + '". Toque no botão para eu responder só ele.');
        if (typeof opc.perguntar === 'function') {
          quick.push({ label: 'Perguntar: ' + (p.pedido.length > 28 ? p.pedido.slice(0, 27) + '…' : p.pedido), run: opc.perguntar(p.pedido) });
        }
      }
    });
    var cab = partes.length + ' pedidos, na ordem:\n';
    return { reply: cab + linhas.join('\n\n'), mood: mood, quickActions: dedup(quick).slice(0, 6), autoRuns: autoRuns, naoResolvidos: sobrou };
  };

  return R;
});
