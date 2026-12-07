# Assistente de Teoria Musical — MVP v0.1

Estúdio em Python + NiceGUI para compor no piano roll e analisar acordes e melodias na nomenclatura do FL Studio.

## Funcionalidades

- Entrada de notas como `C5, Eb5, G5`.
- Modo **Melodia** (a ordem das notas importa) e **Acorde** (notas simultâneas).
- Identificação de estruturas de acordes comuns.
- Comparação com escalas e tonalidades possíveis.
- Contexto tonal manual ou detecção automática inicial.
- Intervalos melódicos e harmônicos.
- Sugestões de próximas notas priorizadas pelas sensações selecionadas.
- Explicações educativas sobre notas do acorde, notas diatônicas e cromatismos.
- Inclusão de uma sugestão na sequência e reanálise.
- Teclado cromático com sustentação, editor de notas com início e duração contínuos, vários compassos e reprodução em loop.

## Compor na grade

### Arranjo em canais

1. No primeiro canal, escolha **Acorde** ou **Harmonia / progressão** e monte a sequência. Clique em **+ Canal de melodia** para abrir outro piano roll na mesma linha do tempo. Os botões dos canais alternam a edição e preservam as notas de cada um durante a sessão.
2. Em **Seguir acorde de**, escolha o canal harmônico de referência. A melodia considera as notas que soam no instante de cada ataque. Nos silêncios da harmonia, vale o contexto tonal. **Somente escala** libera a criação de notas de passagem.
3. **Tocar composição** reproduz o arranjo. Ative **Solo** nos canais que deseja ouvir, inclusive durante a reprodução. O **Metrônomo** marca os quatro tempos, com um clique mais agudo no início do compasso. Ele também funciona com a grade vazia.
4. Clique na régua para escolher um compasso e em **Duplicar compasso no fim** para copiar o trecho de todos os canais. Use **Desfazer** ou **Refazer** para revisar edições. Com a grade em foco, Ctrl+Z desfaz e Ctrl+Shift+Z ou Ctrl+Y refaz.
5. Selecione uma nota para ajustar sua **Velocity** de 1 a 127. **Exportar MIDI** gera um arquivo MIDI tipo 1, com andamento, compasso 4/4 e uma faixa por canal. O arquivo inclui todos os canais musicais, independentemente do Solo. O metrônomo e o kick guia servem à escuta no editor.

A régua superior numera os compassos. Em 4/4, cada compasso tem quatro tempos. A subdivisão determina o espaçamento para editar notas. Ative **Kick guia** para ouvir os quatro pulsos por compasso, inclusive com a grade vazia.

No topo do piano roll, indique em **Estou criando** se o material é **Melodia**, **Acorde** ou **Harmonia / progressão**. Clique em uma nota sugerida para inseri-la. Em Acorde, ela completa o ataque atual. Após concluir, ela inicia o próximo grupo na posição marcada. Em **Contexto musical**, selecione a tônica e o tipo de escala ou deixe cada opção em detecção automática. O destaque nas pistas indica as alturas sugeridas na posição selecionada.

Segure uma tecla para ouvir e solte para interromper. Na pista, arraste sobre um espaço vazio para desenhar, pelo corpo da nota para mover ou pela borda direita para redimensionar. Os campos da seleção permitem digitar o início e a duração em tempos, contados a partir de zero. **+ Compasso** estende a grade em quatro tempos. **▶ Tocar composição** reproduz todas as oitavas, do início ao fim da grade, no BPM escolhido. Com a grade em foco, Espaço toca ou para. Role o mouse sobre as pistas para subir ou descer pelo teclado. Selecione uma nota e pressione Delete para excluí-la.

No próprio piano roll, **Contexto tonal** permite alternar entre detecção automática e edição manual. Escolha **Tônica** e **Escala** para limitar a inserção às pistas dessa escala. Notas anteriores continuam na composição. As escolhas também aparecem no painel de contexto musical.

Escolha uma **Divisão** entre 1/2 e 1/64, em ritmo reto ou em tercinas. Uma tercina de colcheia ocupa um terço do tempo. O zoom horizontal amplia as pistas até 8×. **Quantizar composição** alinha o início e o fim das notas à grade. **Encaixar ao editar** aplica a divisão ao desenhar ou arrastar.

No modo manual, o vermelho identifica alturas bloqueadas, o verde indica notas disponíveis e o azul destaca recomendações entre as disponíveis. Em **Compor por graus**, cada botão insere um acorde da escala. Em Dó maior, experimente **ii (Dm) → V (G) → I (C)** para ouvir preparação, tensão e resolução. Ao desenhar um acorde, o editor sugere os sons ausentes da tríade antes das extensões.

Nos modos Acorde e Harmonia, notas com ataques próximos (até 0,12 tempo do primeiro ataque) formam um grupo. Ao iniciar outro grupo, as sugestões passam ao novo acorde. **Concluir acorde** avança ao primeiro tempo inteiro a partir do fim do grupo. Em Melodia, **Concluir nota** faz o mesmo para a nota atual. Clique em um acorde sugerido para inserir suas vozes na progressão. Clique na régua ou em uma nota para voltar a um grupo anterior.

**Carregar notas do campo** substitui a grade pelo material digitado. **Analisar melodia** usa a ordem dos ataques. **Analisar acorde atual** envia apenas o grupo selecionado à análise detalhada.

## Requisito de versão

- Python 3.11 ou superior.
- NiceGUI 4.1.x ou compatível com `>=4.1,<5`.

## Instalação

Windows PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python main.py
```

Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
python main.py
```

No VS Code, abra a pasta ATM, selecione `main.py` e clique em **Run Python File**. O navegador abre a página com o piano roll no topo. O ATM usa a primeira porta livre a partir de 8080 e mostra o endereço no terminal. Se o VS Code pedir um interpretador, selecione o Python da pasta `.venv` do ATM.

## Convenção de oitavas

O parser adota a nomenclatura do FL Studio: `C5` corresponde ao MIDI 60. As notas são convertidas para números MIDI internamente. A aplicação aceita sustenidos e bemóis, por exemplo `D#5` e `Eb5`.

## Limitações conhecidas desta versão

1. A análise usa apenas alturas das notas. Não considera duração, métrica, ritmo, velocity, timbre ou áudio.
2. A detecção automática de escala apresenta compatibilidades possíveis; não determina a tonalidade real de forma infalível.
3. A identificação de acordes cobre estruturas usuais, mas pode ser ambígua em voicings incompletos, poliacordes e acordes muito alterados.
4. As recomendações por sensação são heurísticas educativas, não regras universais de composição.
5. No modo acorde, as sugestões são notas adicionais candidatas; no modo melodia, são opções para continuar a sequência.
6. A análise de funções como nota de passagem, suspensão e resolução exige contexto temporal/harmônico mais completo, que será desenvolvido em outra etapa.

## Estrutura do projeto

- `main.py` inicia a aplicação.
- `atm/theory.py` contém o catálogo de escalas e acordes e o motor de análise em Python.
- `atm/page.py`, `atm/editor.py` e `atm/results.py` montam a página, conectam o editor ao NiceGUI e apresentam a análise detalhada.
- `atm/assets/piano_roll.js` controla a edição. `assist.js` calcula sugestões a partir dos catálogos enviados pelo Python. `audio.js` cuida da síntese e do agendamento de notas pelo relógio de áudio do navegador.



