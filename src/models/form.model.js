const prisma = require('../config/prisma');

const questionsOrdered = { orderBy: { position: 'asc' } };
const withCounts = { _count: { select: { questions: true, folders: true } } };

const FormModel = {
  findMany: ({ where, skip, take }, db = prisma) =>
    db.form.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: withCounts }),

  count: (where, db = prisma) => db.form.count({ where }),

  findById: (id, db = prisma) => db.form.findUnique({ where: { id }, include: withCounts }),

  findByIdDetailed: (id, db = prisma) =>
    db.form.findUnique({ where: { id }, include: { ...withCounts, questions: questionsOrdered } }),

  findByNames: (names, db = prisma) =>
    db.form.findMany({ where: { name: { in: names } }, include: { questions: questionsOrdered } }),

  // questions: [{ label, type, options }] in display order.
  create: ({ name, questions }, db = prisma) =>
    db.form.create({
      data: { name, questions: { create: questions.map((q, position) => ({ ...q, position })) } },
      include: { questions: questionsOrdered },
    }),

  update: (id, data, db = prisma) => db.form.update({ where: { id }, data }),

  // Replaces every question of a form (only allowed while it has no submissions).
  replaceQuestions: async (formId, questions, db = prisma) => {
    await db.question.deleteMany({ where: { formId } });
    await db.question.createMany({ data: questions.map((q, position) => ({ ...q, formId, position })) });
  },

  delete: (id, db = prisma) => db.form.delete({ where: { id } }),
};

module.exports = FormModel;
