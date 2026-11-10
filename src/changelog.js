// Histórico de versões mostrado em Configurações > Novidades e, uma vez, depois
// de cada atualização. Mais recente primeiro. Escreva o que a pessoa nota, não
// o que mudou no código. Ao publicar uma versão nova, acrescente a entrada aqui.
export const CHANGELOG = [
  {
    version: "1.2.37",
    date: "2026-11-10",
    title: "Quebra de linha e formatação",
    items: [
      "Agora dá para quebrar linha no chat: Shift+Enter pula para a linha de baixo e Enter envia. Vale para o chat normal e para o chat da call, e a caixa cresce com o texto.",
      "A formatação funciona de verdade: **negrito**, *itálico*, __sublinhado__, ~~riscado~~, `código`, blocos de código, > citação, listas com - e títulos com #.",
      "Arquivos grandes demais (acima de 10 MB, 8 MB para fotos) agora são recusados com um aviso, em vez de fechar a call e reiniciar o app."
    ]
  },
  {
    version: "1.2.36",
    date: "2026-11-09",
    title: "Fotos, vídeos e áudios no chat",
    items: [
      "Corrigido: foto colada (Ctrl+V) e arquivos enviados em conversas protegidas agora aparecem de verdade, com Salvar e Abrir funcionando. Fotos que já tinham sido enviadas com defeito voltam a abrir.",
      "Áudios e vídeos enviados têm um player novo, no estilo do tema do app: tocar/pausar, barra de progresso, velocidade, volume e tela cheia.",
      "Spoiler: a foto (ou vídeo) aparece borrada no formato original; clique para revelar e use o botão do olho para esconder de novo."
    ]
  },
  {
    version: "1.2.35",
    date: "2026-11-09",
    title: "Política de Privacidade 1.1",
    items: [
      "A Política de Privacidade e os Termos de Uso foram atualizados para explicar a proteção de ponta a ponta. O app pede para você ler e aceitar uma vez.",
      "Se um dia uma versão ficar antiga demais para funcionar, o app avisa e atualiza com um clique, em vez de dar erros."
    ]
  },
  {
    version: "1.2.34",
    date: "2026-11-09",
    title: "Servidores protegidos de ponta a ponta",
    items: [
      "Mensagens, fotos, arquivos e enquetes dos canais de servidor agora também são cifrados no seu PC: só quem é membro consegue ler. O cadeado verde aparece no topo do canal.",
      "Quem entra no servidor recebe as chaves sozinho e vê o histórico normalmente.",
      "Quem sai ou é removido não consegue ler o que for dito depois.",
      "Tudo automático: não precisa verificar nada nem guardar chaves. Se aparecer o aviso para confirmar a senha, é uma vez só."
    ]
  },
  {
    version: "1.2.33",
    date: "2026-11-09",
    title: "Mensagens diretas protegidas de ponta a ponta",
    items: [
      "Mensagens, fotos e arquivos das conversas diretas agora são cifrados no seu PC: só você e a outra pessoa conseguem ler. O cadeado verde no topo da conversa mostra quando ela está protegida.",
      "Tudo acontece sozinho: não precisa verificar nada nem guardar chaves.",
      "Quem entrou antes desta atualização e continua logado confirma a senha uma única vez, num aviso dentro da conversa.",
      "Baixar meus dados também abre as mensagens protegidas no seu PC."
    ]
  },
  {
    version: "1.2.32",
    date: "2026-11-09",
    title: "Login mais seguro",
    items: [
      "Sua senha não sai mais do seu PC: o app manda ao servidor só uma chave feita a partir dela.",
      "Cada conta ganha as chaves que vão proteger as mensagens de ponta a ponta nas próximas versões. Não precisa fazer nada.",
      "Contas antigas passam para o novo login sozinhas, no próximo login ou ao confirmar a senha.",
      "Novo \"Esqueci minha senha\" na tela de login: um código chega no seu e-mail e você cria uma senha nova.",
      "Em \"Contas neste dispositivo\", o × remove uma conta (e as chaves dela) deste PC."
    ]
  },
  {
    version: "1.2.31",
    date: "2026-11-09",
    title: "Fotos na call do servidor",
    items: [
      "O ícone do servidor mostra até 3 fotinhas de quem está na call, empilhadas no canto superior direito.",
      "Saiu o ícone verde de volume do canto do servidor."
    ]
  },
  {
    version: "1.2.30",
    date: "2026-11-09",
    title: "Call, ícone do servidor e acabamentos",
    items: [
      "Quem fecha o app (ou perde a conexão) sai sozinho da call, sem ficar aparecendo nela.",
      "Ícone do servidor com a foto de quem está em call no canto superior direito.",
      "O ícone do servidor não pode mais ser arrastado com o mouse.",
      "Listas de opções (como o tipo de feedback) com letra legível em todos os temas.",
      "Novidades mostra só as 3 últimas atualizações."
    ]
  },
  {
    version: "1.2.29",
    date: "2026-11-09",
    title: "Feedback, novidades e transmissão",
    items: [
      "Novo botão de Feedback e sugestões nas Configurações: a mensagem chega só para o administrador do Huddle.",
      "Nova aba Novidades com o histórico de tudo que mudou, e um aviso depois de cada atualização.",
      "Rolagem da Política de Privacidade e dos Termos mais fluida.",
      "Transmissão de tela: o app avisa quando a aceleração de hardware está desligada (ela limita a 60/120 FPS) e liga com um clique.",
      "O app registra no log, a cada transmissão, quantos quadros por segundo foram capturados e enviados."
    ]
  },
  {
    version: "1.2.28",
    date: "2026-11-09",
    title: "Leitor de Política e Termos",
    items: [
      "Política de Privacidade e Termos de Uso em um card com abas, barra de progresso e rolagem.",
      "Corrigido um erro de estilo que desarrumava a tela Privacidade e dados, o cronômetro da call e as linhas do tema Kamui."
    ]
  },
  {
    version: "1.2.27",
    date: "2026-11-08",
    title: "Privacidade e dados (LGPD)",
    items: [
      "Política de Privacidade e Termos de Uso, com aceite no cadastro (18 anos ou mais).",
      "Configurações > Privacidade e dados: baixar todos os seus dados, excluir a conta e ocultar o seu IP nas chamadas.",
      "Mensagens, enquetes e anexos criptografados no servidor; backups criptografados.",
      "Login salvo no PC protegido pelo cofre do Windows.",
      "Som quando alguém entra na call do servidor e cronômetro hh:mm:ss ao lado do nome da call."
    ]
  },
  {
    version: "1.2.26",
    date: "2026-11-07",
    title: "Volta ao motor estável",
    items: ["Corrigida a tela branca ao abrir (o app voltou a usar o motor anterior).", "A foto vira a tela na call da DM."]
  },
  {
    version: "1.2.25",
    date: "2026-11-07",
    title: "Call da DM, GIFs e FPS",
    items: ["Tela na call da DM.", "Ajustes no FPS da transmissão.", "GIFs da KLIPY.", "Sem eco da própria voz."]
  },
  {
    version: "1.2.24",
    date: "2026-11-06",
    title: "Tema desde a abertura",
    items: ["O tema certo aparece desde a primeira tela.", "Amigo só pelo @username exato.", "Linhas divisórias do tema Kamui."]
  },
  {
    version: "1.2.23",
    date: "2026-11-06",
    title: "Abertura, fixadas e enquadramento",
    items: [
      "Tela de abertura do Huddle.",
      "Mensagem fixada.",
      "Enquadrar a imagem do servidor.",
      "Modo economia de memória travado em um limite fixo."
    ]
  },
  {
    version: "1.2.22",
    date: "2026-11-05",
    title: "GIFs e membros",
    items: ["GIFs sempre rodando.", "Emoji instantâneo.", "Membros organizados por cargo.", "Atualização sem tela branca."]
  },
  {
    version: "1.2.16",
    date: "2026-11-04",
    title: "Segurança nas atualizações",
    items: ["Atualizações assinadas: o app só instala versões oficiais.", "Modo seguro na abertura e menos alertas de antivírus."]
  },
  {
    version: "1.2.11",
    date: "2026-11-02",
    title: "Agora é Huddle",
    items: ["O app foi renomeado para Huddle, com instalador em janela."]
  }
];

export function changelogSince(version) {
  const toNum = (v) => String(v || "0").split(".").map((n) => Number(n) || 0);
  const newer = (a, b) => {
    const x = toNum(a);
    const y = toNum(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  return CHANGELOG.filter((entry) => newer(entry.version, version));
}
