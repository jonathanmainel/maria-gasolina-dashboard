# Comparação global e ritmo do mês

## Integração

A branch `feat/dashboard-comparison-and-monthly-pacing` parte de `04dde0e`, head do PR #31 que contém o PR #30 em `36b60ad`. Na abertura deste trabalho, ambos estavam abertos e a `main` estava em `04953cc`. O PR usa `feat/dashboard-commercial-front-classification` como base. Depois que os dois PRs anteriores estiverem integrados, confira o conteúdo da `main` e retargete este PR. Caso a integração seja feita por squash ou rebase, reaplique apenas os commits desta etapa sobre a nova `main` e confira o diff. [PR #30](https://github.com/jonathanmainel/maria-gasolina-dashboard/pull/30) · [PR #31](https://github.com/jonathanmainel/maria-gasolina-dashboard/pull/31)

## Comparações

O contexto de comparação recebe o intervalo efetivamente resolvido por `comparisonPeriod`. A comparação MTD usa os mesmos dias do mês anterior até o último dia disponível. Outros recortes usam o intervalo anterior de mesma duração. A referência mostra o valor e as datas no formato `de 01/11 a 15/11` ou `em 29/11`, com o ano quando os intervalos envolvem anos diferentes. Um zero observado pode aparecer como referência. Sem denominador para calcular a variação, o percentual e a seta ficam ausentes.

O controle remove a comparação temporal da renderização na navegação e na apresentação. Tendências continua comparando as metades do recorte. A comparação entre frentes de Places, os avisos e os minigráficos do recorte permanecem independentes do controle.

## Ritmo do mês

O bloco executivo e seus slides aparecem somente no preset explícito `Este mês`. O mapa ocupa a largura disponível quando o bloco está oculto. O relógio de Brasília do PR #30 continua atualizando o MTD à meia-noite.

O realizado usa os mesmos totais dos cards executivos, incluindo hoje. A verba usa o investimento atribuído às frentes. Leads de Places usam o consolidado do PR #31, e Expansão usa Franquias. O percentual de atingimento divide o realizado acumulado pela meta mensal positiva. A barra é limitada a 100% e o texto mantém o percentual observado. Exceder verba recebe a indicação de limite excedido.

A média para projeção considera apenas datas encerradas em Brasília e confirmadas para todas as contas ativas de Meta Ads e Google Ads. A lista de contas vem do status de sincronização existente. A confirmação exige uma linha em `dashboard_daily_metrics` gravada depois do encerramento daquela data e conciliada com a alocação diária por conta. Verba e leads são confirmados separadamente. A conciliação usa tolerância inferior a 1,1 centavo para investimento e a uma milionésima para conversões, com zero exigindo confirmação explícita. Dias que não atendem aos critérios ficam fora do cálculo e a interface mostra o número de dias usados. A consulta adicional é somente leitura e segue a invalidação das leituras de mídia.

A projeção é a média dos dias confirmados multiplicada pelos dias do mês. O desvio compara essa projeção à meta e usa tolerância relativa de 5%, inclusive nos limites. Abaixo do ritmo de verba é amarelo. Acima do ritmo de verba é vermelho. Para leads, abaixo é vermelho, e no ritmo ou acima é verde. No primeiro dia ou sem cobertura confirmada, a interface omite status e projeção. Uma meta ausente, igual a zero ou inválida impede atingimento e status. Quando os dados permitem, a projeção ainda pode ser exibida como valor independente da meta.

## Metas e homologação

As chaves `leads_condominium` e `leads_franchise` preservam os valores gravados. A primeira agora é a referência do consolidado de Places. O painel de metas indica essa mudança para revisão operacional. O pacing executivo usa metas efetivamente cadastradas. A demonstração usa seus valores ilustrativos. Posts e Stories preservam os registros manuais e mostram atingimento quando calculável, sem projeção por dia.

A consulta somente leitura em novembro de 2026 encontrou 30 linhas por plataforma nas contas ativas, todas gravadas após o dia e conciliadas com a granularidade de campanha para investimento e leads. A conciliação efetiva do painel usa as parcelas do dashboard após a classificação. Contas novas, lacunas antigas e divergências da granularidade de anúncio podem reduzir os dias usados. Em uma sessão operacional de homologação, confira os dias confirmados no início do mês, os totais de Places e Expansão e os rótulos de metas. A implantação usa os contratos e permissões já existentes e não acrescenta migração.

Os testes de navegador cobrem o exemplo de R$ 480,00 realizados e projeção de R$ 11.780,00, comparação habilitada e desabilitada, mudança de preset, apresentação, desktop, tablet e mobile. Os casos legados de CRM e Orgânico foram alinhados às mensagens já existentes na base, mantendo as verificações de dados ausentes e de identificação de demonstração.
