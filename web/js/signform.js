/* The part of a form where somebody signs the loan agreement: the student on the last
   step of Borrow, and a parent or guardian there or later from My Request.

   A page keeps what a person wrote in a state made by unsigned(), so a redraw never
   loses it. who is 'sign' for the student and 'parent' for the parent or guardian. It
   starts every id here, and every field name: parent_name, sign_agree, ... */

import { esc, ICON, $ } from './ui.js';
import { field } from './pieces.js';
import { redraw } from './redraw.js';
import { KEEP_DAYS } from './agreement.js';
import { BOX, isSigned, smooth, startPad } from './sign.js';

export const unsigned = () => ({ d: '', typing: false, name: '', relation: '', agree: false, bad: {} });

const tidy = (name) => String(name || '').trim().replace(/\s+/g, ' ');
const plain = (name) => tidy(name).toUpperCase();
const problem = (who, what, S) => (S.bad[what] ? `<p class="field-err" id="${who}-${what}-err" role="alert">${ICON.alert}${esc(S.bad[what])}</p>` : '');

/** One question with a few answers to tap. options: [[value, text, small print], ...] */
export function choices(who, what, S, legend, options, cls = '') {
  return `<fieldset class="options ${cls}${S.bad[what] ? ' bad' : ''}"${S.bad[what] ? ` aria-describedby="${who}-${what}-err"` : ''}>
    <legend>${legend}</legend>
    ${options.map(([value, text, small]) => `<label class="option"><input type="radio" id="${who}-${what}-${value}" name="${who}_${what}" value="${value}"${S[what] === value ? ' checked' : ''}><span class="option-dot" aria-hidden="true"></span><span class="check-text">${text}${small ? `<small>${small}</small>` : ''}</span></label>`).join('')}
  </fieldset>${problem(who, what, S)}`;
}

function signBox(who, S, student) {
  const how = (text) => `<button type="button" class="link-btn" data-action="sign-how" data-who="${who}">${text}</button>`;
  if (S.typing) {
    return `<div class="sign">
      ${who === 'sign' ? field('sign-name', 'sign_name', 'Type your full name to sign', `Exactly as on the slip: <b>${esc(student)}</b>`,
        `<input maxlength="80" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(S.name)}">`, S.bad.name)
        : '<p>Your name above counts as your signature.</p>'}
      ${how('Draw my signature instead')}
    </div>`;
  }
  return `<div class="sign${S.bad.ink ? ' bad' : ''}">
    <div class="sign-head"><h3>Sign here</h3>
      <button type="button" class="link-btn" id="${who}-clear" data-action="sign-clear" data-who="${who}"${S.d ? '' : ' hidden'}>Clear</button></div>
    <div class="sign-pad${S.d ? ' has-ink' : ''}" id="${who}-pad">
      <svg class="ink" viewBox="0 0 ${BOX.w} ${BOX.h}" role="img" aria-label="Signature box. Draw in it, or press the button below to type your name."><path class="ink-now" d="${smooth(S.d)}"/></svg>
      <span class="sign-hint" aria-hidden="true">${matchMedia('(pointer: fine)').matches ? 'Draw with your mouse' : 'Use your finger'}</span>
    </div>
    ${who === 'sign' ? `<p class="sign-name">${esc(student)}</p>` : ''}
    ${problem(who, 'ink', S)}
    ${how('Type my name instead')}
  </div>`;
}

function agreeBox(who, S, text, small) {
  return `<label class="check agree" for="${who}-agree">
      <input type="checkbox" id="${who}-agree" name="${who}_agree"${S.agree ? ' checked' : ''}${S.bad.agree ? ` aria-invalid="true" aria-describedby="${who}-agree-err"` : ''}>
      <span class="check-box" aria-hidden="true">${ICON.check}</span>
      <span class="check-text">${text}<small>${small}</small></span>
    </label>${problem(who, 'agree', S)}`;
}

/** The student signs. cost: "RM700 for Violin-1", what the agreement can cost them. */
export const studentForm = (S, student, cost) => signBox('sign', S, student)
  + agreeBox('sign', S, 'I have read and understood this agreement, and I agree to it.', `If lost or damaged, I must pay up to ${esc(cost)}.`);

/** A parent or guardian signs. */
export const parentForm = (S, student, cost) => `<div class="parent-form">
    ${field('parent-name', 'parent_name', 'Your full name', '', `<input maxlength="80" autocomplete="off" autocapitalize="words" spellcheck="false" value="${esc(S.name)}">`, S.bad.name)}
    ${choices('parent', 'relation', S, `You are the student's`, [['Mother', 'Mother'], ['Father', 'Father'], ['Guardian', 'Guardian']], 'is-row')}
    ${signBox('parent', S, student)}
    ${agreeBox('parent', S, `I am the parent or guardian of ${esc(student)}. I have read this agreement and I agree to it.`, `If lost or damaged, I must pay up to ${esc(cost)}.`)}
  </div>`;

export const signPrivacy = () => `<p class="privacy">${ICON.lock}<span>Only you and the teachers can see the signatures. The drawings are deleted ${KEEP_DAYS} days after everything is returned.</span></p>`;

/** Notes what is missing in S.bad. True when nothing is. */
export function checkSigned(who, S, student) {
  const bad = {};
  if (who === 'parent') {
    const name = tidy(S.name);
    S.name = name;
    if (name.length < 2 || /[0-9<>]/.test(name)) bad.name = 'Type your full name.';
    else if (plain(name) === plain(student)) bad.name = 'This is the name of the student. Type your own full name.';
    if (!S.relation) bad.relation = 'Choose mother, father or guardian.';
  } else if (S.typing && plain(S.name) !== plain(student)) bad.name = 'Type your full name exactly as it is on the slip.';
  if (!S.typing && !isSigned(S.d)) bad.ink = S.d ? 'That is very short. Please sign your full signature.' : 'Sign in the box first.';
  if (!S.agree) bad.agree = 'Tick this box to accept the agreement.';
  S.bad = bad;
  return !Object.keys(bad).length;
}

/** What is sent for each of them (docs/LOGIN_API.md). */
export const studentFields = (S) => ({ agree: S.agree ? '1' : '0', signature: S.typing ? '' : S.d, typed_name: S.typing ? tidy(S.name) : '' });
export const parentFields = (S) => ({ parent_name: tidy(S.name), parent_relation: S.relation, parent_signature: S.typing ? '' : S.d, parent_agree: S.agree ? '1' : '0' });

/** Makes the boxes on the page work. people: { sign: state, parent: state } */
export function startPads(people) {
  for (const [who, S] of Object.entries(people)) {
    const pad = $(`#${who}-pad`);
    if (!pad) continue;
    startPad(pad, S.d, (d) => {
      S.d = d;
      $(`#${who}-clear`).hidden = false;
      if (!S.bad.ink || !isSigned(d)) return;
      delete S.bad.ink;
      $(`#${who}-ink-err`).remove();
      pad.parentElement.classList.remove('bad');
    });
  }
}

/** Typing, tapping and ticking. Gives the name of what changed, or null when the field is not one of these. */
export function signInput(input, people) {
  const [who, what] = String(input.name || '').split('_');
  const S = people[who];
  if (!S || !(what in S)) return null;
  S[what] = input.type === 'checkbox' ? input.checked : input.value;
  if (input.type !== 'text' && S.bad[what] && S[what]) { // a tick or a choice solves it at once
    delete S.bad[what];
    const err = $(`#${who}-${what}-err`);
    if (err) err.remove();
    const box = input.closest('fieldset') || input;
    box.classList.remove('bad');
    box.removeAttribute('aria-describedby');
    input.removeAttribute('aria-invalid');
  }
  return what;
}

/** The buttons in a box: Clear, and drawing or typing. */
export function signAction(action, el, people) {
  if (!action.startsWith('sign-')) return;
  const { who } = el.dataset;
  const S = people[who];
  if (action === 'sign-clear') {
    S.d = '';
    delete S.bad.ink;
    redraw();
    $(`#${who}-pad`).scrollIntoView({ block: 'nearest' });
  }
  if (action === 'sign-how') {
    S.typing = !S.typing;
    S.bad = {};
    redraw();
    $(S.typing && who === 'sign' ? '#sign-name' : `[data-action="sign-how"][data-who="${who}"]`).focus();
  }
}
