const {
  z,
  uuid,
  nonEmptyString,
  paginationQuerySchema,
  requireAtLeastOneField,
} = require('./common.validator');

const QUESTION_TYPES = ['text', 'number', 'select', 'multiple_choices'];
const CHOICE_TYPES = ['select', 'multiple_choices'];

/**
 * A question. `options` (array of strings) is required with at least one option
 * for select / multiple_choices, and not allowed for text / number (stored as null).
 */
const questionSchema = z
  .object({
    label: nonEmptyString('Label', { max: 500 }),
    type: z.enum(QUESTION_TYPES, { message: `Type must be one of: ${QUESTION_TYPES.join(', ')}` }),
    options: z.array(nonEmptyString('Option', { max: 200 })).max(100).nullable().optional(),
  })
  .superRefine((q, ctx) => {
    const isChoice = CHOICE_TYPES.includes(q.type);
    if (isChoice && (!q.options || q.options.length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: `options must contain at least one option for ${q.type} questions`,
      });
    } else if (isChoice && new Set(q.options).size !== q.options.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'options must be unique' });
    } else if (!isChoice && q.options && q.options.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'options are only allowed for select and multiple_choices questions',
      });
    }
  })
  .transform((q) => ({ ...q, options: CHOICE_TYPES.includes(q.type) ? q.options : null }));

const questions = z.array(questionSchema).min(1, 'A form needs at least one question').max(100);

const createFormSchema = z.object({
  name: nonEmptyString('Name', { min: 2, max: 150 }),
  questions,
});

// `questions` replaces all questions (only while the form has no submissions).
const updateFormSchema = requireAtLeastOneField(
  z.object({ name: createFormSchema.shape.name.optional(), questions: questions.optional() }),
);

const listFormsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).optional(),
});

// Values are checked against each question's type in the service.
const submitFormSchema = z.object({
  targetId: nonEmptyString('targetId', { max: 100 }),
  answers: z
    .array(z.object({ questionId: uuid, value: z.unknown().optional() }))
    .max(200)
    .default([]),
});

const listSubmissionsQuerySchema = paginationQuerySchema.extend({
  targetId: z.string().trim().min(1).optional(),
  formId: uuid.optional(),
});

module.exports = {
  QUESTION_TYPES,
  CHOICE_TYPES,
  createFormSchema,
  updateFormSchema,
  listFormsQuerySchema,
  submitFormSchema,
  listSubmissionsQuerySchema,
};
