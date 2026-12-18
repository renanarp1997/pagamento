# One Blond — terceira auditoria

## Escopo e resultados

Correções de apresentação dos relatórios, responsividade e integridade dos backups. Nenhuma alteração no cálculo da remuneração. Os 45 testes existentes foram preservados e seis foram adicionados. Os 51 passaram, assim como ESLint, TypeScript e o build de produção. O build informou que a base do Browserslist está desatualizada.

### PDF e exportações

O calendário agora divide a altura disponível entre quatro, cinco ou seis linhas, deixando 7 mm livres antes do rodapé. O cabeçalho usa o arquivo logo.png do projeto. A tabela tem larguras definidas, quebra de texto e cabeçalho repetido. Os cartões ajustam o tamanho do texto à largura disponível. A análise e os destaques agora dividem uma página e os empates incluem todos os líderes.

No cenário de agosto de 2026, com seis linhas de calendário e uma observação longa sem espaços, o PDF passou de dez páginas para três. Os valores de R$ 188,00 em cada quinzena e R$ 376,00 no mês coincidiram nas saídas. O empate entre segunda e terça foi confirmado no texto e na renderização. Os sete CSV apresentaram 31 datas e o mesmo SHA-256. O PNG usa uma cópia do relatório de 860 px de largura para preservar a legibilidade em celulares.

O teste de estresse usou 31 observações longas e valores altos. O PDF gerou seis páginas, com os 31 marcadores de fim presentes. A área do rodapé foi conferida com PDF.js. A imagem de 860 × 13.634 pixels incluiu o resumo final. Os arquivos são sintéticos.

### Playwright

A execução utilizou um build de produção local no Edge com Playwright, nas larguras de 320, 360, 390, 414, 768, 1024 e 1920 pixels. Foram verificadas as rotas /, /setup, /settings, /calculator, /history e /annual. A rodada incluiu os temas claro e escuro, os formulários de pagamento, o conversor, os calendários semanal, quinzenal e mensal, o histórico expandido, a edição individual, faltas, feriados, edição em lote, limpeza, desfazer, importação e exportação. O teste gerou PDF, PNG e CSV em cada largura.

A observação sem espaços expandia o cartão do histórico para quase quatro mil pixels. Foram corrigidos a largura das colunas e o fluxo do texto. Também foram ajustados os controles dos dias e a rolagem interna dos diálogos. Na rodada final não foram detectados estouros horizontais nos elementos verificados nem erros no console. A rolagem interna do gráfico anual foi mantida. A revisão visual foi amostral em navegador, sem aparelhos físicos ou impressão em papel.

### Backup

A importação verifica o formato do arquivo, escalas e meios períodos, datas, configurações, referências a feriados e versões do histórico. A mesclagem protege dados locais em conflito e guarda o mês importado no histórico, evitando versões repetidas. Identificadores iguais com conteúdos divergentes interrompem a importação. A restauração por substituição continua exigindo confirmação e a recuperação após falha de gravação foi testada. Arquivos truncados e incompletos foram recusados no navegador. A restauração do cenário com 31 observações recuperou os 31 registros.

---

# Auditorias anteriores

# One Blond — segunda auditoria de 18/12/2026

## Resultados da segunda quinzena de dezembro de 2026

| Registro no Natal além dos 11 dias inteiros | Dias trabalhados | Total verificado |
|---|---:|---:|
| Pendente | 11 | R$ 1.034,00 |
| Inteiro normal | 12 | R$ 1.128,00 |
| Inteiro dobrado | 12 | R$ 1.222,00 |
| Meio período normal | 12 | R$ 1.079,00 |
| Não trabalhou, sem pagamento | 11 | R$ 1.034,00 |
| Meio período dobrado | 12 | R$ 1.124,00 |
| Inteiro com valor personalizado de R$ 123,45 | 12 | R$ 1.157,45 |
| Inteiro sem pagamento | 12 | R$ 1.034,00 |

## Problemas corrigidos

- Os feriados automáticos eram considerados não trabalhados e ignorados até em seleções explícitas. Agora começam pendentes. Marcar dias úteis exclui feriados. Marcar todos inclui feriados pendentes pela tarifa normal. Selecionar um feriado individualmente permite escolher jornada e forma de pagamento distintas.
- A diária de R$ 94 e o meio de R$ 45 são independentes. Um feriado trabalhado sem remuneração conta como presença. Um feriado explicitamente dispensado não entra nos dias previstos. A presença considera a escala. Trabalho extra fora da escala entra no valor e na contagem de trabalho.
- O fechamento preserva a configuração do feriado. Fechamentos antigos que pagavam zero por feriado não trabalhado permanecem protegidos. A reabertura usa as tarifas vigentes.
- O percentual mensal tinha um denominador diferente do exibido nos relatórios. A presença agora usa os dias previstos. A contagem de trabalho inclui os dias extras.
- A importação valida datas, chaves duplicadas, histórico, tarifas e configurações antes da substituição. A mesclagem protege configurações locais e evita duplicar versões pelo identificador. O tema é atualizado após restauração. A gravação de um dia com erro mantém o editor aberto.
- Foram ajustados contraste, nomes acessíveis, foco pelo teclado, gráfico anual em telas estreitas e o ícone da página.

## Evidências locais

- Node 24.14.0 e Next.js 16.2.9. 40 testes passaram, incluindo 18 novos. ESLint e TypeScript sem erros. Build de produção concluído com oito páginas estáticas. Aviso de base de navegadores desatualizada.
- As quatro modalidades foram testadas no cálculo. No Edge sem interface gráfica com Playwright, a quinzena foi verificada por teclado, clique, seleção em massa e recarga após cada um dos cinco cenários principais.
- O Edge exportou e restaurou um backup JSON em perfil isolado. Após reajustar a diária para R$ 200, o total com Natal dobrado permaneceu R$ 1.222,00 no período fechado e passou para R$ 2.600,00 na reabertura. Restaurar a versão anterior ao valor personalizado recuperou R$ 1.079,00.
- Calculadora, histórico, anual e CSV confirmaram R$ 1.222,00. O texto extraído do PDF de cinco páginas confirmou o total, R$ 188,00 e o pagamento dobrado. A prévia PNG de 858 × 3716 pixels mostrou o total e a linha do Natal. A verificação dos arquivos foi amostral.
- Em 360, 768 e 1366 pixels, calculadora, ajustes, histórico e anual não apresentaram estouro horizontal. O axe não apontou violações nas 12 combinações finais, incluindo tema escuro em 768 pixels. Console sem erros na última rodada. O evento de carregamento local ocorreu entre 25 e 42 ms. Essas medições não representam desempenho em produção ou em celulares físicos.
- Os testes de importação cobriram mesclagem repetida, rejeição de dados inválidos e falha simulada de armazenamento com recuperação.

## Limites e publicação

A auditoria não recupera tarifas ausentes de backups antigos. O armazenamento continua local ao navegador. Recomenda-se exportar o backup antes de trocar de dispositivo. O arredondamento continua por diária, sem rateio de centavos residuais. Os testes automáticos de acessibilidade não substituem uma avaliação com leitores de tela e aparelhos físicos.

Esta cópia chegou sem histórico Git, origem remota ou vínculo da Vercel. A validação foi local. Envio e deploy dependem da identificação e do acesso aos projetos corretos.

---

## Registro histórico da primeira rodada

As regras e os resultados da segunda auditoria acima substituem os anteriores quando houver divergência.

## Correções e verificação local

18 de dezembro de 2026

## Diagnóstico e correções

| Área | Causa | Correção |
| --- | --- | --- |
| Calendário | O status gravado podia indicar trabalho mesmo em feriados não trabalhados. A marcação em massa usava segunda a sexta de forma fixa. | Cada data combina registro, feriado, falta, ajuste e tarifa. As ações rápidas respeitam a escala, preservam faltas e ignoram feriados. O trabalho em feriado é configurado no próprio dia. |
| Dinheiro | Valores em reais eram somados com ponto flutuante. Entradas negativas podiam perder o sinal. | Valores em centavos inteiros durante o cálculo, validação de moeda, desconto limitado e divisor positivo. A diária é arredondada antes da soma. |
| Histórico | A versão anterior era exibida com a tarifa atual. O anual podia usar o último resumo de uma alteração antiga. | As versões novas armazenam as tarifas. O fechamento protege as datas selecionadas e a reabertura libera o recálculo. O anual usa os registros vigentes e as tarifas preservadas. |
| Backup | A mesclagem podia reinterpretar trabalho importado pela tarifa local. | Tarifas preservadas por data, proteção dos dias fechados locais, validação da estrutura e tentativa de reversão em caso de falha de gravação. |
| Estatísticas | Faltas e feriados entravam nas folgas. A presença usava todos os dias corridos. | Categorias separadas. A presença usa dias previstos na escala, excluindo feriados. Meio período conta como presença. Trabalho extra entra no total e não eleva a presença acima de 100%. |
| Exportações | O PDF multiplicava contagens pelas tarifas atuais e os relatórios exibiam códigos internos. | O PDF, a imagem e o CSV consomem os mesmos lançamentos e subtotais. Pagamentos sem trabalho são separados. O relatório continua mensal. |
| Navegação e tela | Lista de anos fixa, semanas cortadas na mudança de mês e textos truncados. | Anos anteriores, semanas completas de domingo a sábado, ajuste das grades e rótulos. A seleção é limpa ao navegar. |
| Atualização e desempenho | A lista de meses observava só os nomes das chaves, e o relatório era calculado mesmo fechado. | Atualização pelo conteúdo salvo, geração sob demanda e reutilização do formatador de moeda. |

## Verificação

- Node.js portátil 24.14.0, dependências do arquivo de lock instaladas com npm ci.
- npm test passou nos 22 testes. Há cobertura de fechamento, reajustes, feriados, faltas, meios períodos, descontos, arredondamento, backups, meses de 28 a 31 dias e mudança de ano.
- npm run lint terminou sem erros ou avisos. npm run build concluiu com TypeScript e oito páginas estáticas geradas.
- No Edge headless com Playwright, a marcação dos dias úteis de 16 a 31/12/2026 resultou em 11 dias inteiros, R$ 1.034,00 e 100% de presença. Diária de R$ 94,00, meio período de R$ 45,00 e Natal sem pagamento.
- No mesmo navegador, após um reajuste, o valor fechado permaneceu em R$ 1.034,00. A reabertura atualizou para R$ 2.200,00. O formulário bloqueou 17 dias na quinzena.
- Calculadora, histórico, anual e ajustes foram medidos em 360, 768 e 1366 pixels de largura, com tema escuro em 768. Sem estouro horizontal detectado nas telas verificadas.
- Downloads gerados para dezembro de 2026 em CSV, PDF e PNG. A regressão confere o conteúdo do CSV e os dados compartilhados. PDF e PNG foram verificados pela geração dos arquivos, sem inspeção visual completa.

## Compatibilidade e decisões

Os dados antigos permanecem no navegador. O código antigo usava O tanto para folga quanto para dia não preenchido. Registros O continuam como folga. Dias novos e limpos passam a pendentes. Não é possível reconstruir com certeza tarifas antigas que nunca foram registradas. A importação usa a tarifa do backup quando disponível. Para manter valores de períodos abertos antes de reajustar, use Fechar período.

A média por dia trabalhado considera os pagamentos dos dias trabalhados. A média por dia corrido inclui todos os pagamentos. A diária é arredondada ao centavo mais próximo. Por exemplo, R$ 100,00 em três diárias de R$ 33,33 somam R$ 99,99. Não há distribuição automática do centavo residual.

## Arquivos de implementação e testes

- app — annual/page.tsx, calculator/page.tsx, history/page.tsx, settings/page.tsx.
- components — BackupManager.tsx, BulkEditModal.tsx, DayCard.tsx, DayConfigurationModal.tsx, ExportModal.tsx, HistoryCard.tsx, MonthSelector.tsx, PaymentSettingsForm.tsx, StatsChart.tsx, SummaryCard.tsx.
- hooks — useMonthPayment.ts, usePaymentHistory.ts, usePaymentSettings.ts, useSavedMonths.ts.
- lib — annual-summary.ts, backup.ts, constants.ts, data-actions.ts, date.ts, day-value.ts, export.ts, format.ts, payment-history.ts, payments.ts, pdf-report.ts.
- Tipos e configuração — types/payment.ts e tsconfig.json.
- Testes — tests/features.test.ts e tests/financial.test.ts.
