#!/usr/bin/env bash
# Instala o TENET como serviço do usuário: liga junto com o PC e fica rodando em segundo plano.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v claude >/dev/null || { echo "Falta o 'claude' no PATH (Claude Code)."; exit 1; }
# Caminhos estáveis (o fnm usa pastas temporárias por shell; o alias "default" é fixo).
if [ -d "$HOME/.local/share/fnm/aliases/default/bin" ]; then
  NODE_DIR="$HOME/.local/share/fnm/aliases/default/bin"
else
  NODE_DIR="$(dirname "$(readlink -f "$(command -v node)")")"
fi
CLAUDE_DIR="$NODE_DIR"
[ -x "$CLAUDE_DIR/claude" ] || CLAUDE_DIR="$(dirname "$(readlink -f "$(command -v claude)")")"
echo "→ build"
npm run build
mkdir -p ~/.config/systemd/user
sed -e "s#__TENET_DIR__#$PWD#" -e "s#^Environment=PATH=.*#Environment=PATH=${CLAUDE_DIR}:${NODE_DIR}:/usr/local/bin:/usr/bin:/bin#" scripts/tenet.service > ~/.config/systemd/user/tenet.service
systemctl --user daemon-reload
systemctl --user enable --now tenet.service
# Mantém o serviço vivo mesmo sem sessão gráfica aberta (opcional, pede senha):
loginctl show-user "$USER" -p Linger | grep -q yes || echo "Dica: 'sudo loginctl enable-linger $USER' faz o TENET rodar mesmo antes do login."
echo "✓ TENET rodando: http://localhost:3777"
echo "  logs:   journalctl --user -u tenet -f"
echo "  parar:  systemctl --user stop tenet"
