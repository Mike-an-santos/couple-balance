# Couple Balance

App para o telemóvel (Android) que divide as tarefas da casa e da burocracia entre a Ana e o Mike.

- **Quadro** com dois lados, um para cada pessoa. Ambos podem pôr tarefas em qualquer lado.
- **Check** numa tarefa: sai do quadro e vai para o histórico. Há um botão "Anular" durante alguns segundos.
- **Balança** que inclina para quem tem mais tarefas por fazer.
- **Prazos, lembretes e tarefas repetidas** (semanal, mensal, anual).
- **Chat** entre os dois, com respostas rápidas e partilha de tarefas.
- **Histórico** do que ficou feito, com o resumo do mês.

## Como funciona

É uma app web que se instala no ecrã inicial do Android (PWA). Não precisa da Play Store.
Os dados ficam no **Firebase** (Google), que sincroniza os dois telemóveis.

| Ficheiro | Para que serve |
|---|---|
| `index.html` | Os ecrãs da app |
| `app.css` | Cores, letra e aspeto |
| `app.js` | O que acontece quando se toca nos botões |
| `store.js` | Ligação à base de dados (Firebase ou modo de demonstração) |
| `firebase-config.js` | **O único ficheiro a editar:** a configuração do seu projeto Firebase |
| `firestore.rules` | Regras de segurança a copiar para a consola do Firebase |
| `sw.js`, `manifest.webmanifest`, `icons/` | O que permite instalar a app no telemóvel |
| `lib/firebase/` | Biblioteca oficial do Firebase (versão 13.0.0, licença Apache 2.0) |

Enquanto `firebase-config.js` estiver vazio, a app abre em **modo de demonstração**: tudo fica guardado só no aparelho.

## Dados no Firebase

- `tasks`: as tarefas (`title`, `who` = `ana` ou `mike`, `kind`, `due`, `remind`, `repeat`, `note`, `done`, `doneAt`, `doneBy`)
- `messages`: o chat (`type` = `text`, `task` ou `event`)
- `members`: quem é quem (uma conta = Ana ou Mike)
- `profiles`: as fotos de perfil (guardadas pequenas, só visíveis com login)

## Mudar a app

Depois de mudar um ficheiro, aumente a versão em `sw.js` (`cb-v1` → `cb-v2`) para os telemóveis receberem a novidade.
