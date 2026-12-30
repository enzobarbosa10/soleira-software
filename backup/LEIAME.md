# Backup e recuperação

**Situação:** ligado em 29/12/2026, no repositório privado `soleira-backup`. A primeira cópia da produção foi aberta com a
chave do dono, e a restauração completa foi ensaiada com dados fictícios. O alerta de parada (passo 4) também está ligado.

## O que o Supabase oferece hoje

| Plano | Cópia automática | Guarda | Voltar a um minuto exato (PITR) |
|---|---|---|---|
| Grátis (o atual) | nenhuma | nenhuma | não |
| Pro, a partir de US$ 25/mês | 1 por dia | 7 dias | à parte, cerca de US$ 100/mês por 7 dias |

As cópias do Pro ficam com o próprio Supabase e somem se o projeto for apagado. Por isso a cópia daqui vale mesmo com o Pro.

## Como funciona a cópia própria (grátis)

Um repositório **privado** no GitHub roda `fazer.sh` quatro vezes por dia: copia o banco, confere se vieram as tabelas e as
contas, criptografa e guarda por 90 dias. No pior caso, perdem-se cerca de 6 horas de dados (o GitHub pode atrasar o horário).

- A criptografia usa um certificado público. **Só a chave privada abre a cópia**, e ela não fica no GitHub.
  Sem a chave privada, as cópias não servem para nada: guarde-a em dois lugares.
- Os servidores do GitHub ficam fora do Brasil, e o banco passa aberto pela memória da máquina que faz a cópia, que é
  descartada no fim. Inclua o GitHub na lista de fornecedores da política de privacidade quando ligar.
- Sessões abertas não são copiadas: depois de restaurar, cada psicóloga entra de novo com a mesma senha.

## Ligar (uma vez, por você)

1. Copie `criar-chave.ps1`, `testar.ps1` e `testar.sh` para `C:\Users\SEU-USUARIO\.soleira\backup`, fora do OneDrive, e rode:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "$HOME\.soleira\backup\criar-chave.ps1"
   ```
   Ele pede a senha duas vezes e só grava a chave depois de abri-la. Guarde `chave-privada.pem` e a senha também fora do
   computador. Para trocar de chave, rode de novo e envie o `certificado.pem` novo ao `soleira-backup`: as cópias antigas
   continuam pedindo a chave antiga.
2. No GitHub, crie o repositório **privado** `soleira-backup` com:
   - `fazer.sh` e `certificado.pem` na raiz;
   - `workflow.yml` como `.github/workflows/backup.yml`.
3. No repositório, em **Settings → Secrets and variables → Actions**, crie `BANCO_URL`: no Supabase, projeto `soleira`, botão
   **Connect**, opção **Session pooler**, com a senha do banco no lugar indicado.
4. Alerta de parada: crie uma verificação grátis num serviço como o healthchecks.io (período de 6 horas, tolerância de 6
   horas) e guarde o endereço dela no segredo `AVISO_URL`.
5. Em **Actions → Backup do banco → Run workflow**, rode uma vez. Baixe o arquivo na pasta
   `.soleira\backup\teste` e rode `testar.ps1`: ele mostra só totais. Repita de tempos em tempos.
6. Se uma execução falhar, o GitHub manda e-mail para quem criou o agendamento. Confira em **Settings → Notifications → Actions**.

## Recuperar

No Git Bash, com o PostgreSQL 17 ou mais novo instalado (`pg_restore` e `psql` no PATH).

1. Baixe a cópia mais recente em **Actions** do `soleira-backup` e confira: `sha256sum -c soleira-....sha256`.
2. Abra: `./abrir.sh soleira-....dump.cms ~/.soleira/backup/chave-privada.pem banco.dump`
3. Crie um projeto novo no Supabase, em São Paulo. Não restaure por cima do antigo.
4. Aplique as tabelas: `npx supabase db push --remote=<endereço do projeto novo> --dry-run` e, se estiver certo, sem o `--dry-run`.
5. Restaure: `DESTINO_URL="postgresql://..." ./restaurar.sh banco.dump`. Ele se recusa a mexer num banco que já tem contas.
6. Confira: `psql "$DESTINO_URL" -XAt -f conferir.sql`. Se o banco antigo ainda abrir, rode nele também e compare.
7. No projeto novo, desligue o cadastro aberto (Authentication → Sign In / Providers), publique a função `conta` e os segredos dela.
8. Troque `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` na Vercel, publique de novo e teste o login.
9. Apague o `banco.dump`: ele tem prontuários legíveis.

Quem usa verificação em duas etapas pode ter de ativá-la de novo; os códigos de recuperação resolvem.

## Ensaiar

Repita a cada mudança nas tabelas, sempre com o banco **de teste**:

```bash
psql "$URL_DO_TESTE" -XAt -f conferir.sql > origem.txt
BANCO_URL="$URL_DO_TESTE" ./fazer.sh certificado.pem saida
./ensaio.sh saida/soleira-....dump.cms chave-privada.pem origem.txt
```

O ensaio sobe um PostgreSQL descartável, aplica as migrações, restaura, compara tabela por tabela e confere o RLS.
