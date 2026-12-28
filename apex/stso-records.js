/* STSO teachers' app: Loan slips. Finds the slip of any loan again, also one that ended long
   ago, with its signatures and its payment receipt (sign_find in docs/LOGIN_API.md).
   stso-teachers.js loads this file only when a teacher opens it. */

/** What the badge says about a loan, and its colour. */
export function stateOf(loan) {
  if (loan.status === 'Pending') return ['Not decided yet', 'temp'];
  if (loan.status === 'Rejected') return ['Rejected', 'expired'];
  if (loan.status === 'Closed') return loan.not_collected ? ['Not collected', 'expired'] : ['Returned', 'active'];
  return loan.out_now > 0 ? ['On loan', 'plain'] : ['To collect', 'temp'];
}

/** Opens the screen over the page. t: tools from stso-teachers.js. onClosed runs once, after it closes. */
export function openSlips(t, onClosed) {
  const { element: el, button, ask, dateTime: day } = t;
  const MOST = 50; // the database sends one more when there are more

  const dlg = el('dialog', 'stso-logins stso-records');
  dlg.setAttribute('aria-labelledby', 'stso-records-title');
  const head = el('header', 'stso-logins-head');
  const titles = el('div', 'stso-logins-titles');
  const title = el('h2', '', 'Loan slips');
  title.id = 'stso-records-title';
  title.tabIndex = -1;
  titles.append(title, el('p', '', 'Signatures and payment receipts, also of old loans'));
  const back = button('stso-lbtn stso-logins-back', 'Back to Home', () => dlg.close());
  back.prepend(el('span', '', '\u2190 '));
  back.firstChild.setAttribute('aria-hidden', 'true');
  head.append(back, titles);

  const main = el('div', 'stso-logins-main');
  const field = el('label', 'stso-logins-field');
  const search = el('input', '');
  Object.assign(search, { type: 'search', placeholder: 'For example Lim 5 Bestari, or Violin-7', autocomplete: 'off', spellcheck: false });
  field.append(el('span', '', 'Find a slip by name, class, instrument or slip number'), search);
  const status = el('p', 'stso-logins-count');
  status.setAttribute('role', 'status');
  const list = el('div', 'stso-count stso-rows');
  main.append(field, status, list);
  dlg.append(head, main);

  function row(loan) {
    const [state, colour] = stateOf(loan);
    const line = button('stso-row stso-slip-row', null, () => t.showSlip(loan.loan_id));
    const who = el('span', '');
    who.append(el('b', '', loan.name), ', ' + loan.class_name);
    const paid = ['Approved', 'Closed'].includes(loan.status) ? (loan.paid_date ? ' Fee paid ' + day(loan.paid_date) + '.' : loan.not_collected ? '' : ' Fee not paid.') : '';
    line.append(who, el('span', '', loan.codes || 'No instruments'), el('span', 'stso-login-badge is-' + colour, state),
      el('small', '', 'STSO' + loan.loan_id + ', sent ' + day(loan.request_date) + '.' + paid));
    return line;
  }

  let turn = 0; // an answer that comes after a newer question is not shown
  async function find() {
    const mine = ++turn;
    const words = search.value.trim();
    try {
      const { items } = await ask('sign_find', { x04: words }, 'Loan slips need one more step on the database (15_loan_signature.sql). Ask the person who looks after the system.');
      if (mine !== turn) return;
      const some = items.slice(0, MOST);
      status.className = 'stso-logins-count';
      status.textContent = items.length > MOST ? 'The newest ' + MOST + (words ? ' that match. Add a word to find an older one.' : '. Type a name or an instrument to find an older one.')
        : !items.length ? (words ? 'No slip matches these words.' : 'There are no loans yet.')
          : items.length === 1 ? '1 slip' : items.length + ' slips';
      list.replaceChildren(...some.map(row));
      list.hidden = !some.length;
    } catch (error) {
      if (mine !== turn) return;
      status.className = 'stso-login-msg is-error';
      status.textContent = error.message;
      list.hidden = true;
    }
  }
  let typed = 0;
  search.addEventListener('input', () => {
    clearTimeout(typed);
    typed = setTimeout(find, 250);
  });
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    clearTimeout(typed);
    find();
  });

  dlg.addEventListener('close', () => {
    turn++;
    clearTimeout(typed);
    dlg.remove();
    onClosed();
  }, { once: true });
  list.hidden = true;
  status.textContent = 'Loading\u2026';
  document.body.append(dlg);
  dlg.showModal();
  title.focus();
  find();
  return { close: () => dlg.close() };
}
