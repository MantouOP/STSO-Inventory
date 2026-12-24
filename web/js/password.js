/* The rules for a student's own password. The server (stso_auth.weak_reason
   and change_password in sql/13_student_login.sql) has the same rules and
   the same list; tests/password.test.mjs checks that the two lists match.

   12 to 64 characters, not the temporary password, not the email, with some
   letters, and not an easy guess. The easy guesses are compared on the
   letters only, so "Orchestra2027!" counts as "orchestra". Capitals, digits
   and symbols are never required: three or four words is the advice. */

export const PW_MIN = 12;
export const PW_MAX = 64;

// In the same order as c_blocked in sql/13_student_login.sql.
export const BLOCKED = [
  'password', 'passwd', 'passcode', 'qwerty', 'qwertyuiop', 'asdfgh', 'asdfghjkl', 'zxcvbnm', 'abcdef', 'abcdefgh', 'abcdefghijkl',
  'iloveyou', 'letmein', 'welcome', 'admin', 'secret', 'changeme', 'temporary', 'monkey', 'dragon', 'sunshine', 'princess',
  'football', 'sayang', 'sayangku', 'student', 'students', 'school', 'samtet', 'smjksamtet', 'stso', 'orchestra', 'symphony',
  'samtetsymphony', 'samtetsymphonyorchestra', 'music', 'violin', 'ipoh', 'perak', 'malaysia', 'moedl', 'moedledumy',
];

export const EASY = 'That password is too easy to guess. Try three or four words that only you would put together.';

const letters = (s) => String(s || '').toLowerCase().replace(/[^\p{L}]/gu, '');
const alnum = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const normTemp = (s) => String(s || '').toUpperCase().replace(/[\s-]/g, '');

export const pwLength = (pw) => [...String(pw || '')].length;
export const sameAsTemp = (pw, temp) => !!temp && normTemp(pw) === normTemp(temp);

/** True when the password is the email, or holds the part before the @ (4 or more letters and digits). */
export function hasEmail(pw, email = '') {
  const mail = String(email || '').toLowerCase();
  if (!mail) return false;
  if (String(pw || '').trim().toLowerCase() === mail) return true;
  const local = alnum(mail.split('@')[0]);
  return local.length >= 4 && alnum(pw).includes(local);
}

/** The "easy guess" checks of stso_auth.weak_reason, without the email one. */
export function easyReason(pw) {
  const l = letters(pw);
  if (!l) return 'Use some words, not only numbers and symbols.';
  if (BLOCKED.includes(l)) return EASY;
  if (new Set([...String(pw).toLowerCase()]).size < 5) return EASY;
  return '';
}

/** Why this new password would be refused, in the server's words, or '' when it is fine. */
export function passwordProblem(pw, { email = '', temp = '' } = {}) {
  const n = String(pw || '');
  const len = pwLength(n);
  if (len < PW_MIN || len > PW_MAX) return `Your new password must be ${PW_MIN} to ${PW_MAX} characters long.`;
  if (sameAsTemp(n, temp)) return 'Choose a password that is different from your temporary password.';
  const mail = String(email || '').toLowerCase();
  if (mail && n.trim().toLowerCase() === mail) return 'Your password cannot be your email address.';
  if (hasEmail(n, mail)) return 'Your password cannot contain your email address.';
  return easyReason(n);
}
