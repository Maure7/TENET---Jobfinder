<p align="center"><img src="public/tenet-cat.svg" width="120" alt="TENET logo: a startled cat"></p>

<h1 align="center">TENET</h1>

<p align="center">A job hunting assistant that runs on your own computer.<br>It finds jobs, writes a resume for each one and fills in the forms. You review and press send.</p>

![TENET home page](docs/images/home.png)

TENET was built for early-career IT, development and office jobs, for people living in Brazil. It searches Brazilian portals and international remote boards. **The interface is in Brazilian Portuguese**; resumes and answers are written in Portuguese, English or Spanish, depending on the job.

## What it does

- **Searches** Gupy, LinkedIn's public listings, Himalayas, Remotive, Remote OK, Jobicy, We Work Remotely and the career pages of companies you follow. Remote jobs come first.
- **Filters and scores** each job against your profile, from 0 to 100, and tells you why.
- **Writes** a one-page resume and a short introduction for each good match, using only facts from your profile.
- **Suggests a salary** that fits the job: the advertised pay, or a lower figure for internships and apprenticeships.
- **Smart complete** button for unusual questions: the AI reads the page, answers for you to review, and can attach an image of your computer specs when a form asks for it.
- **Fills in** application forms through a Chrome extension, including open questions, and learns from your corrections.
- **Tracks** each application and updates its stage when the company replies by email.
- **Drafts** introduction emails to companies, saved in your Gmail drafts.
- **Trains** you for interviews with questions based on the job.

### What it never does

- It never clicks the submit button.
- It never sends an application email. It only creates drafts. The one email it can send is a daily summary, to yourself.
- It never sends your ID numbers or street address to an AI.
- It does not act inside LinkedIn. You copy the answers from the panel.

## Requirements

| | |
|---|---|
| **System** | Linux is tested. macOS should work, except the background service. |
| **Node.js** | 22 or newer |
| **Google Chrome** | For the extension and for creating PDFs |
| **AI** | [Claude Code](https://claude.com/claude-code) installed and signed in. Gemini is optional. |
| **Gmail** | Optional |

## Quick start

```bash
git clone https://github.com/Maure7/TENET---Jobfinder.git tenet
cd tenet
npm install
npm run build
npm start
```

Open <http://localhost:3777>. On the first run TENET creates `data/perfil.json` from a fictional example. The search stays off until you replace it with your own data.

Then follow the four steps below.

### 1. Fill in your profile

Open **Perfil > Editar JSON**, or edit `data/perfil.json`. The field names are in Portuguese:

| Section | What goes there |
|---|---|
| `pessoal`, `contato`, `endereco` | Data that forms ask for. ID numbers and street address can be `null`. |
| `formacao`, `experiencias`, `projetos`, `habilidades`, `cursos_certificados` | Everything a resume can use. The AI cannot use anything that is not here. |
| `apresentacao.modelo` | A 60 to 80 word introduction in your own voice. Every letter, answer and email follows its style. |
| `busca` | Your city (`casa`), nearby cities (`regiao`), other countries for on-site jobs and the LinkedIn search locations. |
| `pretensao_salarial` | Salary expectations: default, other cities, internship, apprenticeship and remote work abroad. |

See [`perfil.example.json`](perfil.example.json) for a complete example.

### 2. Set up the AI

TENET calls the Claude Code command line with your own account. There is no API key to paste.

```bash
npm install -g @anthropic-ai/claude-code
claude          # sign in once, then close it
```

Usage counts towards your Claude plan. You can set a daily limit and choose the models in **Ajustes**.

**Gemini (optional).** If you have Google's Antigravity CLI (`agy`) installed and signed in, you can choose Gemini for scoring, writing or both in **Ajustes > Gemini**. Claude can stay as a backup.

### 3. Install the Chrome extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder of this project.
3. Open the panel in the same Chrome and sign in to the job sites you use.

After that the extension updates itself when you update TENET.

### 4. Connect Gmail (optional)

You create your own Google Cloud project, so nobody else has access to your mailbox.

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the [Gmail API](https://console.cloud.google.com/apis/library/gmail.googleapis.com).
2. In [Google Auth Platform > Audience](https://console.cloud.google.com/auth/audience), choose **External** and publish the app. In testing mode Google ends the login after 7 days.
3. In **Clients**, create an OAuth client of type **Desktop app** and download the JSON.
4. In TENET, go to **Ajustes > Gmail**, upload the file and click **Conectar Gmail**. Google warns that the app is not verified: it is your own app, so choose to continue.

TENET asks for permission to create drafts, read replies and send the daily summary to you.

## Run in the background (Linux)

```bash
./scripts/install-service.sh
```

This builds the project and installs a systemd user service that starts with your computer.

```bash
journalctl --user -u tenet -f      # logs
systemctl --user restart tenet     # restart
systemctl --user disable --now tenet
```

### Update

```bash
git pull && npm install && npm run build && systemctl --user restart tenet
```

## Environment variables

All are optional.

| Variable | Use |
|---|---|
| `TENET_DATA` | Folder for personal data. Default: `./data` |
| `TENET_CHROME` | Path to Chrome. Default: `/usr/bin/google-chrome-stable` |
| `TENET_CLAUDE_BIN` | Path to the `claude` command |
| `TENET_AGY_BIN` | Path to the `agy` command |
| `TENET_NO_SCHEDULER=1` | Turns off the automatic search |

## Privacy and security

- Your profile, database, resumes and Gmail token stay in `data/`, which Git ignores.
- The panel only answers to your own computer. Do not expose it to a network: it has no password.
- Job descriptions and your profile, without ID numbers and street address, go to the AI you chose. Its provider's privacy terms apply.
- To erase everything, stop TENET and delete `data/`.

Details in [SECURITY.md](SECURITY.md).

## Responsible use

TENET is for one person applying to jobs they really want. Job sites have their own terms and may limit automated access. Reading them and deciding what to turn on is up to you; each source can be turned off in **Ajustes**. Read every application before you send it.

## Development

```bash
npm run dev          # panel with hot reload
npm test             # unit tests
npm run test:e2e     # real Chrome against fake job sites
```

```
app/         Next.js panel and API
lib/         search, scoring, resumes, forms, Gmail
extension/   Chrome extension (plain JavaScript)
tests/       tests, with a fictional profile
```

Built with Next.js, TypeScript, SQLite and Tailwind CSS. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
