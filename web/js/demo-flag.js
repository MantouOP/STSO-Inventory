/* Demo mode: the whole site runs on made-up data inside this browser, with
   no database (web/js/demo.js). Add ?demo to the address of a test copy,
   for example http://localhost:8080/?demo or a Vercel preview link.
   It never turns on at the real site's address, so students can't land in it. */

const LIVE_HOSTS = ['stso-inventory.vercel.app'];

export const DEMO = typeof location !== 'undefined'
  && new URLSearchParams(location.search).has('demo')
  && !LIVE_HOSTS.includes(location.hostname);

/** Accounts the demo sign-in page offers as one-tap buttons. */
export const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'm-1004@moe-dl.edu.my', password: 'Bow-and-Strings', note: 'Haziq has one overdue trumpet and a fee to pay' },
  { label: 'Committee member', email: 'm-1001@moe-dl.edu.my', password: 'Bow-and-Strings', note: 'Jia Hui is President, so she also sees the Committee pages' },
  { label: 'New student', email: 'm-1020@moe-dl.edu.my', password: 'KM7Q-4RTP', note: 'First sign-in with a temporary password from a teacher' },
];
