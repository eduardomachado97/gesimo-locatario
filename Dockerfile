FROM node:22-alpine

# O Prisma requer o OpenSSL para rodar no Alpine Linux
RUN apk add --no-cache openssl

# Define o diretório de trabalho dentro do contêiner
WORKDIR /usr/src/app

# Copia os arquivos de gerenciamento de pacotes primeiro
# Isso otimiza o cache do Docker, evitando reinstalar pacotes se o código mudar, mas as dependências não
COPY package*.json ./

# Copia o schema do Prisma e o arquivo de configuração
COPY prisma ./prisma/

# Instala as dependências via npm
RUN npm install

# Adicione esta linha para satisfazer a validação do schema do prisma durante o build
ENV DATABASE_URL="mysql://dummy:dummy@localhost:3306/dummy"

# Gera o Prisma Client
RUN npx prisma generate

# Copia todo o restante do código fonte do projeto
COPY . .

# ---------------------------------------------------
# PASSO DE PRODUÇÃO 1: Compilar o código TypeScript
# Isso vai gerar a pasta 'dist' contendo o JavaScript otimizado
# ---------------------------------------------------
RUN npm run build

ENV NODE_ENV=production

# Expõe a porta definida para a API do seu microsserviço
EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD node -e "fetch('http://localhost:' + (process.env.PORT || 3002) + '/health').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

# ---------------------------------------------------
# PASSO DE PRODUÇÃO 2: Rodar o JavaScript puro
# Mais rápido, mais seguro e consome menos memória RAM
# ---------------------------------------------------
CMD ["node", "dist/src/main"]