const { z, uuid } = require('./common.validator');
const { CLIENT_FORM_KEYS } = require('../config/clientForms');
const { submitFormSchema } = require('./form.validator');

const clientFormKeyParamSchema = z.object({
  key: z.enum(CLIENT_FORM_KEYS, { message: `Form must be one of: ${CLIENT_FORM_KEYS.join(', ')}` }),
});

// targetId is the guest's reservation: `reservationId`, or their current / latest one.
const submitClientFormSchema = z.object({
  reservationId: uuid.optional(),
  answers: submitFormSchema.shape.answers,
});

module.exports = { clientFormKeyParamSchema, submitClientFormSchema };
