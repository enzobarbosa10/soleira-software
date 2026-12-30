// Resposta padrão das ações de formulário.
// "confirmar" não é erro: mostra a pergunta, um botão que envia de novo com confirmado=valor e outro que desiste.
export type Pergunta = { pergunta: string; botao: string; valor?: string; desistir?: string; perigo?: boolean };
export type Estado = { erro?: string; ok?: string; confirmar?: Pergunta; vez?: number };

export const inicial: Estado = {};

export const falha = (erro: string): Estado => ({ erro, vez: Date.now() });
export const sucesso = (ok: string): Estado => ({ ok, vez: Date.now() });
export const perguntar = (confirmar: Pergunta): Estado => ({ confirmar, vez: Date.now() });

export const ERRO_GERAL = "Não foi possível salvar agora. Confira sua conexão e tente de novo.";
