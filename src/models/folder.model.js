const prisma = require('../config/prisma');

const folderInclude = {
  form: { select: { id: true, name: true } },
  answers: {
    include: { question: { select: { id: true, label: true, type: true, options: true, position: true } } },
  },
};

// Answers come back in the order of the form's questions.
const sortAnswers = (folder) =>
  folder && {
    ...folder,
    answers: [...folder.answers].sort((a, b) => a.question.position - b.question.position),
  };

// A folder is one submission of a form for a target (e.g. a reservation id).
const FolderModel = {
  findMany: async ({ where, skip, take }, db = prisma) =>
    (
      await db.folder.findMany({ where, skip, take, orderBy: { createdAt: 'desc' }, include: folderInclude })
    ).map(sortAnswers),

  count: (where, db = prisma) => db.folder.count({ where }),

  findById: async (id, db = prisma) =>
    sortAnswers(await db.folder.findUnique({ where: { id }, include: folderInclude })),

  // answers: [{ questionId, value }]; a null value is stored as NULL (unanswered).
  create: async ({ formId, targetId, answers }, db = prisma) =>
    sortAnswers(
      await db.folder.create({
        data: {
          formId,
          targetId,
          answers: {
            create: answers.map(({ questionId, value }) => ({
              questionId,
              ...(value !== null && value !== undefined && { value }),
            })),
          },
        },
        include: folderInclude,
      }),
    ),

  existsFor: async (formId, targetId, db = prisma) => (await db.folder.count({ where: { formId, targetId } })) > 0,

  // Lightweight list (no answers) of the folders for some targets.
  findSummariesByTargets: (targetIds, db = prisma) =>
    db.folder.findMany({
      where: { targetId: { in: targetIds } },
      select: { id: true, formId: true, targetId: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),

  delete: (id, db = prisma) => db.folder.delete({ where: { id } }),
};

module.exports = FolderModel;
