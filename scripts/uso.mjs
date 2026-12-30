// Uso de cada conta, para acompanhar o piloto. Só lê o banco; não altera nada.
//
//   npm run uso                          todas as contas
//   npm run uso -- ana.souza bia.lima    só estas (use para deixar a sua conta de fora)
//   npm run uso:teste                    o mesmo, no banco de teste
//
// Privacidade: do banco vêm só códigos, datas e a origem da marcação. Nome, contato, prontuário e valores
// de pacientes nunca são pedidos. Na tela aparece o usuário da psicóloga e quantidades.
//
// O que cada coluna quer dizer:
//
//   Pacientes    cadastrados até hoje, por ela ou pelo link.
//   Sessões      criadas até hoje, inclusive canceladas.
//   Pelo link    sessões marcadas pelo link que não foram canceladas. O sistema não sabe diferenciar uma
//                marcação de teste de uma real: cancele as suas.
//   1ª semana    "sim" se ela cadastrou 3 pacientes e 3 sessões nos 7 dias a partir do primeiro cadastro.
//                "em curso" se os 7 dias ainda não acabaram.
//   Dias/7       em quantos dos últimos 7 dias, contando hoje, ela registrou algo: paciente, sessão, prontuário,
//                pagamento, documento, formulário ou folga. Só abrir e olhar não deixa rastro, então o uso real
//                pode ser maior. O que o paciente faz pelo link não conta.
//   Último uso   o dia mais recente em que ela registrou algo.
//   Assinar      tocou em "Quero assinar".
import { basename } from "node:path";
import { createClient } from "@supabase/supabase-js";

const DIA = 86_400_000;
const FUSO = "America/Sao_Paulo";
const DOMINIO = "@usuarios.soleira.invalid"; // o mesmo de src/lib/usuario.ts

// Cada tabela com as datas que mostram que a psicóloga fez algo
const TABELAS = {
  pacientes: "id, profissional_id, criado_em, origem",
  sessoes: "id, profissional_id, criado_em, origem, status",
  registros: "id, profissional_id, criado_em, atualizado_em",
  pagamentos: "id, profissional_id, criado_em",
  documentos: "id, profissional_id, criado_em",
  formularios: "id, profissional_id, criado_em",
  bloqueios: "id, profissional_id, criado_em",
};

const diaEm = (fuso) => {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" });
  return (ms) => f.format(ms);
};

// contas: [{ id, usuario, fuso, assinar }]; linhas: { pacientes: [...], sessoes: [...], ... }. Função pura.
export function calcular(contas, linhas, agora) {
  return contas.map((conta) => {
    const dela = (tabela) => (linhas[tabela] ?? []).filter((l) => l.profissional_id === conta.id);
    const pacientes = dela("pacientes");
    const sessoes = dela("sessoes");

    // Só o que ela mesma fez: o que veio pelo link é do paciente
    const feitos = Object.keys(TABELAS)
      .flatMap(dela)
      .filter((l) => l.origem !== "link")
      .flatMap((l) => [l.criado_em, l.atualizado_em])
      .filter(Boolean)
      .map((d) => Date.parse(d))
      .filter((ms) => ms <= agora);

    const dia = diaEm(conta.fuso || FUSO);
    // Contas de calendário, e não de 24 horas: hoje e os 6 dias anteriores
    const semana = new Set(Array.from({ length: 7 }, (_, i) => new Date(Date.parse(dia(agora)) - i * DIA).toISOString().slice(0, 10)));
    const diasAtivos = new Set(feitos.map(dia).filter((d) => semana.has(d))).size;

    let primeiraSemana = "não";
    const cadastros = [...pacientes, ...sessoes].filter((l) => l.origem !== "link").map((l) => Date.parse(l.criado_em));
    if (cadastros.length) {
      const inicio = Math.min(...cadastros);
      const noPrazo = (lista) =>
        lista.filter((l) => l.origem !== "link" && Date.parse(l.criado_em) < inicio + 7 * DIA).length;
      if (noPrazo(pacientes) >= 3 && noPrazo(sessoes) >= 3) primeiraSemana = "sim";
      else if (agora < inicio + 7 * DIA) primeiraSemana = "em curso";
    }

    return {
      usuario: conta.usuario,
      pacientes: pacientes.length,
      sessoes: sessoes.length,
      peloLink: sessoes.filter((s) => s.origem === "link" && s.status !== "cancelada").length,
      primeiraSemana,
      diasAtivos,
      ultimoUso: feitos.length ? dia(feitos.reduce((a, b) => Math.max(a, b))) : null,
      assinar: conta.assinar,
    };
  });
}

export function relatorio(contas) {
  const curta = (d) => (d ? d.split("-").reverse().join("/") : "nunca");
  const colunas = [
    ["Conta", (c) => c.usuario],
    ["Pacientes", (c) => c.pacientes],
    ["Sessões", (c) => c.sessoes],
    ["Pelo link", (c) => c.peloLink],
    ["1ª semana", (c) => c.primeiraSemana],
    ["Dias/7", (c) => c.diasAtivos],
    ["Último uso", (c) => curta(c.ultimoUso)],
    ["Assinar", (c) => (c.assinar ? "sim" : "não")],
  ];
  const tabela = [colunas.map(([nome]) => nome), ...contas.map((c) => colunas.map(([, ler]) => String(ler(c))))];
  const larguras = colunas.map((_, i) => Math.max(...tabela.map((l) => l[i].length)));
  const linhas = tabela.map((l) => `  ${l.map((v, i) => v.padEnd(larguras[i])).join("  ")}`.trimEnd());

  const quantas = (regra) => `${contas.filter(regra).length} de ${contas.length}`;
  const metas = [
    ["3 pacientes e 3 sessões na 1ª semana", quantas((c) => c.primeiraSemana === "sim"), "6 de 8"],
    ["Receberam marcação pelo link", quantas((c) => c.peloLink > 0), "5 de 8"],
    ["Usaram em 2 ou mais dos últimos 7 dias", quantas((c) => c.diasAtivos >= 2), "4 de 8"],
    ["Querem assinar", quantas((c) => c.assinar), "2 de 8"],
  ].map(([nome, valor, meta]) => `  ${nome.padEnd(40)} ${valor.padEnd(10)} meta: ${meta}`);

  return [...linhas, "", ...metas].join("\n");
}

function parar(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}

async function principal() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) parar("Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo de chaves.");
  const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

  const usuarios = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) parar(`Não foi possível ler as contas. ${error.message}`);
    usuarios.push(...data.users.map((u) => ({ id: u.id, usuario: (u.email ?? u.id).replace(DOMINIO, "") })));
    if (data.users.length < 200) break;
  }

  const pedidos = process.argv.slice(2).map((u) => u.trim().toLowerCase());
  for (const p of pedidos) if (!usuarios.some((u) => u.usuario === p)) parar(`Não existe o usuário "${p}".`);
  const escolhidas = usuarios
    .filter((u) => !pedidos.length || pedidos.includes(u.usuario))
    .sort((a, b) => a.usuario.localeCompare(b.usuario));
  if (!escolhidas.length) return console.log("\nNenhuma conta criada ainda.\n");

  // O banco devolve no máximo mil linhas por vez; continua a partir do último código
  async function ler(tabela, colunas, chaveDaTabela = "id") {
    const linhas = [];
    for (;;) {
      let consulta = supabase.from(tabela).select(colunas).order(chaveDaTabela).limit(1000);
      if (linhas.length) consulta = consulta.gt(chaveDaTabela, linhas.at(-1)[chaveDaTabela]);
      const { data, error } = await consulta;
      if (error) parar(`Não foi possível ler ${tabela}. ${error.message}`);
      if (!data.length) return linhas;
      linhas.push(...data);
    }
  }

  const [perfis, interesses, ...lidas] = await Promise.all([
    ler("profissionais", "id, fuso"),
    ler("interesses_pro", "profissional_id", "profissional_id"),
    ...Object.entries(TABELAS).map(([tabela, colunas]) => ler(tabela, colunas)),
  ]);
  const linhas = Object.fromEntries(Object.keys(TABELAS).map((t, i) => [t, lidas[i]]));
  const contas = escolhidas.map((u) => ({
    ...u,
    fuso: perfis.find((p) => p.id === u.id)?.fuso,
    assinar: interesses.some((i) => i.profissional_id === u.id),
  }));
  console.log(`\n${relatorio(calcular(contas, linhas, Date.now()))}\n`);
  console.log("  O que cada coluna quer dizer está no começo de scripts/uso.mjs.\n");
}

if (basename(process.argv[1] ?? "") === "uso.mjs") await principal();
