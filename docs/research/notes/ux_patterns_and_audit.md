# Production-grade UX patterns for a school loan app (teens on phones, 60+ teachers) and an audit of STSO-Inventory

> Research method and limits. Outbound page fetches to design-system.service.gov.uk, nngroup.com and w3.org were refused by this session's network allowlist, so the findings below come from web-search result summaries of those pages (and of mirrors such as the NHS, DfE, Home Office, Parliament and Greek government design systems that adapt GOV.UK guidance). Exact page wording could not be verified word-for-word; where a summary looked uncertain this is said in "Gaps". The audit part is based on real Playwright screenshots of the student site and the teachers' app (taken against a mocked API during testing; not stored in the repo) and on the source in `web/` and `apex/`. Contrast ratios were computed with the WCAG relative-luminance formula from the hex values in `web/css/tokens.css`.

## Q1. What do authoritative design systems prescribe for forms, sign-in, errors, status tags, step-by-step flows, check answers, confirmation pages, empty states, notifications and accessibility?

### Takeaway
Government design systems agree on a small, boring and well-tested set of rules. Ask one thing per page, with a back link and a "Continue" button. Show errors next to the field and in a summary at the top that receives focus. Error text says what to do, with no "please", "invalid" or "sorry". Before sending, show a "Check your answers" page with a "Change" link per row. Afterwards, show a confirmation page with a reference number and "what happens next". Use tags only for status. Use 19px body text. STSO already follows many of these, but not all, and none of the systems endorses decorative motion or effects.

### Cited Findings
**Question pages / step-by-step flows**
- GOV.UK question pages need three things: a back link, a page heading, and a continue button. Add a progress indicator only if research shows it helps. — [GOV.UK Design System: Question pages](https://design-system.service.gov.uk/patterns/question-pages)
- "Start with one thing per page" and let user research decide when pages can be merged. — [GOV.UK Service Manual: Form structure](https://www.gov.uk/service-manual/design/form-structure). GDS researched the pattern in depth on Register to vote and GOV.UK Verify. — [GDS design notes: One thing per page (2015)](https://designnotes.blog.gov.uk/2015/07/03/one-thing-per-page/); [GDS user research blog](https://userresearch.blog.gov.uk/2015/08/13/no-more-accordions-how-to-choose-a-form-structure/)
- The back link exists to reassure people that they can return and change earlier answers. Some users don't trust the browser back button when entering data. — [Cyprus gov design system (GOV.UK-derived)](https://gov-cy.github.io/govcy-design-system-docs/patterns/question_pages); [NHS service manual: Question pages](https://service-manual.nhs.uk/design-system/patterns/question-pages)
- A GOV.UK-derived guide specifies a button labelled "Continue" rather than "Next". No research citation was found for this label. — [Greek gov.gr service guide](https://guide.services.gov.gr/docs/questions-pages)
- USWDS / VA step indicators: use short or single-word labels. Mark the current step with `aria-current`. The step indicator is not a substitute for a page heading. VA guidance says not to use a step indicator for short forms with fewer than three sections. — [USWDS step indicator](https://designsystem.digital.gov/components/step-indicator/); [VA clinical design: Step indicator](https://department-of-veterans-affairs.github.io/clinical-design/components/step-indicator); [VA segmented progress bar](https://design.va.gov/components/form/progress-bar-segmented)

**Error messages and validation**
- GOV.UK validation pattern: show an error summary at the top of the page and move keyboard focus to it. Show error messages next to the fields. Do not use HTML5 (browser) validation. — [GOV.UK Design System: Validation](https://design-system.service.gov.uk/patterns/validation) (via search summary)
- The error message should explain what went wrong and how to fix it. Avoid "valid"/"invalid" because they don't explain why or how to fix it. — [DfE design history: making error messages consistent](https://design-histories.education.gov.uk/record-concerns-and-support-for-trusts/making-error-messages-more-consistent), summarising [GOV.UK Error message](https://design-system.service.gov.uk/components/error-message)
- Don't use "please", because it implies the user has a choice. Current GOV.UK tone guidance says not to use "Please" or "Sorry" in validation messages. — [DfE design history](https://design-histories.education.gov.uk/record-concerns-and-support-for-trusts/making-error-messages-more-consistent); [The National Archives design guide](https://www.nationalarchives.gov.uk/design-guide/forms/checkboxes/)
- Don't repeat hint text in the error. "Enter your first name" is clearer than "First name must have an entry". — [UK Parliament design system: Writing error messages](https://designsystem.parliament.uk/how-tos/writing-error-messages/)
- If the format is wrong, give the correct format in the error. — [Home Office design system: Error messages](https://design.homeoffice.gov.uk/accessibility/interactivity/error-messages)
- "There is a problem" and "Information is missing" are examples of non-descriptive errors to avoid. — [DfE accessibility hub: Error messages](https://accessibility.education.gov.uk/knowledge-hub/common-issues/error-messages)

**Check answers**
- Each "Change" link is followed by visually hidden text naming the answer it edits, e.g. "Change contact details". — [GOV.UK Design System: Check answers](https://design-system.service.gov.uk/patterns/check-answers). Hidden text helps screen-reader users and is "especially useful on Check your answers pages". — [DfE accessibility hub: Non-descriptive links](https://accessibility.education.gov.uk/knowledge-hub/common-issues/links)
- Caveat: hidden link text that is hard to guess can make links hard to activate by voice control. Defra recommends putting the link text visibly in the link where possible. — [Defra accessibility checklist](https://defra-design.github.io/accessibility/resources/content/checklist-of-common-accessibility-errors-found-in-new-services)

**Confirmation pages**
- Confirmation pages "reassure users that they have completed a transaction and help them understand what to expect next". They use the green Panel component (`govuk-panel--confirmation`) with an `h1`. Some users bookmark the confirmation page as a receipt, so allow them to return to it. — [GOV.UK Design System: Confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages); [GOV.UK Panel](https://design-system.service.gov.uk/components/panel)
- NHS version: must include a confirmation panel and "details about what will happen next and when". The reference number is optional, shown only if people need to keep it. Don't put too many components on the page, because research suggests they overwhelm people. — [NHS service manual: Confirmation page](https://service-manual.nhs.uk/design-system/patterns/confirmation-page)

**Status tags**
- GOV.UK: tags are used only to indicate a status. — [GOV.UK Design System: Tag](https://design-system.service.gov.uk/components/tag/). GDS later revised the task-list status tags and wanted the changes applied to tags more widely. — [GDS design notes, Dec 2023](https://designnotes.blog.gov.uk/2023/12/15/working-as-a-community-to-iterate-the-task-list-pattern/). Task-list states are plain words such as "Not started", "In progress" and "Completed". — [HMRC (archived) status tags](https://design.tax.service.gov.uk/hmrc-design-patterns/status-tags-in-task-list-pages)

**Typography**
- GOV.UK's default body text was 16px on small screens and 19px on large screens. GOV.UK Frontend v6 made it 19px on all screen sizes, "increasing the size of text on small screens, improving legibility and accessibility". — [GOV.UK type scale](https://design-system.service.gov.uk/styles/type-scale); [Using the updated type scale](https://design-system.service.gov.uk/get-started/new-type-scale). NHS uses the same 19px/16px pattern. — [NHS typography](https://service-manual.nhs.uk/design-system/styles/typography)
- Apple HIG (iOS/iPadOS): the default text size is 17pt and the minimum is 11pt. Thin custom font weights should go above these sizes. — [Apple HIG: Typography](https://developer.apple.com/design/human-interface-guidelines/typography). Secondary sources say Material recommends a minimum of 16sp for body text; this was not verified on Google's own pages. — [learnui.design summary](https://www.learnui.design/blog/ios-font-size-guidelines.html)

**Touch targets and WCAG 2.2**
- WCAG 2.2 SC 2.5.8 (AA): targets must be at least 24×24 CSS px, or spaced so that a 24px circle on each doesn't touch another target. Inline text links are exempt. SC 2.5.5 (AAA) asks for 44×44. Apple recommends 44×44 pt and Material 48×48 dp. — [W3C Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum); [TetraLogical: target size](https://tetralogical.com/blog/2022/12/20/foundations-target-size/); [Smashing Magazine 2024](https://smashingmagazine.com/2024/07/getting-bottom-minimum-wcag-conformant-interactive-element-size/)
- WCAG 2.2 SC 3.3.8 Accessible Authentication (AA): support password managers and copy-paste, and don't block paste. — [W3C Understanding 3.3.8](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication); [Auth0 guide](https://auth0.com/blog/an-accessible-guide-to-wcag-3-3-8-authentication-without-frustration/); [Hidde de Vries: password managers](https://hidde.blog/making-password-managers-play-ball-with-your-login-form/)
- SC 3.3.7 Redundant Entry (A): don't make users retype information given earlier in the same process (passwords are exempt). SC 2.4.11 Focus Not Obscured (AA): a focused element must not be entirely hidden by sticky headers, footers or modals. — [W3C: What's new in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/); [WebAIM WCAG 2.2](https://webaim.org/standards/wcag/wcag22)
- Contrast (SC 1.4.3, AA): 4.5:1 for normal text. — cited in [Google Design: Material dark theme](https://design.google/library/material-design-dark-theme). The 3:1 threshold for large text (≥24px, or ≥18.66px bold) is from [W3C Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum) (well-established; not re-fetched this session).

**Motion**
- SC 2.2.2 Pause, Stop, Hide (Level A): content that moves, blinks or scrolls, starts automatically, lasts more than 5 seconds and is shown alongside other content must have a mechanism to pause, stop or hide it. — [W3C Understanding 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide)
- SC 2.3.3 (AAA): non-essential motion triggered by interaction must be possible to disable, because it can trigger vestibular reactions. — [W3C Understanding 2.3.3](https://w3.org/WAI/WCAG21/Understanding/animation-from-interactions)

**Dark theme**
- Material's recommended dark surface is #121212 (dark grey, not pure black). Higher elevation means a lighter surface. Use desaturated, lighter tones of brand colours so text passes 4.5:1 on every surface. — [Material 2: Dark theme](https://m2.material.io/design/color/dark-theme); [Google Design: Material dark theme](https://design.google/library/material-design-dark-theme)

**Empty states**
- Empty states should communicate system status, increase learnability and give direct pathways to key tasks. A common failure is showing "no items" while data is still loading. A blank area leaves users unsure whether something is loading, broken or empty. — [NN/g: Empty states in complex applications](https://nngroup.com/articles/empty-state-interface-design); [NN/g video](https://www.nngroup.com/videos/empty-states-in-application-design-guidelines/)

**Malaysia: MyDS**
- MYDS (Malaysia Government Design System) exists at design.digital.gov.my. It is a beta with about 37 components, a Figma library, a masthead ("Official Malaysia Government Website", .gov.my) and a login template. MYDS v1.0.0 (Beta) was released in January 2025, and phase 1 limited the developer community to government officers. — [design.digital.gov.my](https://design.digital.gov.my/); [MYDS login template](https://design.digital.gov.my/en/docs/develop/login); [myds-awesome (GitHub)](https://github.com/govtechmy/myds-awesome)

### Inferences
- STSO's Borrow wizard (pick → return month → check → send) already matches the question-page / check-answers / confirmation chain. The remaining gap is polish and consistency, not structure.
- For the APEX teacher side, GOV.UK's body text size (19px) and target size (44–48px) are the right benchmarks, not the WCAG minimum of 24px, because the users are 60+.
- MyDS is still in beta and its documentation is aimed at government agencies. STSO doesn't need to adopt it, but its masthead/footer conventions show what Malaysian users associate with "official". A school system could borrow the plain, white, MyDS/GOV.UK-like look for trust, without the government masthead (which only `.gov.my` sites may use).

### Gaps
- The full text of the GOV.UK error-message page (e.g. exact "Error:" prefix rules) and of the GOV.UK tag colour table could not be fetched. Both were confirmed only via summaries and mirrors.
- The exact "Accept and send" button wording on GOV.UK check-answers pages could not be confirmed.
- The Material 3 type scale (Body Large 16sp) and Material 3 dark-theme pages were not retrieved. The dark-theme facts above come from Material 2-era Google pages.
- No GOV.UK/NHS/USWDS guidance on notifications (email/SMS content patterns) was retrieved.
- MyDS component details (colours, font sizes, form patterns) could not be fetched.

## Q2. What does research say about designing for older adults (60+) and for teenagers (font size, tap targets, contrast, motion, decorative animation, jargon, trust)?

### Takeaway
Both groups do worse with small, light-grey text, clutter and decoration than designers expect. Older adults mainly struggle to read small, low-contrast text and to hit small targets, and they suffer from information overload. Teens perform worse than adults: they read less well and are less patient. Contrary to the stereotype, they don't want multimedia-heavy sites; they succeed most on plain, standard e-commerce-style sites that need little reading. Light (positive-polarity) screens are measurably easier for older adults.

### Cited Findings
**Older adults**
- NN/g's older-adult studies: 44 users on 17 sites (2001), 31 users on 29 sites (2013), and a 2018–19 round (12 websites and 6 apps with 18 older adults, focus groups with 20, and observation of 10). NN/g defines older adults as 65+. — [NN/g: Usability for seniors, improvements](https://www.nngroup.com/articles/usability-seniors-improvements/); [NN/g report: UX design for seniors](https://www.nngroup.com/reports/senior-citizens-on-the-web/)
- "Interface text on mobile apps was often too small and lightly colored for older adults to read comfortably." Interactive elements (buttons, dropdowns, links) are often too small to click or tap. All sites should let users increase text size. — [NN/g (search summary of seniors research)](https://www.nngroup.com/articles/usability-seniors-improvements/)
- Eyesight declines enough in the 40s to need somewhat larger fonts, so the need starts well before 65. — [NN/g: Why design for older adults](https://www.nngroup.com/alertbox/seniors.html)
- Older adults' digital literacy is rising; many used computers at work. Smartphone ownership among people over 65 quadrupled from 2011 to 2016. — [NN/g: Changes in how older adults use computers](https://www.nngroup.com/videos/changes-seniors-computers/)
- A systematic review of font size on mobile found that older adults prefer larger fonts, but beyond a critical size readability declines, and no single number suits all users. — [Hou et al., Frontiers in Psychology 2022](https://www.frontiersin.org/articles/10.3389/fpsyg.2022.931646/full)
- W3C WAI-AGE: existing WCAG standards cover most older-user needs. Information overload was one of the most common issues found. — [W3C WAI: Older users](https://www.w3.org/WAI/older-users/); [WAI literature review](https://www.w3.org/WAI/older-users/literature/); [Developing websites for older people](https://w3.org/WAI/older-users/developing/)

**Light vs dark for older adults**
- NN/g's literature review (not original research): light mode (dark text on a light background) gives better performance. The benefit is smaller for older adults, but still present. People don't perceive the difference even when they perform better. — [NN/g: Dark mode vs. light mode](https://www.nngroup.com/articles/dark-mode/)
- A Leeds study (n=173) found higher cognitive scores in light mode than in dark mode. — [White Rose eprints 231852](https://eprints.whiterose.ac.uk/id/eprint/231852)
- In While & Sarvghad (IEEE VIS 2024), positive-contrast (light) designs improved visual acuity and proofreading for both older and younger adults. The paper cites Sethi & Ziat: older adults prefer positive contrast to minimise mental fatigue, and face higher cognitive load with dark mode in bright environments. — [arXiv 2409.10841](https://arxiv.org/abs/2409.10841v1)

**Teenagers (13–17)**
- NN/g: 100 teens tested 210 websites and 30 apps over three rounds in 13 years. Teens are "(over)confident in their web abilities, but they perform worse than adults". Lower reading levels, impatience and undeveloped research skills reduce their task success, so they need "simple, relatable sites". — [NN/g report: UX design for teenagers](https://www.nngroup.com/reports/teenagers-on-the-web/); [NN/g article](https://nngroup.com/articles/usability-of-websites-for-teenagers)
- The research refutes the stereotypes that "teens just want to be entertained online with graphics and multimedia" and that "teens are tech-savvy". "Nothing deters younger audiences more than a cluttered screen full of text." Teens succeeded most on e-commerce sites, which followed design standards and needed little reading. — [NN/g teenagers report](https://www.nngroup.com/reports/teenagers-on-the-web/)

**Trust**
- Stanford Web Credibility study (2,684 people): 46.1% judged credibility partly by "overall design or look" ("To look good is to be good" – B.J. Fogg). For finance sites the figure was 54.6%. — [Stanford Web Credibility Project (Wikipedia)](https://en.wikipedia.org/wiki/Stanford_Web_Credibility_Project); [Stanford credibility guidelines](https://credibility.stanford.edu/guidelines); [ClickZ](https://clickz.com/study-for-site-cred-looks-matter/56564/)

### Inferences
- "Production-grade" for these two audiences means plain and legible, not atmospheric. The NN/g teen finding (standards-following e-commerce sites win) and the older-adult findings (small light-grey text, small targets, overload) point the same way.
- For the 60+ teachers: body text of at least 18–19px, no text below 16px, targets of 44–48px, dark text on a light background by default, and no uppercase micro-labels.
- Trust comes from looking orderly and finished (Stanford). Spotlights and gold dust don't add trust; consistent alignment, tidy tables and predictable controls do.

### Gaps
- NN/g's 2019 article "Usability for Older Adults: Challenges and Changes" and its 87 guidelines were not retrieved in full. Exact NN/g recommended pixel sizes for seniors are not confirmed here.
- No research specific to Malaysian secondary students or Malaysian teachers aged 60 was found.
- No source was found on whether teens prefer dark mode for utility apps.

## Q3. What makes an interface feel "production grade" (consistency, spacing/type scale, micro-interactions, skeletons, optimistic UI, error recovery, perceived performance, PWA/installability, push, dark mode, WCAG 2.2 AA)?

### Takeaway
Polish is measurable. Three markers stand out:
- **Speed:** pass Core Web Vitals (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1 at the 75th percentile).
- **Responsiveness:** respect the 0.1s/1s/10s limits, with skeletons for full-page loads under 10s.
- **Installability:** a web manifest (required on iOS 16.4–18 for push, and for Chrome's install prompt).

The rest is consistency: one spacing/type scale, one status vocabulary, predictable error recovery, and WCAG 2.2 AA.

### Cited Findings
- Core Web Vitals "good" thresholds: LCP ≤ 2,500ms, INP ≤ 200ms, CLS ≤ 0.1. "Poor" is above 4,000ms, 500ms and 0.25 respectively. A page passes when all three are met at the 75th percentile of page views; measure mobile and desktop separately. — [web.dev: Defining CWV thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds); [web.dev: Web Vitals](https://web.dev/vitals/)
- Response-time limits: 0.1s feels instantaneous, 1s keeps flow, and 10s is the attention limit. Show a percent-done indicator beyond 10s. — [NN/g response time topic](https://www.nngroup.com/topic/response-time/); [Jakob Nielsen, UX Tigers: progress indicators](https://www.uxtigers.com/post/progress-indicators)
- Use skeleton screens for full-page loads that take under 10s. Other design systems (SAP, Workday) start loading indicators at about 1s. — [NN/g: Skeleton screens](https://nngroup.com/articles/skeleton-screens/); [SAP Fiori skeleton loading](https://www.sap.com/design-system/fiori-design-ios/v24-12/components/progress-indicators/skeleton-loading/usage); [Workday Canvas loading](https://canvas.workday.com/v9/patterns/loading)
- Installability: the manifest needs `name`/`short_name`, 192px and 512px icons, `start_url`, and `display` set to standalone/fullscreen/minimal-ui. — [web.dev: install criteria](https://web.dev/articles/install-criteria). Chrome dropped the service-worker fetch-handler requirement (version 108 on mobile, 112 on desktop). — [Chrome blog: revisiting install criteria](https://developer.chrome.com/blog/update-install-criteria). A service worker is not required to be installable, but is used for offline support. — [MDN: Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_Installable)
- iOS/iPadOS 16.4 added Web Push for Home Screen web apps only. The site needs a manifest with `display: standalone` or `fullscreen`; without one it is saved as a bookmark that opens in Safari. Permission can only be requested in response to a direct user action (e.g. a Subscribe button). The Badging API is also supported. — [WebKit blog: Web Push for web apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/). OneSignal reports that on iOS 26+ every site added to the Home Screen opens as a web app by default, but the manifest still supplies name, icons and start URL. — [OneSignal: Web push for iOS](https://documentation.onesignal.com/docs/web-push-for-ios)
- Trackers (pull) vs. progress updates (push): a status tracker shows the latest status and earlier updates in time order, and is a fallback and a place to edit contact and communication preferences. Poor trackers bury the status in text or use internal jargon (e.g. "label created"), which increases support calls. — [NN/g: Status trackers and progress updates: 16 guidelines](https://www.nngroup.com/articles/status-tracker-progress-update/); [NN/g video: Status trackers](https://www.nngroup.com/videos/status-trackers/)
- Attention: in 2018 users spent 57% of page-viewing time above the fold (80% in 2010), 74% in the first two screenfuls, and over 65% of above-the-fold time in the top half of the viewport. — [NN/g: Scrolling and attention](https://www.nngroup.com/articles/scrolling-and-attention/)
- Modals vs pages: NN/g sees modals as appropriate for short, critical, focused steps. Other design systems say not to use dialogs for complex, multi-step or branching workflows, and to use a full page when the task needs space or navigation. — [NN/g: Modal & nonmodal dialogs](https://nngroup.com/articles/modal-nonmodal-dialog/); [Infor design: Dialog](https://design.infor.com/patterns/interactions/dialog/); [Smashing 2026: Modal vs separate page](https://www.smashingmagazine.com/2026/03/modal-separate-page-ux-decision-tree/)

### Inferences
- Production apps keep users oriented by putting their own state first ("You have Flute-1, due 31 Dec") and the main action within the first screen. Decoration does the opposite.
- Production-grade error recovery: say what happened and whether anything was saved, what to do next, and keep entered data.
- On a phone, a skeleton for any wait over about 1s, and never a blank area.
- STSO's data refreshes are pulls. Without a push channel, students must keep checking "My Request". Email to the MOE address the school now collects is the cheapest push channel. Web push is possible only once the site is an installed PWA.
- A design-token spacing scale (e.g. 4/8px steps) is standard in production systems. STSO's `tokens.css` defines type, radius and tap size but no spacing scale (spacings like 18/22/36/64px are hard-coded in `pages.css`). This is an inference from the code; no single cited source sets the scale.

### Gaps
- Optimistic UI guidance from an authoritative source was not retrieved.
- Field Core Web Vitals for the live STSO site were not measured. Lab measurement (Lighthouse/PageSpeed on a mid-range Android profile) is needed before claiming a CWV problem.
- Android web push specifics and Chrome's current notification-permission UX were not researched.

## Q4. Is a heavy decorative dark theme with animation appropriate for a utility app used by non-technical people? What do good school/utility/banking apps do?

### Takeaway
No, not as the default. The evidence favours light, plain, standard layouts for both teens and older adults:
- Light mode reads better for older adults.
- Teens don't want multimedia flourish.
- Continuous auto-motion longer than 5s needs a pause control under WCAG Level A.
- Animated entrances delay the content users came for.

Keep the brand (crest, gold accent, Fraunces for one heading level) and drop the "atmosphere" (spotlights, dust, curtain, foil shimmer, rays).

### Cited Findings
- Light mode is measurably better for older adults and in bright rooms. — [NN/g dark mode](https://www.nngroup.com/articles/dark-mode/); [arXiv 2409.10841](https://arxiv.org/abs/2409.10841v1); [Leeds/White Rose](https://eprints.whiterose.ac.uk/id/eprint/231852)
- Teens are not drawn to graphics/multimedia, and clutter deters them. — [NN/g teenagers report](https://www.nngroup.com/reports/teenagers-on-the-web/)
- Auto-starting motion longer than 5s needs pause/stop/hide (Level A). — [W3C 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide)
- Dark themes should use dark grey (#121212-class) surfaces and desaturated accents, not near-black with saturated colour. — [Material dark theme](https://m2.material.io/design/color/dark-theme)
- Maybank MAE ("Scan & Pay") lets users pay a DuitNow QR by scanning, being scanned, or uploading a QR image from the gallery, and accepts any DuitNow static/dynamic QR. — [Maybank: MAE Scan & Pay](https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/services/digital_banking/mae_scan-and-pay.page); [Maybank QRPay user FAQ](https://www.maybank2u.com.my/iwov-resources/pdf/personal/digital_banking/faq-qrpay-user.pdf)

### Inferences
- The "concert stage" identity is memorable and fits an orchestra, which is a fair brand choice. But the product is a utility: borrow, track, pay, return. A sensible split is: identity on the sign-in screen and one celebratory moment ("Request sent"), with plain utility screens everywhere else.
- The default theme should be "Auto" (follow the OS), not dark. Offer an "Effects" on/off switch in the existing Display menu, off by default for the teachers' app.

### Gaps
- Google Classroom, ClassDojo, school library apps, Touch 'n Go eWallet and Maybank MAE were not analysed screen-by-screen, because the network allowlist blocked most fetches and the research budget was spent on authoritative guidance. No cited comparison of their visual style is available here. A follow-up with screenshots is recommended.
- No research was found that specifically measures decorative ambient animation (particles, spotlights) against task success.

## Q5. Patterns for status trackers / order tracking, receipt uploads and QR payment flows in Malaysia

### Takeaway
Users want three things from a tracker: the current status, the expected date, and the stages, in plain words. They don't want internal jargon and they don't want to be sent elsewhere. For DuitNow in Malaysia, the key real-world constraint is that a student usually views the QR on the same phone they pay with. Malaysian bank apps support "upload QR from gallery", so the page must offer "Save QR to Photos" and say how to use the gallery option. Small images matter: at least one bank caps gallery QR images at 2MB.

### Cited Findings
- Order tracking is the most important self-service feature. Users mainly want order status and arrival date. 25% of tested sites failed to reliably give an expected delivery date. — [Baymard: Integrate tracking info](https://baymard.com/blog/integrate-tracking-info); [Baymard 2024 benchmark: order tracking and returns](https://baymard.com/blog/2024-benchmark-order-tracking-and-returns)
- The key tracking details are estimated delivery date, carrier name and the sub-events/stages. Avoid sending users to third-party pages, and link back to order details. — [Baymard: Accounts & self-service research 2026](https://baymard.com/blog/accounts-and-self-service-ux-research-2026); [Baymard guideline 913 (premium)](https://baymard.com/guidelines/913-info-to-include-on-order-tracking-pages)
- Keep trackers uncluttered, with the latest update prominent. Avoid internal jargon and status buried in text. — [NN/g: Status trackers](https://www.nngroup.com/articles/status-tracker-progress-update/); [UX Collective: The perfect delivery tracker](https://uxdesign.cc/the-perfect-delivery-tracker-is-about-saying-less-and-showing-more-68a12d9c4c82)
- MAE supports "upload from gallery" for DuitNow QR. — [Maybank MAE Scan & Pay](https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/services/digital_banking/mae_scan-and-pay.page). KAF: gallery QR scans fail if the image is over 2MB, and older DuitNow QR versions may be rejected; take a new, smaller screenshot. — [KAF help: Unable to scan QR codes](https://kaf.helpjuice.com/en_US/unable-to-scan-qr-codes)
- Messaging reach: about 92% of Malaysian internet users aged 16+ used WhatsApp monthly in 2024 (GWI via Statista). DOSM 2023 found WhatsApp had the most users (86.5%, 13.8 million) of six platforms. — [Statista (GWI)](https://de.statista.com/statistik/daten/studie/505966/umfrage/reichweite-von-social-networks-in-malaysia); [NST on DOSM 2023](https://nst.com.my/amp/news/nation/2023/09/958677/malaysians-mostly-use-whatsapp-and-mobile-data-go-online)

### Inferences
- STSO's tracker (Sent → Approved → Collected → Returned) and its plain headline status ("Waiting for a teacher", "Approved! Go and collect it", "You have this instrument") already match NN/g and Baymard better than most. The missing parts are dates and expectations: when each step happened, and when the next is expected (e.g. "Teachers usually reply within 3 school days").
- WhatsApp is where Malaysian parents and teens already are. The cheapest "push" is a teacher-side "Send WhatsApp message" button that opens `wa.me` with prefilled text (STSO's APEX already has a WhatsApp copy feature, `.stso-wa-copy`). Automated email to the MOE address is the next step. Web push only after the site becomes a PWA.

### Gaps
- Shopee, Grab and Amazon tracker screens were not examined directly.
- Whether a screenshot of a QR taken on the same phone decodes reliably in every Malaysian bank app is unconfirmed; test with MAE, CIMB, RHB, TNG and Boost.
- No source was found on Malaysian school practice for DuitNow receipt verification.

## Q6. AUDIT: how our real screens compare with the guidance, with concrete gaps and fixes

### Takeaway
The bones are good. STSO already does many things production systems do:
- 18px body text and 56px tap targets on the student site
- check answers with Change links that carry hidden labels
- `aria-current` on the wizard step
- a non-revealing login error, a lockout countdown and a live password-rules checklist
- `autocomplete` hints and a hidden username for password managers
- a reduced-motion media query
- skeletons on the committee page
- a stale-data notice
- status shown as words plus colour
- one-time password slips in APEX

The "student project" feel comes from:
- **The atmosphere layer:** a hero that fills the screen, delayed entrance animations, perpetual shimmer, dust and spotlight, a near-black default, and gradient "foil" text that fails contrast in light mode.
- **Unfinished details:** mid-word wrapping in tables, an unstyled native file input that overflows the card, an error shown under the wrong field, a heavy modal in APEX, 11–13px text for 60-year-olds.
- **Missing platform features:** no manifest, no install, no notifications, no QR "save to Photos".

### Cited Findings (each gap: evidence → guideline broken → concrete fix)

**Student website — high impact**

1. **The hero takes the first screen; the user's own status and actions are below the fold.**
   - Evidence: on iPhone (390 CSS px wide), `iphone-home.png` shows a 220px crest with rays, an eyebrow, a two-line display headline, an italic subtitle and a lead. "Your instruments and requests" starts about 690 CSS px down, below a typical ~660px visible viewport. On desktop light, the first request card starts at y≈780 of 860 (`v-desktop-light-home.png`). Source: `web/js/pages/home.js` (hero lines 68-80), `web/css/pages.css:5-35` (`.crest-stage` 220×220, `--fs-hero` up to 6rem).
   - Breaks: [NN/g Scrolling & attention](https://www.nngroup.com/articles/scrolling-and-attention/) (57% of viewing time above the fold, mostly in the top half); [Baymard](https://baymard.com/blog/integrate-tracking-info) (status is what users came for).
   - Fix: on Home after sign-in, drop the crest stage (keep the 40px logo in the header). Use a one-line `h1` "Hi Jia Hui" at about 28–32px. Directly under it, put a status card for each open loan (status word, item, next action and its date), then the single primary button "Borrow an instrument". Target: the first status card's top at ≤ 200 CSS px and the primary button within 600px on a 390×664 viewport. Move "How borrowing works" to the Borrow page and to the empty state.

2. **Entrance animations hide the main actions for up to about 1.9s; the first visit adds a ~2s curtain.**
   - Evidence: `pages.css:31-35` animates the hero text with `rise-in 1s` and delays of 0.2–0.6s. `pages.css:58-60` delays the three choice cards by 0.7–0.9s (plus 1s duration). `base.css:92-95` runs the curtain for about 2s once per session. In the full-page capture `iphone-home.png`, the choice cards area is a ~500px blank gap, and `v-desktop-light-home.png` shows the hero lead missing (still at opacity 0).
   - Breaks: [NN/g 0.1/1/10s limits](https://www.nngroup.com/topic/response-time/). Blank areas leave users unsure whether something is loading, broken or empty ([NN/g empty states](https://nngroup.com/articles/empty-state-interface-design)). Opacity-0 content may also delay the LCP paint; this is an inference, so measure it.
   - Fix: delete the entrance delays on Home, Borrow and My Request. Render instantly, and keep at most a single 150–200ms fade on route change (already done via View Transitions). Remove the curtain, or show it only once ever, on first sign-in.

3. **Perpetual decorative motion without an on-page pause control.**
   - Evidence: `components.css:19` `.foil` runs a `foil 7s … infinite` shimmer on every display heading. `base.css:53` `breathe 9s infinite`. `pages.css:25` `halo` keyframes on the crest. `web/js/stage.js` drifts canvas gold dust and a pointer-following spotlight. `prefers-reduced-motion` is honoured (`base.css:250`, `stage.js:6`), but there is no visible control.
   - Breaks: [WCAG 2.2.2 Pause, Stop, Hide (Level A)](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide) (auto-start, more than 5s, shown alongside content). The OS setting alone is not a mechanism on the page.
   - Fix: make all loops one-shot (stop at 5s or less), or add "Stage effects: On/Off" to the existing Display menu, default Off. Stop the dust canvas entirely on Home, Borrow and My Request; it also costs battery and CPU on low-end Android (inference).

4. **Near-black dark theme as the default.**
   - Evidence: `tokens.css:10` `--bg:#0b0908`; `index.html` `color-scheme "dark light"`; most screenshots render dark.
   - Breaks: light mode is better for older adults and in bright classrooms ([NN/g](https://www.nngroup.com/articles/dark-mode/), [arXiv 2409.10841](https://arxiv.org/abs/2409.10841v1)). Material recommends #121212-class dark grey, not near-black ([Material](https://m2.material.io/design/color/dark-theme)).
   - Fix: default to "Auto" (follow the OS) with light as the fallback. Lift the dark `--bg` to about #141210 and `--surface-solid` to about #1c1915. Keep gold for primary buttons and the current-step dot only, not for large text blocks.

5. **"Foil" gradient headline text fails contrast in light mode.**
   - Evidence: `tokens.css` light `--foil` stops include #d9a514 and #c8930a on `--bg:#fbf6ea`. Computed contrast is 2.08:1 and 2.55:1, below the 3:1 needed even for large text (#b8860b is 3.02:1). It is used on "Hi Jia Hui", "Your request is in!" and "Sign in" (`home.js:75`, `borrow.js:116`).
   - Breaks: [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum).
   - Fix: solid `--gold-ink` #8a5a00 (5.5:1 on ivory) or `--ink` for headings in light mode. Keep foil, if at all, only for the logo wordmark.

6. **Receipt upload: error under the wrong field; native file input unstyled and overflowing.**
   - Evidence: `iphone-my-request.png` shows "Please choose your receipt screenshot first" under "Transfer reference (optional)", not under the file control. The native "Choose File" control and the reference input run past the card's right edge at 390px. Source: `status.js:108-114, 181-182`.
   - Breaks: [GOV.UK validation](https://design-system.service.gov.uk/patterns/validation) (error next to its field), [no "please"](https://design-histories.education.gov.uk/record-concerns-and-support-for-trusts/making-error-messages-more-consistent), and SC 1.4.10 reflow (inference: content clipped at 390px).
   - Fix: a full-width button styled like `.btn` labelled "Choose receipt from Photos" (visually wrapping the `<input type=file>`). After picking, show a thumbnail with the file name, a "Change" link and the size. Put the error directly above the control, e.g. "Select a screenshot of your DuitNow receipt" (prefix "Error:" for screen readers). Add `max-width:100%` and `min-width:0` to the inputs in `.duitnow` grid children.

7. **DuitNow QR is shown on the same phone the student pays with, and there is no "save to Photos" or gallery instruction.**
   - Evidence: `status.js:95` links the QR image `target=_blank` with "Tap QR to enlarge". There is no download/save option, and the steps don't mention the gallery.
   - Breaks: the real Malaysian flow, where bank apps scan or upload the QR from the gallery ([Maybank MAE](https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/services/digital_banking/mae_scan-and-pay.page)); gallery images over 2MB can be rejected ([KAF](https://kaf.helpjuice.com/en_US/unable-to-scan-qr-codes)).
   - Fix: add a primary button "Save QR to Photos" (`<a download="STSO-DuitNow-QR.png">`, image kept well under 1MB). Step 1 becomes: "Open your bank or e-wallet app → Scan → choose the QR from your Photos/Gallery. Or scan it from a friend's or parent's screen." Show the exact amount (RM10) in large type, add "Copy reference" next to the example reference, and keep the "Pay only once" warning.

8. **Committee tables wrap words and numbers mid-token.**
   - Evidence: `desktop-committee.png` shows "Yamah|a", "Eastma|n", "RM3,50|0". Source: `pages.css:453` `.committee { overflow-wrap: anywhere; }`.
   - Breaks: basic typographic polish and credibility ([Stanford: look affects credibility](https://en.wikipedia.org/wiki/Stanford_Web_Credibility_Project)).
   - Fix: scope `overflow-wrap:anywhere` to the Remark column only. Use `white-space:nowrap; font-variant-numeric:tabular-nums; text-align:right` for money and dates. Wrap the table in `overflow-x:auto` with a visible scroll hint, or switch to stacked cards below 900px (already partly done at `components.css:181`).

**Student website — medium impact**

9. **The 4-step tracker labels are small and faint, with no dates or expectations.**
   - Evidence: `pages.css:289` `.tracker li` 0.875rem (14px) in `--faint`. `iphone-my-request.png` shows "Sent / Approved / Collected / Returned" with no timestamps.
   - Breaks: [Baymard](https://baymard.com/blog/integrate-tracking-info) (show expected dates and sub-event stages); [NN/g status trackers](https://www.nngroup.com/articles/status-tracker-progress-update/) (time-ordered updates).
   - Fix: labels at 15–16px in `--muted`, with a date under each completed step ("12 Dec") and an expectation under the current step ("Usually 1–3 school days"). Add a line such as "We'll email you at m-1001@moe-dl.edu.my when it's approved" once email notifications exist.

10. **Borrow step 1: "Next" is about 2,000px below on small phones, with no sticky action.**
    - Evidence: `w320-light-borrow.png` shows 20 instrument cards, with "Next" only after the full list. The selection summary ("Nothing chosen yet.") sits at the top.
    - Breaks: [NN/g scrolling](https://www.nngroup.com/articles/scrolling-and-attention/); the teen impatience finding ([NN/g teens](https://www.nngroup.com/reports/teenagers-on-the-web/)).
    - Fix: a sticky bottom action bar above the tab bar ("Violin-1 chosen · Next →"), shown once one item is picked. Keep `scroll-padding-bottom` equal to the tab bar plus action bar height so focused cards aren't hidden ([WCAG 2.4.11](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)). Currently only `scroll-padding-top:96px` is set (`base.css:4`).

11. **Small UI text in chrome.**
    - Evidence: tab-bar labels are 13px (`base.css:239`), and "My Request" wraps to two lines at 320px (`w320-light-borrow.png`). The brand subtitle is 13px (`base.css:118`). Eyebrows and panel labels are 14px uppercase with 0.08–0.16em tracking ("SIGNED IN AS", "COLOUR", "TEXT SIZE": `base.css:141`, `components.css:7`).
    - Breaks: [NN/g](https://www.nngroup.com/articles/usability-seniors-improvements/) (small, light text is the top readability problem); [GOV.UK 19px body](https://design-system.service.gov.uk/get-started/new-type-scale).
    - Fix: tab labels at 14–15px with shorter words ("Home / Borrow / My loans / Instruments"). Remove most uppercase eyebrows, or set them in sentence case at 15px.

12. **"The system is resting. Try again later."**
    - Evidence: `login.js:43`, `pieces.js:21`.
    - Breaks: [DfE](https://accessibility.education.gov.uk/knowledge-hub/common-issues/error-messages) (non-descriptive errors); [GOV.UK](https://design-histories.education.gov.uk/record-concerns-and-support-for-trusts/making-error-messages-more-consistent) (say what happened and what to do).
    - Fix: "The loan system is not working at the moment. Nothing has been sent. Try again in 10 minutes, or ask an orchestra teacher." If a request was in progress, say whether it was saved.

13. **No web app manifest or service worker: the site can't be installed or receive push, and has no offline state.**
    - Evidence: `index.html` has `apple-touch-icon` and `theme-color` but no `<link rel="manifest">`; there is no service worker in `web/js/`.
    - Breaks: [web.dev install criteria](https://web.dev/articles/install-criteria); [WebKit: iOS push only for Home Screen web apps with a manifest](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
    - Fix: add `manifest.webmanifest` (name "STSO Instruments", short_name "STSO", 192/512 icons including a maskable one, `start_url:"/#/"`, `display:"standalone"`, `background_color`/`theme_color` from the tokens). Add a small service worker that caches the app shell and shows "You're offline. Showing your last saved requests from 14 Dec, 3:10 pm." Add an "Add STSO to your Home Screen" tip on My Request (iOS: Share → Add to Home Screen).

14. **No push channel: students must keep checking.**
    - Evidence: the tracker is pull-only ("Refresh status" link on My Request).
    - Breaks: [NN/g](https://www.nngroup.com/articles/status-tracker-progress-update/) (trackers are pull; progress updates should be push).
    - Fix, in this order:
      1. Teacher-side one-tap WhatsApp/email message templates at Approve, Hand over and Overdue (WhatsApp reaches about 92% of Malaysian internet users; [Statista/GWI](https://de.statista.com/statistik/daten/studie/505966/umfrage/reichweite-von-social-networks-in-malaysia)).
      2. Automated email to the MOE address on status change.
      3. Opt-in web push via a "Notify me" button for installed PWA users.

15. **Confirmation page: good structure, small reference number, no "when".**
    - Evidence: `borrow.js:111-128` has the request number as a 14px eyebrow, the heading "Your request is in!", 4 next steps and an animated ring. There is no expected reply time and no notification promise.
    - Breaks: [NHS confirmation page](https://service-manual.nhs.uk/design-system/patterns/confirmation-page) ("what will happen next and when").
    - Fix: a panel with "Request sent" and "Your reference: 45" at 24px or more. Under step 1 add "A teacher usually decides within 3 school days." Keep the page reachable from My Request (users bookmark confirmations: [GOV.UK](https://design-system.service.gov.uk/patterns/confirmation-pages)).

16. **Full-page screenshots show the sticky header and the "Skip to main content" link overlapping content** (`iphone-wrong-password.png`, `iphone-my-request.png`, `iphone-borrow-slip.png`). This is most likely a full-page-capture artefact of fixed elements, not a live bug, but it is worth checking on a real device. The skip link should only appear on keyboard focus, and the focused field must not sit under the 70px sticky header ([WCAG 2.4.11](https://webaim.org/standards/wcag/wcag22)).

**Teachers' APEX app (60+ users)**

17. **Text sizes of 11.5–13.6px across the custom components.**
    - Evidence: `apex/stso.css:216` (0.75rem uppercase), `:421` (0.72rem), `:450` and `:692` (0.85rem), `:623` (0.84rem), `:259` (13px theme picker), `:781` pills 0.9rem. In `01-home-light.png`, tile subtitles ("1 waiting", "0 to collect") and row meta ("5 Bestari · Violin · request 41, sent 12 Dec") look about 14–15px grey.
    - Breaks: [NN/g older adults](https://www.nngroup.com/articles/usability-seniors-improvements/) (text too small and lightly coloured); [GOV.UK 19px](https://design-system.service.gov.uk/get-started/new-type-scale); [Apple 17pt default](https://developer.apple.com/design/human-interface-guidelines/typography).
    - Fix: set `--a-base-font-size` / body to 18px (19px when "Bigger Text" is on). No text below 16px. Meta text in `--stso-text` rather than grey where it carries information (counts, dates). Remove uppercase micro-labels.

18. **Theme picker targets are 36px tall on mouse devices** (`stso.css:259`, only 44px with `pointer:coarse`). This passes WCAG 2.5.8 (24px), but older users with tremor benefit from 44px ([TetraLogical](https://tetralogical.com/blog/2022/12/20/foundations-target-size/); [Apple 44pt](https://developer.apple.com/design/human-interface-guidelines/typography)). Fix: 44px for all pointers.

19. **"Student logins" is a large modal that holds a whole workflow** (search, class filter, five status filters, 30 student rows with inline forms, bulk create, print slips).
    - Evidence: `02-panel-light.png`, `06-bulk-result-light.png`.
    - Breaks: dialogs shouldn't host complex, multi-step workflows ([Infor](https://design.infor.com/patterns/interactions/dialog/), [Smashing 2026](https://www.smashingmagazine.com/2026/03/modal-separate-page-ux-decision-tree/); [NN/g](https://nngroup.com/articles/modal-nonmodal-dialog/) sees modals as fit for short, critical steps).
    - Fix: make it a normal APEX page, "Student logins", with a back link to Home, its own URL (bookmarkable) and browser-back support. Use modals only for the confirmations ("Reset password for Daniel Raj?", "Turn off login?"), which `08-reset-confirm-light.png` and `09-off-confirm-light.png` already do well.

20. **An inline error sits below the Save/Cancel buttons, detached from its field.**
    - Evidence: `10-error-light.png` shows the red-bordered input, then the hint, then the buttons, then "That email is already used by Tan Wei Ming." in a separate box.
    - Breaks: [GOV.UK error message](https://design-system.service.gov.uk/components/error-message) and [validation](https://design-system.service.gov.uk/patterns/validation) (message goes with the field, above the input).
    - Fix: render the message between the label and the input, in red bold with a left error bar, prefixed with a visually hidden "Error:". Keep focus on the input. Wording is already good (it names the conflict).

21. **A programmatic-focus outline shows on a non-interactive heading.**
    - Evidence: `06-bulk-result-light.png` shows a blue rectangle around "2 logins made for 5 Dinamik".
    - Fix: as on the student site (`web/css/base.css:31` `[tabindex="-1"]:focus{outline:none}`), suppress the outline for programmatically focused headings. Keep moving focus there; it is correct for screen readers ([GOV.UK validation focus guidance](https://design-system.service.gov.uk/patterns/validation)).

22. **The two apps look like two different products** (student: black and gold "stage"; teachers: royal blue Universal Theme; the older mock `apex-light-1366.png` is black and gold again). The status vocabulary differs too ("Waiting for a teacher" vs "1 waiting"; "Collected" vs "Hand Over"). This is an inference: a shared token file (one status palette and one set of status words in both apps) gives the consistency users read as "official" ([Stanford credibility](https://credibility.stanford.edu/guidelines)). Fix: one status dictionary used by both apps. Example labels and colours:

    | Status | Label | Colour |
    |---|---|---|
    | Waiting | "Waiting for approval" | amber |
    | Approved | "Ready to collect" | blue |
    | On loan | "On loan – due 31 Dec" | green |
    | Overdue | "Overdue" | red |
    | Returned | "Returned" | grey |

23. **Data-entry details to verify on APEX.** The home list shows an Approve button per request, but no visible Decline/"Ask for changes" in the row (`01-home-light.png`). If declining needs a different page, older users may not find it. Fix: put "Approve" and "Decline…" side by side, with Decline opening a short reason dialog. On phone, the Approve button (`13-phone-light-home.png`) renders pale blue; white on an estimated #4f83e6 is about 3.7:1, below 4.5:1 ([WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum)). Use #2563eb (5.17:1) or darker in every state. The colour was estimated from the screenshot, so verify it in DevTools.

**Strengths to keep (already matching guidance)**
- 18px body text, a 21px "Larger text" option, 56px `--tap`, 60px inputs, 44–48px minimum buttons (`tokens.css`, `components.css:29-37,79`). This meets or exceeds [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) and approaches [GOV.UK 19px](https://design-system.service.gov.uk/get-started/new-type-scale).
- Check answers with "Change" plus hidden labels (`borrow.js:81`), and the wizard step marked with `aria-current="step"` (`borrow.js:24`) ([GOV.UK check answers](https://design-system.service.gov.uk/patterns/check-answers); [USWDS step indicator](https://designsystem.digital.gov/components/step-indicator/)).
- Login:
  - "Email or password is wrong." doesn't reveal which one.
  - The lockout explains the rule up front ("After 5 wrong tries…") and shows a countdown.
  - Show/Hide password.
  - A live password-rules checklist.
  - `autocomplete="username"` / `"new-password"` plus a hidden username field for password managers ([WCAG 3.3.8](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication)).
  - Paste is not blocked (no paste handlers found in `login.js`).
- Status is always words plus colour (`tokens.css` comment and the screenshots). Plain-language status headlines appear on My Request.
- Reduced-motion support (`base.css:250`, `stage.js:6`, `main.js:87`). Skeleton rows on the committee page (`committee.js:159`). A stale-data notice ("Couldn't refresh just now. Showing what we had at…", `pieces.js:25`).
- An empty state with a CTA on My Request ("You haven't sent any requests yet" plus "Borrow an instrument", `status.js:155`) ([NN/g empty states](https://nngroup.com/articles/empty-state-interface-design)).
- APEX:
  - task tiles with live counts
  - "A+ Bigger Text"
  - one-time password slips with a clear warning ("These passwords will not be shown again…")
  - bulk-create results listing skipped rows with reasons in plain words
  - status chips such as "Waiting for first sign-in"

### Inferences
- Priority order for the biggest change in perceived quality per hour of work:
  1. Remove entrance delays and perpetual motion, and default the theme to Auto/light (gaps 2–4).
  2. Rebuild the Home top (gap 1).
  3. Fix the receipt/QR block (gaps 6–7).
  4. Fix table wrapping (gap 8).
  5. Bump APEX text sizes (gap 17) and move Student logins to a page (gap 19).
  6. Add the manifest and service worker (gap 13).
  7. Add notifications (gap 14).
- A simple acceptance bar for "production grade":
  - Lighthouse accessibility 100 and an axe scan with no serious issues in both themes.
  - CWV "good" on a throttled mid-range Android at 390×844.
  - No text under 16px (teachers) or 14px (students).
  - Every state (loading, empty, error, offline, success) designed for each screen.
  - Five-second-test usability checks with 3 students and 2 teachers.

### Gaps
- The audit relies on the provided screenshots and source. The live deployed site, real devices (low-end Android, iPhone SE) and Core Web Vitals were not measured.
- Instruments listing screens (`s-instruments.png`) and the APEX hand-over/return/payment flows beyond the home and Student logins panel were not audited in detail.
- The pale Approve button colour in APEX was estimated from a screenshot and must be verified in code/DevTools.
- Comparison with Google Classroom, ClassDojo, MAE, TNG, Shopee and Grab screens was not done (see Q4/Q5 gaps).
