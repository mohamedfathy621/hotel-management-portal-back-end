const { z } = require('zod');
const prisma = require('../config/prisma');
const { FormModel, FolderModel } = require('../models');
const AppError = require('../utils/AppError');
const { toPrismaPagination, buildMeta } = require('../utils/pagination');
const { CLIENT_FORM_NAMES } = require('../config/clientForms');

// The guest forms are looked up by name (see src/config/clientForms.js).
const assertNotClientForm = (form, action) => {
  if (CLIENT_FORM_NAMES.includes(form.name)) {
    throw AppError.conflict(`Cannot ${action} the guest form "${form.name}"`);
  }
};

// ─── Forms ────────────────────────────────────────────────────────────────────

const list = async ({ page, limit, search }) => {
  const where = search ? { name: { contains: search } } : {};
  const [items, total] = await Promise.all([
    FormModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    FormModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getById = async (id, db) => {
  const form = await FormModel.findByIdDetailed(id, db);
  if (!form) throw AppError.notFound('Form not found');
  return form;
};

const create = (data) => FormModel.create(data);

// Answers point at questions by id and option index, so questions are frozen
// once a form has been answered.
const assertNoSubmissions = (form, action) => {
  if (form._count.folders > 0) {
    throw AppError.conflict(`Cannot ${action} a form that already has submissions`, {
      submissions: form._count.folders,
    });
  }
};

const update = (id, { name, questions }) =>
  prisma.$transaction(async (tx) => {
    const form = await getById(id, tx);
    if (name && name !== form.name) assertNotClientForm(form, 'rename');
    if (questions) {
      assertNoSubmissions(form, 'change the questions of');
      await FormModel.replaceQuestions(id, questions, tx);
    }
    if (name) await FormModel.update(id, { name }, tx);
    return getById(id, tx);
  });

const remove = async (id) => {
  const form = await getById(id);
  assertNotClientForm(form, 'delete');
  assertNoSubmissions(form, 'delete');
  await FormModel.delete(id);
};

// ─── Submissions (folders) ───────────────────────────────────────────────────

const indexIn = (options) => z.number().int().min(0).max(options.length - 1);

// What a value must look like for each question type (null = unanswered).
const valueSchemaFor = (question) => {
  switch (question.type) {
    case 'text':
      return z.string().trim().max(5000).transform((v) => v || null);
    case 'number':
      return z.number().finite();
    case 'select':
      return indexIn(question.options);
    case 'multiple_choices':
      return z
        .array(indexIn(question.options))
        .min(1)
        .refine((v) => new Set(v).size === v.length, 'Option indexes must be unique');
    default:
      throw new Error(`Unknown question type ${question.type}`);
  }
};

/**
 * Checks answers against the form's questions and returns one entry per
 * question (null for questions that were not answered).
 */
const buildAnswers = (form, answers) => {
  const questions = new Map(form.questions.map((q) => [q.id, q]));
  const values = new Map();
  const details = [];

  answers.forEach(({ questionId, value }, i) => {
    const question = questions.get(questionId);
    if (!question) {
      details.push({ path: `answers.${i}.questionId`, message: 'Question does not belong to this form' });
      return;
    }
    if (values.has(questionId)) {
      details.push({ path: `answers.${i}.questionId`, message: 'Question answered more than once' });
      return;
    }
    const parsed = valueSchemaFor(question).nullable().optional().safeParse(value);
    if (!parsed.success) {
      details.push({
        path: `answers.${i}.value`,
        message: `"${question.label}" (${question.type}): ${parsed.error.issues[0].message}`,
      });
      return;
    }
    values.set(questionId, parsed.data ?? null);
  });

  if (details.length) throw AppError.badRequest('Invalid answers', details);
  return form.questions.map((q) => ({ questionId: q.id, value: values.get(q.id) ?? null }));
};

/** Answers a form for a target: creates a folder holding one answer per question. */
const submit = async (formId, { targetId, answers }) => {
  const form = await getById(formId);
  return FolderModel.create({ formId, targetId, answers: buildAnswers(form, answers) });
};

const listSubmissions = async ({ page, limit, targetId, formId }) => {
  const where = { ...(targetId && { targetId }), ...(formId && { formId }) };
  const [items, total] = await Promise.all([
    FolderModel.findMany({ where, ...toPrismaPagination({ page, limit }) }),
    FolderModel.count(where),
  ]);
  return { items, meta: buildMeta({ page, limit }, total) };
};

const getSubmission = async (id) => {
  const folder = await FolderModel.findById(id);
  if (!folder) throw AppError.notFound('Submission not found');
  return folder;
};

const removeSubmission = async (id) => {
  await getSubmission(id);
  await FolderModel.delete(id);
};

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
  submit,
  listSubmissions,
  getSubmission,
  removeSubmission,
};
