import { describe, expect, it } from "vitest";
import { ga4ChannelLabel } from "./ga4-channel-label";

describe("rótulos de canais do GA4", () => {
  it.each([
    ["Paid Search", "Pesquisa paga"], ["Paid Social", "Redes sociais pagas"],
    ["Direct", "Tráfego direto"], ["Organic Search", "Pesquisa orgânica"],
    ["Organic Social", "Redes sociais orgânicas"], ["Cross-network", "Multirrede"],
    ["Referral", "Referência"], ["Display", "Display"], ["Email", "E-mail"],
    ["Organic Video", "Vídeo orgânico"], ["Paid Video", "Vídeo pago"],
    ["Organic Shopping", "Shopping orgânico"], ["Paid Shopping", "Shopping pago"],
    ["Paid Other", "Outras mídias pagas"], ["Affiliates", "Afiliados"],
    ["Unassigned", "Não atribuído"], ["SMS", "SMS"], ["Audio", "Áudio"],
    ["Mobile Push Notifications", "Notificações push"], ["(not set)", "Não definido"],
    ["Canal desconhecido", "Canal desconhecido"], ["constructor", "constructor"],
  ])("apresenta %s como %s", (raw, label) => expect(ga4ChannelLabel(raw)).toBe(label));
});
