# Hotel Management System – Back End

Node.js + Express REST API.

## Architecture

```
src/
  config/        environment & shared clients
  models/        data models (Prisma model access)
  routes/        express routers (URL -> controller)
  controllers/   HTTP layer: read request, call service, send response
  services/      business logic
  validators/    zod schemas
  middlewares/   auth, validation, error handling
  utils/         helpers
```

## Getting started

```bash
npm install
cp .env.example .env
npm run dev
```

## Database (Prisma + SQLite)

The schema lives in `prisma/schema.prisma` and the connection string in `DATABASE_URL` (`.env`).

```bash
npm run prisma:migrate    # create/apply migrations in development
npm run prisma:generate   # regenerate the Prisma client
npm run prisma:studio     # browse the data
```
