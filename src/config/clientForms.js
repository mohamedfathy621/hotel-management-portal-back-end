/**
 * Forms filled in by guests (CLIENT accounts). They are created automatically
 * (seed + first use) and identified by name, so their names can't be changed.
 * The questions are STUBS for now: admins can replace them through
 * PATCH /api/forms/:id until the first submission arrives.
 *
 * Each submission's targetId is the guest's reservation id.
 */
const stubQuestions = (prefix) => [
  { label: `${prefix} stub question 1 (text)`, type: 'text', options: null },
  { label: `${prefix} stub question 2 (number)`, type: 'number', options: null },
  { label: `${prefix} stub question 3 (select)`, type: 'select', options: ['Option A', 'Option B', 'Option C'] },
  {
    label: `${prefix} stub question 4 (multiple choices)`,
    type: 'multiple_choices',
    options: ['Choice A', 'Choice B', 'Choice C'],
  },
];

const CLIENT_FORMS = [
  { key: 'pr', name: 'PR form', questions: stubQuestions('PR') },
  { key: 'staff-review', name: 'Staff review form', questions: stubQuestions('Staff review') },
  { key: 'branch-review', name: 'Branch review form', questions: stubQuestions('Branch review') },
];

const CLIENT_FORM_KEYS = CLIENT_FORMS.map((f) => f.key);
const CLIENT_FORM_NAMES = CLIENT_FORMS.map((f) => f.name);

module.exports = { CLIENT_FORMS, CLIENT_FORM_KEYS, CLIENT_FORM_NAMES };
