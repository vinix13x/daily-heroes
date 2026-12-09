# Daily Heroes

Painel de acompanhamento do expediente em pixel art 16-bit, feito para rodar continuamente num videowall 2×2 (3840×2160).

## Uso rápido (sem instalar nada)

1. Abra a pasta `release/`.
2. **Windows:** dê dois cliques em `iniciar-videowall-windows.bat`.
   **Linux:** execute `./iniciar-videowall-linux.sh`.
   Os dois abrem o Chrome (ou o Edge) em modo quiosque, em tela cheia, sem barras nem menus.
3. Também funciona abrindo `daily-heroes.html` direto no Chrome ou no Edge e apertando **F** para tela cheia.

Tudo fica dentro do arquivo `daily-heroes.html`: imagens, fontes e código. Ele funciona sem internet.

### Teclas

| Tecla | Ação |
|---|---|
| **F2** ou **Ctrl+Alt+C** | abre ou fecha as configurações |
| **Esc** | fecha as configurações |
| **F** | alterna a tela cheia |

O ponteiro do mouse some sozinho depois de 3 segundos parado.

## Configurações (F2)

As alterações são aplicadas na hora e salvas no próprio computador (no `localStorage` e no IndexedDB do navegador).

- **Heróis:** nome do funcionário, folha de sprites (as fornecidas ou uma imagem nova), quadros usados no movimento e nos poderes, tipo de animação, velocidade, frequência dos poderes, cor dos efeitos, plataforma, posição, tamanho, espelhamento e posição do nome. Com essa aba aberta, você pode **arrastar o personagem na tela** e usar a **roda do mouse** para mudar o tamanho.
- **Expediente:** horários de cada dia da semana, fuso horário (padrão `America/Fortaleza`), minutos da "reta final" e textos do cronômetro.
- **Eventos:** os 6 eventos pedidos já vêm configurados. Você pode editar título, momento, dias, duração e efeito, criar eventos comemorativos (por exemplo, aniversários: data `MM-DD`) e usar o botão **▶ Testar** para ver qualquer efeito na hora.
- **Videowall:** colunas, linhas, compensação das bordas (px), margem de segurança dos textos e modo de ajuste. Essa aba mostra as divisões das TVs em magenta.
- **Geral:** velocidade das animações, intensidade das partículas, efeito CRT, recarga diária automática, simulação de horário, exportação e importação das configurações e restauração do padrão.

> O modo quiosque usa um perfil próprio do navegador. Por isso, configure pelo F2 **dentro do quiosque**, ou exporte as configurações de um navegador e importe no outro.

### Calibrando a compensação das bordas

1. Abra F2, vá em **Videowall** e deixe as guias visíveis.
2. Aumente a "compensação horizontal" até que os corrimãos e as molduras das janelas continuem retos de uma TV para a outra. Depois faça o mesmo com a vertical.
3. As informações essenciais (cronômetro, textos, nomes e barra de horários) se afastam sozinhas das divisões.

### Simular horário (para conferir eventos)

Use **Geral → Simular horário** ou acrescente `?t=` à URL, por exemplo:

`daily-heroes.html?t=2026-12-11T14:59:50` (sexta-feira, 10 s antes do fim do expediente)

Enquanto houver simulação, um selo "HORÁRIO SIMULADO" aparece no canto da tela.

## Como funciona

- **Cronômetro:** é recalculado a cada segundo a partir do relógio real, no fuso configurado. Ao recarregar a página, ele continua exatamente de onde estava, e os eventos em andamento também retomam do ponto certo.
- **Folhas de sprites:** ao carregar, cada folha passa por uma análise automática (`src/core/spriteAnalyzer.ts`) que:
  - limpa o canal alfa (e remove fundos brancos, se houver);
  - detecta cada figura, inclusive partes soltas como "?", lâmpada, escudo arremessado e círculos mágicos;
  - separa quadros que se tocam por um corte de custo mínimo;
  - identifica o retrato;
  - ordena os quadros e calcula o ponto dos pés de cada um.

  O resultado vira um atlas com células iguais, alinhadas pelos pés, desenhado com `image-rendering: pixelated`.
- **Animações:** são funções puras do tempo (`src/core/animator.ts`). Cada herói tem fase, velocidade e agenda de poderes próprias, sempre fora de sincronia com os outros. As cópias da cena em cada TV mostram exatamente o mesmo quadro.
- **Videowall:** a cena é desenhada em 3840×2160 e ajustada à tela disponível. Com a compensação ligada, cada TV recebe a sua parte de uma tela virtual que inclui as molduras.

## Desenvolvimento

```bash
npm install
npm run dev          # servidor de desenvolvimento
npm test             # testes (horários, eventos, sprites, animação, videowall)
npm run build        # gera release/daily-heroes.html (arquivo único, offline)
npm run screenshots  # capturas 4K em vários horários (precisa do Google Chrome)
npm run inspect-sprites  # exporta os atlas detectados para conferência
```

### Estrutura

```
src/
  core/        lógica pura: horário e fuso, períodos e eventos, analisador de sprites,
               animador determinístico, partículas, geometria do videowall
  config/      tipos, valores padrão (plataformas, heróis, eventos) e armazenamento local
  sprites/     carregamento e análise das folhas no navegador
  state/       estado global e laço único de animação
  components/  cena, cronômetro, barra de horários, heróis, eventos, videowall, configurações
  assets/      cenário (com o painel limpo para receber os dados ao vivo) e folhas de sprites
tests/         testes automatizados (vitest)
```
