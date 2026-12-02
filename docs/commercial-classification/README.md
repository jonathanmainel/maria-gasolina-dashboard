# Classificação comercial por anúncio

O dashboard classificava mídia pela nomenclatura da campanha, por fragmentos equivalentes a `franq` e `cond`. A troca de nome da campanha de Places para `PLACES` excluía parte do histórico do recorte. Os anúncios podiam herdar Condomínios mesmo quando destinados a outras frentes.

A branch deste PR parte de `36b60ad`, head do PR #30 no início do trabalho. O comparativo do PR usa `feat/dashboard-intraday-sync-mtd` como base enquanto o #30 estiver aberto. Após a integração do #30, confira que a `main` contém o seu conteúdo e retargete este PR para `main`. Se o #30 for integrado por squash ou rebase, reaplique apenas os commits de classificação sobre a nova `main` e confira o diff antes de retargetear. A sincronização, a virada de Brasília e o cálculo de datas MTD e personalizadas continuam no contrato do #30. [PR #30](https://github.com/jonathanmainel/maria-gasolina-dashboard/pull/30)

## Regras de classificação

A resolução consulta associações confirmadas por plataforma, conta, tipo e ID. Quando existe mais de uma associação confirmada, prevalece anúncio, conjunto e campanha, nessa ordem. A configuração de associações está inicialmente vazia. Depois, a função examina anúncio, conjunto e campanha. Em cada nível, os identificadores entre colchetes têm prioridade sobre as palavras completas. Capitalização, acentos e separadores são normalizados.

| Identificador | Frente |
|---|---|
| `[COND]` | Condomínios |
| `[EMP]` | Empresas |
| `[ACAD]` | Academias |
| `[HOSP]` | Hospitais |
| `[FRANQ]` | Franquias |
| `[GERAL]` | Geral de Places |

Duas evidências inequívocas em níveis diferentes geram diagnóstico quando divergem. Se o nível decisivo contém sinais contraditórios de mesma prioridade, o resultado fica em Places sem subcategoria quando há evidência de Place e em Não classificado nos demais casos. A expressão legada `FRANQ EM COND` em campanhas Google conserva Franquias e registra o conflito.

A campanha Meta `120251512561500114` tem evidência de ser Places misto. Seu nome histórico com CONDOMINIOS fica registrado, e sua campanha deixa de definir a subcategoria dos anúncios. Os dois anúncios ambíguos apontados na auditoria também ficam protegidos contra a herança de conjunto. Uma evidência inequívoca no próprio anúncio ou uma associação confirmada pode resolver a subcategoria futuramente.

## Agregação e conciliação

O dashboard lê as tabelas diárias existentes pelas políticas de leitura atuais. Para Meta, consulta anúncios nas janelas atual e comparativa. Para Google, usa os totais diários da campanha nas duas janelas e preserva as leituras existentes de grupos, termos e recursos PMax. A paginação usa o ID estável das linhas. A chave de agregação considera plataforma, conta, campanha, data e, nas parcelas, a frente. Os nomes de cada dia servem como evidências históricas. O nome mais recente da campanha dá o rótulo à entidade agregada.

Campanhas homogêneas usam o total da campanha. Quando o Meta reúne frentes diferentes ou tem lacunas no total da campanha, as parcelas vêm dos anúncios. A inferência de campanha mista usa as evidências daquele dia, além do ID auditado. Assim, as datas vizinhas selecionadas no filtro não mudam a classificação daquele dia. Se houver linhas de campanha e anúncios com diferenças, os excedentes de campanha em cada métrica ficam na categoria auxiliar aplicável, sem rateio. Quando o total dos anúncios é maior, o valor observado é preservado e a diferença recebe sinal negativo na conciliação. Uma campanha sem anúncios preserva seu total no nível comercial que puder ser identificado, inclusive créditos e ajustes. Anúncios do Google sem linha de campanha aparecem na conciliação e os totais do canal continuam na granularidade de campanha.

Anúncios, conjuntos e rankings de Meta usam as mesmas atribuições. Um conjunto misto mostra apenas sua parcela na aba da frente. Campos incompletos e diferenças entre os níveis ficam na Visão executiva. A quantidade consolidada de Places inclui as quatro frentes, Geral e Places sem subcategoria. O total atribuído de mídia inclui Places e Franquias. Valores sem categoria comercial reconhecida ficam na conciliação, separados do total atribuído. A tabela Campanhas de Places mostra uma linha por plataforma, conta e campanha.

CPL, CPC, CPM, CTR e conversão são derivados dos totais. Os links são apresentados no recorte Meta quando disponíveis. Conversões fracionárias continuam com até seis casas. Alcance só é preservado quando a medida vem de uma única observação de campanha. Agregados de alcance e frequência ficam indisponíveis porque as tabelas diárias não permitem deduplicar o público.

O objetivo aparece separado da frente. A campanha `120252454201960114` é de reconhecimento em Condomínios e tem R$ 303,21 de investimento e zero leads em novembro. O CPL continua dividindo o investimento total da frente pelos leads dessa mesma frente, como na versão anterior. Esse CPL combinado inclui reconhecimento e pode diferir do CPL de captação. Uma revisão do CPL apenas de captação exige definir o escopo do numerador e do denominador em conjunto.

## Auditoria de novembro de 2026

A consulta somente leitura no Supabase encontrou 235 linhas de campanha e 864 de anúncio em Meta Ads, e 95 linhas de campanha e 210 de anúncio em Google Ads. Na campanha auditada, os 30 dias têm registros nas duas granularidades. Investimento e leads conciliam por dia. O nome histórico responde por R$ 496,95 e 177 leads. O nome atual responde por R$ 767,88 e 217 leads.

| Frente da campanha de captação | Investimento | Leads |
|---|---:|---:|
| Condomínios | R$ 561,90 | 185 |
| Hospitais | R$ 610,62 | 202 |
| Empresas | R$ 0,00 | 0 |
| Academias | R$ 0,00 | 0 |
| Places sem subcategoria confirmada | R$ 92,31 | 7 |
| Total | R$ 1.264,83 | 394 |

A mesma função usada pelo frontend foi executada sobre as 30 linhas diárias de campanha e as 76 de anúncio lidas da campanha auditada. Ela reproduziu a tabela acima, sem diferenças de cobertura. A fixture reproduz os valores da auditoria agrupados nos dois trechos do mês. O teste Playwright usa esses valores em respostas locais e verifica os cards, tabelas, rankings e janelas de leitura reais do app. A verificação com uma sessão operacional deve conferir a campanha nos filtros de Meta Ads, a conciliação, o consolidado e as abas com zero observado ou sem dados no período. Como as plataformas ajustam a atribuição, confira o recorte e a data da leitura ao comparar contra os valores acima.

Este PR usa as tabelas e permissões existentes e pode ser revertido com a versão anterior do frontend. A migração do PR #30 continua sendo uma dependência para leitura da comparação de Site com datas explícitas.
