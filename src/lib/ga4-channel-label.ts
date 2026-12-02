const channelLabels: Record<string, string> = {
  "Paid Search": "Pesquisa paga",
  "Paid Social": "Redes sociais pagas",
  Direct: "Tráfego direto",
  "Organic Search": "Pesquisa orgânica",
  "Organic Social": "Redes sociais orgânicas",
  "Cross-network": "Multirrede",
  Referral: "Referência",
  Display: "Display",
  Email: "E-mail",
  "Organic Video": "Vídeo orgânico",
  "Paid Video": "Vídeo pago",
  "Organic Shopping": "Shopping orgânico",
  "Paid Shopping": "Shopping pago",
  "Paid Other": "Outras mídias pagas",
  Affiliates: "Afiliados",
  Unassigned: "Não atribuído",
  SMS: "SMS",
  Audio: "Áudio",
  "Mobile Push Notifications": "Notificações push",
  "(not set)": "Não definido",
};

export function ga4ChannelLabel(channel: string): string {
  return Object.hasOwn(channelLabels, channel) ? channelLabels[channel] : channel;
}
