// Cifra da agenda no modo forte: gerador de senha, enc1 antigo, enc2 e conversão das notas da nuvem.
// Com PAULUS=/caminho/do/Paulus, confere também a compatibilidade entre os dois apps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const app = fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const fn = (n) => app.match(new RegExp(`^(async )?function ${n}\\(.*?^}\\n`, 'ms'))[0];
const nomes = ['bytesToBase64', 'base64ToBytes', 'bytesToHex', 'hexToBytes', 'seedFromBytes', 'keystream', 'xorBytes', 'strongDerive', 'deriveSessionKey',
  'argoChaChaBlock', 'argoChaChaXor', 'argoPoly1305', 'argoAeadMacData', 'argoAeadSeal', 'argoAeadOpen',
  'encryptForStorage', 'decryptFromStorage', 'agendaEntryForCloud', 'agendaConverterDoc'];
const base = { crypto: globalThis.crypto, TextEncoder, TextDecoder, btoa, atob, console };
const argo = vm.createContext({ ...base });
vm.runInContext('var STRONG_AUTH=false, sessionEncKey=null, sessionLegacyKey=null;\n' + nomes.map(fn).join(''), argo);

const html = fs.readFileSync(new URL('./gerar-auth-config.html', import.meta.url), 'utf8');
const gerar = vm.createContext({ ...base, document: { getElementById: () => ({}) } });
vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1], gerar);

const senha = 'senha-teste';
const strong = await gerar.gerarAuth(`  ${senha} `, 100000);
const chaves = await argo.strongDerive(senha, strong);
assert.equal(chaves.verifierHex, strong.hash, 'o Argo aceita o bloco gerado');

argo.sessionEncKey = await argo.deriveSessionKey(senha);
const antigo = argo.encryptForStorage('Visita à família 14h');
assert.ok(antigo.startsWith('enc1:'));

Object.assign(argo, { STRONG_AUTH: true, sessionLegacyKey: argo.sessionEncKey, sessionEncKey: chaves.encKey });
const novo = argo.agendaConverterDoc({ entries: [{ text: antigo, createdAt: 5, time: '14:00' }] });
assert.ok(novo.entries[0].text.startsWith('enc2:'));
assert.equal(argo.decryptFromStorage(novo.entries[0].text), 'Visita à família 14h');
assert.equal(novo.entries[0].createdAt, 5);
assert.equal(novo.entries[0].time, '14:00');
assert.equal(argo.agendaConverterDoc(novo), null, 'repetir não altera');
assert.ok(argo.agendaConverterDoc({ text: antigo }).entries[0].text.startsWith('enc2:'), 'formato de nota única');

const certa = argo.sessionLegacyKey;
argo.sessionLegacyKey = await argo.deriveSessionKey('outra');
assert.throws(() => argo.agendaConverterDoc({ entries: [{ text: antigo }] }), /nota-ilegivel/);
argo.sessionLegacyKey = certa;

if (process.env.PAULUS) {
  const win = { PaulusAgendaDatas: { anos: {}, nomes: {} }, PAULUS_AGENDA_FORTE: strong };
  const p = vm.createContext({ ...base, window: win, document: {}, localStorage: { getItem: () => null }, setInterval() {} });
  vm.runInContext(fs.readFileSync(`${process.env.PAULUS}/console/agenda.js`, 'utf8'), p);
  const T = win.PaulusAgenda._teste;
  const k = await T.derive(senha);
  for (const texto of ['', 'a', 'Reunião ç ã 🙂', 'x'.repeat(2000)]) {
    assert.equal(argo.decryptFromStorage(T.enc(texto, k)), texto, 'Argo lê o Paulus');
    assert.equal(T.dec(argo.encryptForStorage(texto), k), texto, 'Paulus lê o Argo');
  }
  assert.equal(T.dec(antigo, k), 'Visita à família 14h', 'Paulus lê o enc1 antigo');
  const e = argo.encryptForStorage('íntegro');
  const adulterado = e.slice(0, -6) + (e.at(-6) === 'A' ? 'B' : 'A') + e.slice(-5);
  assert.equal(T.dec(adulterado, k), null);
  await assert.rejects(T.derive('errada'), /não confere/);
  console.log('compatibilidade Argo ↔ Paulus: ok');
}
console.log('cifra da agenda: ok');
