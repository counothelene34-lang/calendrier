FROM node:20-alpine
WORKDIR /app

# Dépendances (le projet n'en a pas, mais on garde la démarche standard)
COPY package.json ./
RUN npm install --omit=dev

# Code de l'application
COPY . .

# Le serveur écoute sur ce port (server.js : process.env.PORT || 4199)
ENV PORT=4199
EXPOSE 4199

CMD ["npm", "start"]
