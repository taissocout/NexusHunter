#!/bin/bash
set -e

GREEN='\033[0;32m' CYAN='\033[0;36m' YELLOW='\033[1;33m' BOLD='\033[1m' NC='\033[0m'

echo ""
echo -e "${GREEN}  ╔══════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}  ║${BOLD}       🎯  NEXUS HUNTER — Instalação           ${NC}${GREEN}║${NC}"
echo -e "${GREEN}  ╚══════════════════════════════════════════════╝${NC}"
echo ""

mkdir -p data sessions logs assets
echo -e "${GREEN}  ✅ Pastas criadas${NC}"

echo ""
echo -e "${CYAN}  📦 Instalando dependências...${NC}"
npm install

echo ""
echo -e "${CYAN}  🗃️  Configurando banco de dados...${NC}"
npm run db:push

echo ""
CHROME=$(find ~/.cache/puppeteer -name "chrome" -type f 2>/dev/null | head -1)
if [ -n "$CHROME" ]; then
  echo -e "${GREEN}  ✅ Chrome encontrado: $CHROME${NC}"
  sed -i "s|PUPPETEER_EXECUTABLE_PATH=.*|PUPPETEER_EXECUTABLE_PATH=$CHROME|" .env
else
  echo -e "${CYAN}  🌐 Baixando Chromium...${NC}"
  npx puppeteer browsers install chrome
  CHROME=$(find ~/.cache/puppeteer -name "chrome" -type f 2>/dev/null | head -1)
  [ -n "$CHROME" ] && sed -i "s|PUPPETEER_EXECUTABLE_PATH=.*|PUPPETEER_EXECUTABLE_PATH=$CHROME|" .env
fi

echo ""
echo -e "${YELLOW}  ─── Configure as credenciais ──────────────${NC}"
echo ""
read -p "  → Anthropic API Key (sk-ant-...): " K
[ -n "$K" ] && sed -i "s|ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=$K|" .env && echo -e "${GREEN}  ✅ API Key salva${NC}"

read -p "  → LinkedIn Email: " LE
[ -n "$LE" ] && sed -i "s|LINKEDIN_EMAIL=.*|LINKEDIN_EMAIL=$LE|" .env

read -p "  → LinkedIn Senha: " LP
[ -n "$LP" ] && sed -i "s|LINKEDIN_PASSWORD=.*|LINKEDIN_PASSWORD=$LP|" .env && echo -e "${GREEN}  ✅ LinkedIn configurado${NC}"

read -p "  → Telegram Bot Token (opcional): " TT
[ -n "$TT" ] && sed -i "s|TELEGRAM_BOT_TOKEN=.*|TELEGRAM_BOT_TOKEN=$TT|" .env

read -p "  → Telegram Chat ID (opcional): " TC
[ -n "$TC" ] && sed -i "s|TELEGRAM_CHAT_ID=.*|TELEGRAM_CHAT_ID=$TC|" .env

echo ""
echo -e "${GREEN}  ╔══════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}  ║${BOLD}  ✅  Instalação concluída!                   ${NC}${GREEN}║${NC}"
echo -e "${GREEN}  ╚══════════════════════════════════════════════╝${NC}"
echo ""
echo -e "  ${CYAN}1.${NC} Edite o ${BOLD}.env${NC} para ajustar cargos, horário e preferências"
echo -e "  ${CYAN}2.${NC} Coloque seu CV em ${BOLD}assets/curriculo.pdf${NC}"
echo -e "  ${CYAN}3.${NC} Rode: ${BOLD}npm start${NC}"
echo -e "  ${CYAN}4.${NC} Abra: ${BOLD}http://localhost:3000${NC}"
echo ""
