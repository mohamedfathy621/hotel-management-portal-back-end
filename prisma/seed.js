// Creates the initial ADMIN account so the protected endpoints can be used, and
// the guest forms (PR / staff review / branch review) with their stub questions.
require('dotenv').config({ quiet: true });
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@hotel.local').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';
  const name = process.env.SEED_ADMIN_NAME || 'Administrator';
  const rounds = Number(process.env.BCRYPT_SALT_ROUNDS) || 10;

  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { name, email, password: await bcrypt.hash(password, rounds), role: 'ADMIN' },
  });
  console.log(`Admin user ready: ${admin.email}`);

  // Uses the app's own service so the definitions live in one place (src/config/clientForms.js).
  const { ensureClientForms } = require('../src/services/clientForm.service');
  const forms = await ensureClientForms();
  console.log(`Guest forms ready: ${forms.map((f) => f.name).join(', ')}`);
  await require('../src/config/prisma').$disconnect();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
