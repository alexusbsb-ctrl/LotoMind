# LotoMind

Sistema Lotérico Avançado para Windows, com operação local e sem serviços pagos ou conexão obrigatória. A prévia web usa o mesmo painel; o aplicativo Windows inclui a página e seus arquivos.

## Conteúdo

- Importação de arquivos Excel `.xlsx` / `.xls` e `.ods`.
- Conferência das apostas feitas: as apostas ficam nas abas `Jogo_Lotofacil` (15 a 20 dezenas por linha) e `Jogo_Lotomania` (50 dezenas por linha), abaixo de uma linha de cabeçalho; você digita o resultado sorteado e vê os pontos de cada aposta, com destaque para as faixas de prêmio.
- Quatro estatísticas: frequência das dezenas, atraso em concursos, distribuição pares/ímpares e faixas de soma.
- Agrupamento por semelhança da distribuição em linhas e colunas dos quadros 5×5 e 10×10.
- Exportação de todos os jogos classificados nas planilhas `Lotofácil_AG` e `Lotomania_AG`, sem apagar as planilhas originais.
- Geração da **quantidade de jogos que você escolher** (1 a 500, padrão 20) por modalidade: 15 dezenas na Lotofácil e 50 na Lotomania, ranqueados pela quantidade de concursos históricos acertados: 13 pontos ou mais na Lotofácil e 20 pontos na Lotomania.
- Exportação dos jogos gerados nas novas planilhas `Lotofacil_Max` e `Lotomania_Max`, com ranking, dezenas, quantidade e lista dos concursos acertados (na Lotofácil, também quantos fizeram 15, 14 e 13 pontos).
- Simulação de sorteio com Matter.js: gravidade, massa associada à frequência histórica, colisões e agitação. É experimental, não reproduz o sorteio oficial e não prevê resultados.
- A última planilha importada fica salva no dispositivo com IndexedDB; fechar e reabrir o aplicativo recupera essa cópia.

## A planilha Loto

Abra o arquivo `Loto.xlsx`, como o modelo em `examples/Loto.xlsx`:

| Planilha | Colunas | Conteúdo de cada linha |
| --- | --- | --- |
| Lotofacil (ou Lotofácil) | A–O | 15 dezenas distintas de 01 a 25 |
| Lotomania | A–T | 20 dezenas distintas de 00 a 99 |
| Jogo_Lotofacil | A–T | Uma aposta feita: 15 a 20 dezenas distintas de 01 a 25 |
| Jogo_Lotomania | A–AX | Uma aposta feita: 50 dezenas distintas de 00 a 99 |

- Uma linha corresponde a um concurso. Coloque o histórico em ordem cronológica, do mais antigo para o mais recente.
- Cabeçalhos e linhas inválidas são ignorados e o total de linhas ignoradas é informado. Uma célula vazia **não** equivale à dezena 00.
- Como não há coluna de identificação na estrutura solicitada, `Concurso` é a posição sequencial de cada jogo válido importado, não um identificador oficial extraído de outra coluna.
- A Lotomania armazena 00 internamente como a célula 100 do quadro; a tela e o Excel mostram 00/0. O quadro é organizado de 01 até 99, com 00 na última célula. A soma considera 00 como zero.
- O exemplo do painel gera dados **fictícios**, não resultados oficiais. O arquivo incluído em `examples/Loto.xlsx` contém o histórico fornecido com este projeto.

## Jogos pela pontuação máxima

Selecione a loteria e informe a **Quantidade de jogos** e clique em **Gerar**. O ranking usa primeiro a quantidade de concursos com 13 pontos ou mais na Lotofácil ou 20 na Lotomania; as faixas de pontuação desempatam. Na Lotofácil, os concursos da base são todos diferentes, então um jogo de 15 dezenas só faria 15 pontos em 1 concurso; por isso contam os concursos com 13, 14 ou 15 pontos. A busca é exata: confere todos os jogos a até duas trocas de cada sorteio. Cada jogo gerado acerta pelo menos 6 concursos e nenhum concurso é contado em dois jogos. Com a base de 3.851 concursos, o melhor jogo faz 13+ pontos em 21 concursos, 20 jogos saem com 18 a 21 concursos cada, e 500 jogos saem com 6 concursos cada. Na Lotomania, um jogo só faz 20 pontos em um concurso quando contém as 20 dezenas sorteadas; por isso a busca agrupa concursos cujas dezenas, somadas, cabem em 50 números. Cada jogo cobre um grupo diferente: nenhum concurso acertado por um jogo é repetido em outro. Com a base de 3.009 concursos, os 20 jogos fazem 20 pontos em 6 concursos cada (120 concursos distintos). Com essa mesma base, pedidos de até 100 jogos saem todos com 6 concursos; perto de 158 jogos os grupos de 6 concursos livres acabam e os jogos seguintes passam a acertar 5, o que a tela informa no resumo. A conferência exaustiva de todas as combinações dessa base mostra que 6 é o máximo possível para 50 dezenas.

Clique em **Exportar Excel** para baixar `Loto_com_jogos_maximos.xlsx`. A cópia inclui `Lotofacil_Max` e/ou `Lotomania_Max`, conforme as modalidades já geradas, sem apagar os concursos nem os agrupamentos. Os resultados descrevem o passado e não garantem prêmios futuros.

## Agrupamento

Cada jogo recebe um vetor com as contagens por linha e coluna do quadro. O agrupamento usa k-means determinístico, com inicialização por pontos mais distantes. A quantidade escolhida é um máximo: perfis idênticos podem resultar em menos grupos. Cada jogo pertence exatamente a um grupo; os grupos são numerados do maior para o menor.

`Exportar agrupamentos` baixa uma **cópia** de Loto com as duas planilhas `_AG`, contendo grupo, quantidade de jogos, concurso sequencial, dezenas e perfis de linhas/colunas. O navegador não sobrescreve silenciosamente seu arquivo original. Salve a cópia no lugar desejado.

## Compilar no GitHub — somente Windows x64

1. Coloque o conteúdo deste projeto em um repositório GitHub, preservando a pasta oculta `.github`.
2. Abra **Actions → Build LotoMind (Windows) → Run workflow**. O processo também executa a cada envio de alterações.
3. O GitHub instala as dependências, executa os testes, gera a página estática e empacota com Electron.
4. Ao terminar, baixe o artefato **LotoMind-win32-x64**.
5. Extraia **todo** o ZIP e abra `LotoMind.exe`. Não mova apenas o executável: as outras pastas fazem parte do aplicativo.

O pacote é portátil e não assinado, não um instalador. O Windows pode mostrar o aviso de editor desconhecido. Não há compilação para macOS ou Linux. Esta entrega inclui o **projeto-fonte preparado**; a compilação final do executável acontece no seu GitHub e não foi executada lá durante esta entrega.

As dependências precisam de internet durante a compilação. Depois de empacotado, o aplicativo não depende de fontes, scripts ou serviços externos.

## Desenvolvimento e testes

Requisitos: Node.js 22+ e Bun.

```sh
bun install --frozen-lockfile
bun run dev
bunx vitest run --maxWorkers=2
```

## Limitações

- Estatísticas e simulações não aumentam nem garantem chances de prêmio.
- Conferência valida apostas Lotofácil de 15 a 20 dezenas e Lotomania de 50 dezenas. Não calcula valores de prêmios.
- Salvar no dispositivo depende de espaço disponível. Use a exportação Excel como cópia de segurança.
- O ZIP do projeto não contém dependências instaladas, arquivos compilados ou metadados do repositório.
