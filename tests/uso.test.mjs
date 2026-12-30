import assert from "node:assert/strict";
import { test } from "node:test";
import { calcular, relatorio } from "../scripts/uso.mjs";

const AGORA = Date.parse("2027-01-28T15:00:00Z"); // 12h em São Paulo
const ana = { id: "a", usuario: "ana", fuso: "America/Sao_Paulo", assinar: false };
const linha = (criado_em, resto = {}) => ({ profissional_id: "a", criado_em, origem: "manual", ...resto });
const vezes = (n, l) => Array.from({ length: n }, () => l);
const uso = (linhas, conta = ana, agora = AGORA) => calcular([conta], linhas, agora)[0];

test("conta sem nada", () => {
  assert.deepEqual(uso({}), {
    usuario: "ana", pacientes: 0, sessoes: 0, peloLink: 0, primeiraSemana: "não", diasAtivos: 0, ultimoUso: null, assinar: false,
  });
});

test("uma conta não soma o que é de outra", () => {
  const r = uso({ pacientes: [{ ...linha("2027-01-28T12:00:00Z"), profissional_id: "b" }] });
  assert.equal(r.pacientes, 0);
  assert.equal(r.diasAtivos, 0);
});

test("primeira semana conta 7 dias a partir do primeiro cadastro", () => {
  const p = vezes(3, linha("2027-01-18T12:00:00Z"));
  assert.equal(uso({ pacientes: p, sessoes: vezes(3, linha("2027-01-25T11:59:00Z")) }).primeiraSemana, "sim");
  assert.equal(uso({ pacientes: p, sessoes: vezes(3, linha("2027-01-25T12:00:00Z")) }).primeiraSemana, "não");
  assert.equal(uso({ pacientes: vezes(1, linha("2027-01-27T12:00:00Z")) }).primeiraSemana, "em curso");
});

test("o que o paciente faz pelo link não conta como uso dela", () => {
  const link = { origem: "link" };
  const r = uso({
    pacientes: vezes(3, linha("2027-01-28T12:00:00Z", link)),
    sessoes: [linha("2027-01-28T12:00:00Z", { ...link, status: "agendada" }), linha("2027-01-27T12:00:00Z", { ...link, status: "cancelada" })],
  });
  assert.equal(r.peloLink, 1);
  assert.equal(r.sessoes, 2);
  assert.equal(r.diasAtivos, 0);
  assert.equal(r.ultimoUso, null);
  assert.equal(r.primeiraSemana, "não");
});

test("dias ativos: hoje e os 6 anteriores, no fuso dela, sem repetir o dia", () => {
  const r = uso({
    registros: [
      linha("2027-01-28T12:00:00Z"),
      linha("2027-01-28T02:30:00Z"), // dia 27, 23h30 em São Paulo
      linha("2027-01-27T15:00:00Z"),
      linha("2027-01-22T12:00:00Z"), // o sétimo dia
      linha("2027-01-21T12:00:00Z"), // já fora
    ],
  });
  assert.equal(r.diasAtivos, 3);
  assert.equal(r.ultimoUso, "2027-01-28");
});

test("editar um prontuário antigo conta como uso", () => {
  const r = uso({ registros: [linha("2027-01-02T12:00:00Z", { atualizado_em: "2027-01-26T12:00:00Z" })] });
  assert.equal(r.diasAtivos, 1);
  assert.equal(r.ultimoUso, "2027-01-26");
});

test("relatório soma as metas do piloto", () => {
  const base = { usuario: "ana", pacientes: 3, sessoes: 4, peloLink: 1, primeiraSemana: "sim", diasAtivos: 2, ultimoUso: "2027-01-28", assinar: true };
  const texto = relatorio([base, { ...base, usuario: "bia", peloLink: 0, primeiraSemana: "não", diasAtivos: 1, ultimoUso: null, assinar: false }]);
  assert.match(texto, /28\/01\/2027/);
  assert.match(texto, /nunca/);
  assert.equal(texto.match(/1 de 2/g).length, 4);
});
