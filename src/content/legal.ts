// Dados que só o dono da Soleira tem. Este é o ÚNICO lugar para preencher: rodapé, tela de entrar,
// pedido de convite, /privacidade e /termos leem daqui.
// Enquanto algum estiver vazio, ou faltar a revisão, as páginas legais mostram o aviso de versão preliminar.
export const LEGAL = {
  // Pessoa ou empresa responsável pelo serviço
  responsavel: "",
  // CPF ou CNPJ do responsável
  documento: "",
  // Cidade e estado do responsável. Ex.: "Campinas/SP"
  cidadeUf: "",
  // E-mail de suporte: dúvidas, senha e pedidos sobre dados. Vazio = o link fica escondido.
  emailSuporte: "",
  // Encarregado pelos dados, o DPO (LGPD, art. 41): nome e contato
  encarregado: "",
  // Por quanto tempo algo fica guardado depois de encerrar a conta. Complete a frase "Prazo de guarda: ..."
  prazoGuarda: "",
  // Mude para true só depois que um advogado revisar os dois textos
  revisadoPorAdvogado: false,
};

// Cópia de segurança automática. Mude para true SÓ depois de cumprir backup/LEIAME.md: agendamento ligado
// na produção e uma cópia real aberta com a sua chave (feito em 29/12/2026). Se o agendamento parar, volte para false. Landing, dúvidas, privacidade e termos acompanham.
export const COPIA_AUTOMATICA: boolean = true;

// Data da última mudança nos textos
export const ATUALIZADO_EM = "29 de dezembro de 2026";

export const PRELIMINAR = Object.values(LEGAL).some((v) => !v);
