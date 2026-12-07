const { FormModel, FolderModel, ReservationModel } = require('../models');
const AppError = require('../utils/AppError');
const { CLIENT_FORMS, CLIENT_FORM_NAMES } = require('../config/clientForms');
const formService = require('./form.service');

/**
 * Makes sure the guest forms exist (creates missing ones with their stub
 * questions) and returns them in CLIENT_FORMS order, each with its `key`.
 * Idempotent; called by the seed and on every use, so they always exist.
 */
const ensureClientForms = async () => {
  const existing = new Map((await FormModel.findByNames(CLIENT_FORM_NAMES)).map((f) => [f.name, f]));
  const forms = [];
  for (const def of CLIENT_FORMS) {
    const form = existing.get(def.name) ?? (await FormModel.create({ name: def.name, questions: def.questions }));
    forms.push({ key: def.key, ...form });
  }
  return forms;
};

const findByKey = async (key) => {
  const form = (await ensureClientForms()).find((f) => f.key === key);
  if (!form) throw AppError.notFound('Form not found');
  return form;
};

/**
 * The guest forms. A guest also gets their reservations (the possible targets)
 * and what they already submitted.
 */
const listForUser = async (user) => {
  const forms = await ensureClientForms();
  if (user.role !== 'CLIENT') return { forms };

  const reservations = await ReservationModel.findManyForClient(user.clientId);
  const submissions = reservations.length
    ? await FolderModel.findSummariesByTargets(reservations.map((r) => r.id))
    : [];
  const clientFormIds = new Set(forms.map((f) => f.id));
  return { forms, reservations, submissions: submissions.filter((s) => clientFormIds.has(s.formId)) };
};

// The reservation a guest's submission is about: the given one (must be theirs),
// else their stay in progress, else their most recent reservation.
const resolveReservation = async (user, reservationId) => {
  const reservations = await ReservationModel.findManyForClient(user.clientId);
  if (reservationId) {
    const own = reservations.find((r) => r.id === reservationId);
    if (!own) throw AppError.notFound('Reservation not found');
    return own;
  }
  const current = await ReservationModel.findCurrentForClient(user.clientId);
  const chosen = current ?? reservations[0];
  if (!chosen) throw AppError.badRequest('You have no reservation to submit this form for');
  return chosen;
};

/**
 * A guest fills in one of the guest forms for one of their reservations
 * (targetId = reservation id). Each form can be submitted once per reservation.
 */
const submit = async (user, key, { reservationId, answers }) => {
  const form = await findByKey(key);
  const reservation = await resolveReservation(user, reservationId);
  if (await FolderModel.existsFor(form.id, reservation.id)) {
    throw AppError.conflict(`You already submitted the ${form.name} for this reservation`);
  }
  return formService.submit(form.id, { targetId: reservation.id, answers });
};

module.exports = { ensureClientForms, listForUser, submit };
