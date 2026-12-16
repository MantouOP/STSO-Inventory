# Security, privacy, reliability and operations for a small Malaysian school system holding minors' data (STSO-Inventory)

> **How these notes were made (December 2026).** WebFetch was blocked in this session for most hosts (chambers.com, privacymatters.dlapiper.com, cms.law, pages.nist.gov, cheatsheetseries.owasp.org). As a result:
> - **Malaysian law points** come from search-engine excerpts of law-firm briefings and official pages, not full-text reads. Where the excerpts conflict, both versions are shown.
> - **NIST SP 800-63B-4, OWASP ASVS 5.0 and the OWASP Cheat Sheets** were read in full from their official GitHub repositories (usnistgov/800-63-4, OWASP/ASVS at 5.0/en, OWASP/CheatSheetSeries) and quoted directly.
> - **Facts about STSO's own code** were checked in this repository: `sql/13_student_login.sql`, `sql/12_payment_proofs.sql`, `sql/01_create_tables.sql`, `web/js/api.js` and `web/index.html`.
>
> **Tags used:**
> - **[LAW]** a statutory or regulatory duty, where it applies
> - **[POLICY]** a binding government or KPM policy, or a platform's contract or terms
> - **[BEST PRACTICE]** a recognised standard or industry norm with no legal force here

---

## Q1. Malaysia PDPA 2010 and Amendment Act 2024: what applies to a school club or a school, and what do the 2025 changes require?

### Takeaway
It is unclear whether the PDPA applies to STSO at all.
- The Act does not bind the Federal or State Governments (s 3(1)).
- It covers only personal data processed "in respect of commercial transactions".
- A government secondary school is very probably exempt. A government-aided school, a PIBG, or a club charging loan or repair fees is uncertain.

Even so, the 2025 regime is the right benchmark to build to:
- breach notification to the Commissioner within 72 hours
- a two-year breach register
- notices in both Malay and English
- parental consent for under-18s
- retention, integrity and security standards

The DPO and data-portability duties practically do not bite at STSO's scale, which is well under 20,000 data subjects.

### Cited Findings

**Scope and applicability [LAW]**
- Section 3(1) says the PDPA does not apply to the Federal Government or the State Governments — [lawplayer: Act 709 s 3](https://lawplayer.com/my/article/act-709/s-3); [Mondaq/Azmi & Associates](https://webiis10.mondaq.com/data-protection/1147340/malaysian-personal-data-protection-act-2010-does-it-apply-to-government-agencies).
- Commentators disagree on whether government *agencies* share the exemption:
  - Azmi & Associates argues that "Federal Government" may include government agencies because they "are invariably part of the government" — [Azmi & Associates](https://www.azmilaw.com/insights/malaysian-personal-data-protection-act-2010-does-it-apply-to-government-agencies/).
  - Conventus Law argues that bodies with their own corporate personality, such as government-owned companies, are not covered — [Conventus Law](https://conventuslaw.com/report/malaysian-personal-data-protection-act-2010-does/).
  - None of the sources found addresses schools directly.
- The PDPA governs personal data in "commercial transactions": the supply or exchange of goods or services, agency, investments, financing, banking and insurance, "whether contractual or not" — [Christopher & Lee Ong](https://www.christopherleeong.com/viewpoints/personal-data-protection/); [Global Legal Post](https://www.globallegalpost.com/lawoverborders/data-protection-law-guide-1072382791/malaysia-1020843780).
- One secondary source says public-sector data sharing is handled separately under the **Data Sharing Act 2025**, in force 28 April 2025. This is a single secondary source and has not been verified — [Christopher & Lee Ong](https://www.christopherleeong.com/viewpoints/personal-data-protection/) (as summarised in search results).

**Amendment Act 2024 timeline [LAW]**
- The Bill passed the Dewan Rakyat on 16 July 2024 and the Dewan Negara on 31 July 2024. It received Royal Assent on 9 October 2024 and was gazetted on 17 October 2024 — [Lexology](https://www.lexology.com/library/detail.aspx?g=8cec8a2a-8733-42ae-83f9-d322ba96cbea); [Baker McKenzie](https://www.bakermckenzie.com/-/media/files/insight/publications/alerts/08/malaysia-public-consultation-on-the-personal-data-protection-regulations/malaysia-personal-data-protection-amendment-act-2024-to-come-into-force--ba.pdf).
- On 24 December 2024 the Minister gazetted a phased start: **1 January 2025, 1 April 2025 and 1 June 2025** — [Conventus Law "Save the dates"](https://conventuslaw.com/report/malaysia-save-the-dates-personal-data-protection-amendments-now-in-operation/); [BlackTree](https://blacktree.nl/2025/06/04/malaysias-privacy-reform-puts-dpos-and-breach-notices-on-the-clock/).
  - The DPO, breach-notification and portability provisions started on 1 June 2025.
  - Biometric data as sensitive data, the "data controller/processor" terminology, cross-border transfer changes and the higher penalties came in the earlier phases.
  - One source gave "1 July 2025" for the final phase, which conflicts with the others — [Rajah & Tann / Legal500 summaries via search](https://www.rajahtannasia.com/?p=154128). Exactly which section started in which phase should be checked against the Gazette.

**Penalties and processors [LAW]**
- The maximum penalty for breaching the PDP Principles rose from RM300,000 and/or 2 years to **RM1,000,000 and/or 3 years** — [PwC Malaysia](https://www.pwc.com/my/en/assets/publications/2024/pwc-my-pdpa-bills-key-consideration.pdf); [Sidley](https://www.sidley.com/en/insights/newsupdates/2024/08/important-changes-to-malaysias-data-protection-laws).
- **Data processors** (for STSO this would be Oracle and Vercel, if the PDPA applied) are now *directly* bound by the Security Principle in s 9, with the same RM1 million / 3-year exposure. Before the amendment their duties were only contractual — [PwC Malaysia](https://www.pwc.com/my/en/assets/publications/2024/pwc-my-pdpa-bills-key-consideration.pdf); [Baker McKenzie](https://insightplus.bakermckenzie.com/bm/data-technology/malaysia-personal-data-protection-amendment-act-2024-to-come-into-force).

**Breach notification (Data Breach Notification Guideline) [LAW, if the PDPA applies]**
- The guideline was issued on 25 February 2025 and took effect on 1 June 2025. Circular No. 2/2025 also took effect on 1 June 2025 — [Rahmat Lim](https://www.rahmatlim.com/publication/articles/30243/issues-new-guidelines-on-appointment-of-data-protection-officer-and-data-breach-notification); [Digital Policy Alert](https://digitalpolicyalert.org/event/30315-personal-data-protection-commissioner-published-circular-on-personal-data-breach-notification-which-specifies-requirements-for-compliance-with-related-guidelines).
- **Notice to the Commissioner:** "as soon as practicable and no later than **72 hours**". Sources differ on when the clock starts:
  - Chambers says from the *occurrence* of the breach — [Chambers "Data breach: the first 72 hours"](https://chambers.com/articles/data-breach-the-first-72-hours).
  - Hogan Lovells reads it as running from *discovery* — [Hogan Lovells](https://biopreviewprod.hoganlovells.com/en/publications/malaysia-imposes-data-breach-reporting-what-your-business-needs-to-know).
- **Trigger:** notice is required only if the breach causes or is likely to cause "significant harm". That means a risk of:
  - physical harm
  - financial loss
  - a negative effect on credit records
  - loss of personal information that, combined, could enable identity fraud

  Separately, a breach of "significant scale" (reported as more than 1,000 data subjects) must be notified to the Commissioner only — [CMS](https://cms.law/en/sgp/legal-updates/new-guidelines-on-mandatory-breach-notifications-under-malaysia-s-personal-data-protection-act-2010); [OneAsia newsletter](https://oneasia.legal/en/wp-content/themes/standard_black_cmspro/img/March-Newsletter-PDPA.pdf).
- **Notice to affected individuals:** reported as "without unnecessary delay and no later than **7 days** after the initial notification to the Commissioner". Only one or two secondary sources give the 7-day figure; others say only "without unnecessary delay" — [OneAsia newsletter](https://oneasia.legal/en/wp-content/themes/standard_black_cmspro/img/March-Newsletter-PDPA.pdf); [Nishimura & Asahi](https://www.nishimura.com/sites/default/files/newsletters/file/asia_data_protection_250408_en.pdf).
- **Breach register:** keep records of *all* breaches, including those below the notification threshold, for at least **2 years** from the notification — [Chambers](https://chambers.com/articles/data-breach-the-first-72-hours) (as excerpted).
- **How to file:** the PDP website form, email to dbnpdp@pdp.gov.my with the Annex B form, or hard copy — [Chambers](https://chambers.com/articles/data-breach-the-first-72-hours) (as excerpted).

**Data Protection Officer [LAW, if the PDPA applies]**
- The DPO Guideline was issued on 25 February 2025 and took effect on 1 June 2025. A DPO is required only if a controller or processor processes:
  - personal data of **more than 20,000** data subjects;
  - sensitive personal data, *including financial information*, of **more than 10,000** data subjects; or
  - data in a way that involves regular and systematic monitoring.

  Sources: [CMS](https://cms.law/en/int/legal-updates/guidelines-on-appointment-of-data-protection-officers-in-malaysia); [OneAsia](https://oneasia.legal/en/wp-content/themes/standard_black_cmspro/img/March-Newsletter-PDPA.pdf); [Deloitte](https://www.deloitte.com/southeast-asia/en/services/consulting/perspectives/my-pdpa-dpo.html); [Rödl & Partner](https://www.roedl.com/insights/newsflash-malaysia/2025_07/malaysia-personal-data-protection-amendment-act-2024).
- The Commissioner must be told of a DPO appointment within 21 days — [Lexology](https://www.lexology.com/library/detail.aspx?g=8cec8a2a-8733-42ae-83f9-d322ba96cbea) (search summary).

**Data portability [LAW, if the PDPA applies]**
- From 1 June 2025, data subjects may ask for their data to be transmitted to another controller, "subject to technical feasibility and format compatibility" — [BlackTree](https://blacktree.nl/2025/06/04/malaysias-privacy-reform-puts-dpos-and-breach-notices-on-the-clock/); [Data Transfer Initiative](https://dtinit.org/blog/2025/07/29/data-portability-regulatory).
- The 2024 consultation proposed answering a request within 21 days, extendable by 14 days. This was a *proposal*; the final guideline text was not confirmed — [HSF Kramer](https://www.hsfkramer.com/notes/cybersecurity/2024-posts/malaysia-proposes-supplementary-guidance-to-amended-data-privacy-laws).

**Guidelines issued in 2025 [LAW / regulatory guidance]**
- **Data Breach Notification and DPO Guidelines:** 25 February 2025 (sources above).
- **Cross Border Personal Data Transfer Guideline:** 29 April 2025. Controllers must keep records of each transfer (receiver, country, data type, purpose) — [Mayer Brown](https://www.mayerbrown.com/en/insights/publications/2025/07/from-legislative-reform-to-practical-guidance-key-amendments-to-malaysias-pdpa-and-the-launch-of-cross-border-transfer-guidelines); [CMS](https://cms.law/en/int/legal-updates/malaysian-guidelines-on-cross-border-data-transfers); [Rajah & Tann](https://www.rajahtannasia.com/viewpoints/launch-of-personal-data-protection-guideline-for-cross-border-data-transfers/).
- **Data Portability Guideline:** expected in Q2 2025 and listed by Chambers without a date — [Rajah & Tann](https://www.rajahtannasia.com/viewpoints/launch-of-personal-data-protection-guideline-for-cross-border-data-transfers/); [Chambers 2026 Malaysia](https://chambers.com/practice-guides/guides/data-protection-privacy-2026/malaysia/law-and-practice).
- **Public consultations** were also run on data protection impact assessments (DPIA), data protection by design, and automated decision-making — [Baker McKenzie](https://insightplus.bakermckenzie.com/bm/data-technology/malaysia-public-consultations-on-data-protection-impact-assessments-data-protection-by-design-and-automated-decision-making-and-profiling).

**Personal Data Protection Standard 2015 [LAW, if the PDPA applies]**
- In force from 23 December 2015 under the PDP Regulations 2013 (regs 6–8). It is stated to be a *minimum* requirement — [Conventus Law (2016)](https://conventuslaw.com/report/malaysia-personal-data-protection-standards-are/); [Azmi & Associates](https://www.azmilaw.com/insights/six-6-things-your-business-need-to-know-on-personal-data-protection-in-malaysia/).
- **Security Standard:** access control (passwords), physical security, a **backup or recovery system**, a **record of access**, and protection against malware — [Azmi & Associates](https://www.azmilaw.com/insights/six-6-things-your-business-need-to-know-on-personal-data-protection-in-malaysia/); [Conventus Law](https://conventuslaw.com/report/malaysia-personal-data-protection-standards-are/).
- **Retention Standard:** destroy or permanently delete personal data once it is no longer processed or needed — [JPDP: PDP Standard 2015](https://www.pdp.gov.my/ppdpv1/en/personal-data-protection-standard-2015/).
- **Integrity Standard:** keep data accurate, complete, not misleading and up to date — [JPDP: PDP Standard 2015](https://www.pdp.gov.my/ppdpv1/en/personal-data-protection-standard-2015/).
- JPDP's Public Consultation Paper No. 04/2024 proposes to revamp these three standards. Its expectations include an update form for data subjects and prompt correction of records — [JPDP PCP 04/2024](https://www.pdp.gov.my/ppdpv1/wp-content/uploads/2025/08/JPDP-FSB-241001-Standard-PCP-ENG-TC.pdf).

**Minors and consent [LAW, if the PDPA applies]**
- The PDPA has no child-specific provisions. **Regulation 3(3) of the PDP Regulations 2013** requires consent from the parent, guardian or person with parental responsibility when the data subject is under 18 — [Linklaters](https://www.linklaters.com/insights/data-protected/data-protected---malaysia); [Chambers 2026](https://chambers.com/practice-guides/guides/data-protection-privacy-2026/malaysia/law-and-practice).
- An August 2025 consultation (22 August – 8 September 2025) proposes adding a duty to take "reasonable verification steps" when getting that parental consent. No source confirmed it had been gazetted by December 2026 — [Rahmat Lim](https://www.rahmatlim.com/publication/articles/31296/pdp-commissioner-invites-feedback-on-proposed-amendments-to-the-personal-data-protection-regulations-2013); [Baker McKenzie](https://www.bakermckenzie.com/en/insight/publications/alerts/2025/08/malaysia-public-consultation-on-the-personal-data-protection-regulations).

**Privacy notice languages [LAW, if the PDPA applies]**
- Section 7 (Notice and Choice Principle): the notice "shall be in the national and English languages", that is, **both Malay and English** — [lawplayer: Act 709 s 7](https://lawplayer.com/my/article/act-709/s-7). For an example of a bilingual corporate notice see [Deloitte Malaysia notice](https://www.deloitte.com/content/dam/assets-zone1/southeast-asia/en/docs/about/2025/sea-my-about-deloitte-notice-and-choice-principle-statement-noexp.pdf).
- A JPDP guideline reportedly requires a privacy notice to say whether personal data of children under 18 will be processed — [Chambers 2026](https://chambers.com/practice-guides/guides/data-protection-privacy-2026/malaysia/law-and-practice) (search summary).

### Inferences

**Legal position.** STSO is most plausibly part of a government school, which would put it within the s 3(1) exemption. The STSO fees for loans and repairs are a weak link to "commercial transactions". A school club should not *rely* on either argument, because:
- the exemption's reach to schools is untested;
- KPM's own policies (Q2) impose similar duties anyway; and
- parents expect PDPA-grade handling.

The safe course is to adopt the PDPA's duties as house rules and to label them "voluntary compliance" in the documentation.

**Scale.** STSO's size (hundreds of members) is far below the DPO thresholds. A *named contact person* (the teacher-in-charge) still serves the same purpose at almost no cost.

**Receipts.** DuitNow receipt screenshots can show parents' bank names or account fragments, which is "financial information". A leak could meet the "significant harm" (financial loss or identity fraud) test. This makes the receipts STSO's highest-risk data, together with IC numbers.

**Portability.** A per-student "Download my data" export (JSON or CSV) meets the portability idea cheaply. It also serves the s 12 access right.

**Concrete actions, sized for a school club:**
1. A bilingual (BM and English) privacy notice. Show it at first login and on the borrow form, and link it in the footer. It should cover:
   - what data is collected and why
   - who sees it (teachers, committee, Oracle, Vercel)
   - how long it is kept
   - who to contact
   - that IC numbers are optional or masked
   - that under-18 data is processed with parental consent
2. A parent consent record. Use a one-time consent checkbox signed by the parent, or a paper form whose reference is stored. Keep the date, version of the notice, and who recorded it.
3. A one-page breach plan with a 72-hour clock and a breach register table (date, what, who affected, actions, notified to whom). Keep entries for 2 years or more.
4. A retention schedule (see Q4).

### Gaps
- No primary text was read for:
  - the DBN Guideline
  - the DPO Guideline
  - Circular 2/2025
  - the Cross-Border Guideline
  - the Data Portability Guideline
  - the PDP Standard 2015

  All of these are on pdp.gov.my, which was not fetchable here. The 72-hour start point (occurrence or discovery) and the 7-day subject-notice rule need checking against the guideline text.
- No source states whether a KPM government school, or a club within one, is a "data controller" under the PDPA. No case law on the s 3 government exemption was found.
- The exact section-by-date mapping of the three-phase start (1 Jan, 1 Apr, 1 Jun 2025) was not confirmed from the Gazette. One source said 1 July 2025.
- The final issue date and response deadline of the Data Portability Guideline were not confirmed.
- The itemised content requirements of s 7(1) were not read in this session. From the Act, they are commonly summarised as:
  - the data and its description
  - the purposes
  - the source
  - the right of access and correction, and a contact
  - the classes of third parties it is disclosed to
  - the choices available
  - whether supplying it is obligatory or voluntary
  - the consequences of not supplying it

  Verify this list against [lawplayer s 7](https://lawplayer.com/my/article/act-709/s-7).
- The Data Sharing Act 2025 start date (28 April 2025) comes from one secondary source and is unverified.

---

## Q2. KPM/MOE policies on student data and DELIMa. Can a third-party school system use DELIMa (Google Workspace for Education) sign-in restricted to moe-dl.edu.my?

### Takeaway
Technically yes. Google sign-in with a server-side check of the ID token's `hd` claim equal to `moe-dl.edu.my` is the standard pattern.

In practice it depends on KPM, not the school:
- Under-18 DELIMa users are **blocked from unconfigured third-party apps** unless the KPM Workspace admin allows the app, or allows "basic sign-in only" apps.
- Google places the **parental-consent duty on the organisation**, meaning KPM or the school.
- KPM and public-sector policy also restrict putting non-public government data on public cloud.

So DELIMa SSO should be treated as a "try it, with a fallback" option. Keep the current MOE email plus password login as the primary method.

### Cited Findings

**Google Workspace for Education controls [POLICY]**
- Users designated as under 18 "are blocked from using unconfigured third-party apps". They see a request-access message, and the admin reviews requests under App access control — [Google Workspace Admin Help 13288950](https://support.google.com/a/answer/13288950).
- Admins set apps as **Trusted**, **Limited** or **Blocked**:
  - Trusted: the app can use Sign in with Google and request restricted and unrestricted Google data.
  - Limited: the app can use Sign in with Google and request unrestricted data only.
  - Blocked: the app cannot use Sign in with Google at all.

  Admins can also let under-18 users skip the access request for unconfigured apps that ask only for basic profile information for authentication — [Google Workspace Admin Help 13288950](https://support.google.com/a/answer/13288950); [Workspace Updates, Aug 2023](https://workspaceupdates.googleblog.com/2023/08/third-party-app-access-enhancements-for-google-workspace-edu.html).
- "For users under the age of 18, your organization is responsible for obtaining parental consent, if required by applicable law, before allowing these users to access third-party apps" — [Google Workspace Admin Help 13288950](https://support.google.com/a/answer/13288950); [Marketplace apps for under-18 users](https://support.google.com/a/answer/13437370?hl=en-HK).
- Since 2024–2025, admins must reconfirm consent *each year* for under-18 access to Google "Additional Services", or access is lost — [Workspace Updates, Mar 2025](https://workspaceupdates.googleblog.com/2025/03/consent-reconfirmation-for-under-18-education-users-accessing-additional-services.html); [Admin Help: additional services for under-18](https://knowledge.workspace.google.com/admin/getting-started/editions/manage-access-to-additional-services-for-users-designated-as-under-18?hl=en).

**DELIMa [POLICY]**
- DELIMa is KPM's digital learning platform, launched in June 2020. It runs on Google Workspace for Education, among other providers, and serves about 4.8 million students. KPM, not individual schools, administers the tenant — [Google Cloud customer story: MOE Malaysia](https://cloud.google.com/customers/moe-my); [NST](https://nst.com.my/lifestyle/bots/2020/06/600934/tech-moe-launches-delima).
- A DELIMa ID works as a Google school account. Users sign in by choosing "Google Account" and entering the school-issued credentials. This comes from an unofficial guide only — [citzen.com.my](https://citzen.com.my/sign-in-delima-school-laptop-malaysia.html).

**Verifying the domain [BEST PRACTICE / vendor guidance]**
- Google: to confirm an account belongs to a Workspace organisation, "check the `hd` claim … The domain of the `email` claim is insufficient". A missing `hd` claim means the account is not in a hosted domain. Also verify the signature, `aud`, `iss` and `exp`, and key the user on `sub` rather than email — [Google Identity: verify the ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token); [Google backend auth](https://developers.google.com/identity/sign-in/web/backend-auth).
- The `hd` *request* parameter only filters which accounts Google shows. Enforcement must happen on the ID token — [Keycloak user group](https://groups.google.com/g/keycloak-user/c/t6fv_XcGwZc); [oauth2-proxy issue #2363](https://github.com/oauth2-proxy/oauth2-proxy/issues/2363).

**KPM and public-sector policy [POLICY]**
- **KPM Polisi Keselamatan Siber v2.0:**
  - third parties are accountable for the security of KPM ICT assets they use;
  - accounts must be unique;
  - the ministry controls which accounts are allowed.

  Source: [KPM Polisi Keselamatan Siber v2.0 (moe.gov.my)](https://www.moe.gov.my/storage/files/shares/Bahagian%20dan%20Unit/Bahagian%20Pengurusan%20Maklumat/Polisi%20Keselamatan%20Siber%20v2.0%20FINAL.pdf) (search excerpt).
- **SPI KPM Bil. 3/2026, Garis Panduan Pengurusan Sekolah Selamat:** includes cyber and digital safety, and requires schools to follow procedures that protect the personal data of students and the school community — [SPI KPM Bil. 3/2026](https://www.moe.gov.my/storage/files/shares/pekeliling_dan_garis_panduan/ikhtisas/2026/SPI%20KPM%20BIL.%203%202026%20-%20GP%20PSS.pdf) (search excerpt).
- **Public-sector cloud rules:**
  - The cloud information-security guideline (SPA Bil. 2/2021, v2.0, 21 October 2024) is reported to allow only "Terbuka" (open) information on public cloud, and to prohibit RAHSIA and RAHSIA BESAR information — [MyGovUC document](https://www.mygovuc.gov.my/uploads/content-downloads/file_20250922093232.pdf); [SPA 2021 Bil. 2](https://digital.utm.my/jtict/files/2024/02/SPA-2021-Bil.2.pdf).
  - Agencies must classify data and seek MAMPU/JDN approval or exemption for cloud use — [JDN cloud FAQ](https://www.jdn.gov.my/wp-content/uploads/2024/05/3c.FAQ-CLOUD-BM-PortalMAMPU.pdf).
  - The governing policy is PKPA Bil. 1/2021, the public-sector cloud policy — [PKPA Bil. 1/2021](https://govdocs.sinarproject.org/documents/prime-ministers-department/mampu/pekeliling-kemajuan-pentadbiran-awam-pkpa-bilangan-1-tahun-2021-dasar-perkhidmatan-pengkomputeran-awan-sektor-awam.pdf/@@download/file/PEKELILING%20KEMAJUAN%20PENTADBIRAN%20AWAM%20(PKPA)%20BILANGAN%201%20TAHUN%202021%20-%20DASAR%20PERKHIDMATAN%20PENGKOMPUTERAN%20AWAN%20SEKTOR%20AWAM.pdf).
- **Social sign-in on oracleapex.com:** the free service's own notice tells users of *social sign-in* to act after the move to oracleapex.com, which suggests Google sign-in is used on that platform — [apex.oracle.com service information](https://apex.oracle.com/en/learn/getting-started/apex-oracle-com/).

### Inferences

**Feasibility.** "Sign in with Google" for students would work only if one of these is true:
- the KPM DELIMa admin has turned on "allow under-18 users to use unconfigured apps that only request basic sign-in"; or
- KPM marks the STSO OAuth client as Trusted or Limited.

The school's ICT coordinator (Guru Penyelaras ICT) or the PPD/JPN is the route to ask. A quick test with one student account will show whether sign-in is blocked.

**Benefits.** If it works, Google SSO would remove the need for:
- temporary passwords
- password storage
- lockout handling

It would also give strong domain binding, since only moe-dl.edu.my accounts with an `hd` claim are accepted.

**Implementation cost.** On oracleapex.com, the student site (a static Vercel page calling ORDS) would need to verify Google ID tokens in PL/SQL. That means fetching Google's JWKS and verifying an RS256 signature, or using a server-side component. This is non-trivial and depends on whether the free service allows outbound HTTPS (see Gaps). The teachers' APEX app can use APEX's built-in Social Sign-In more easily.

**Data classification.** STSO stores student personal data on public clouds (Oracle and Vercel). Under the public-sector classification regime this data is unlikely to be "Terbuka". This is a policy risk for a *government* school, separate from the PDPA question. The teacher-in-charge should get written approval from the school administration (Pengetua or the PK HEM) for the system to exist and hold this data.

**Recommendation.** Keep MOE-email plus password as the primary login. Run a DELIMa pilot only if KPM confirms access. In either case, keep enforcing the `@moe-dl.edu.my` email domain, as STSO already does.

### Gaps
- No official KPM circular was found that specifically governs third-party, school-built apps using DELIMa accounts or holding student data. The full texts of Polisi Keselamatan Siber KPM v2.0 and SPI Bil. 3/2026 were not read.
- The current third-party app access setting for under-18 users in the KPM DELIMa tenant is unknown and could only be learned from KPM or by testing.
- No public DELIMa privacy notice or data-sharing terms for third-party developers were found.
- Whether ORDS or PL/SQL on oracleapex.com can make outbound HTTPS calls (UTL_HTTP to Google's JWKS) was not confirmed.
- Whether a school *club's* system counts as an "agency" cloud use needing MAMPU/JDN approval is unclear.
- Whether school records fall under the National Archives Act 2003 (Akta Arkib Negara) disposal rules, which would affect retention and deletion, was not researched.

---

## Q3. Authentication best practice (NIST SP 800-63B-4, OWASP ASVS 5.0, OWASP Cheat Sheets). Are STSO's settings adequate? Passkeys and magic links?

### Takeaway
STSO's design is structurally sound:
- system-generated temporary passwords that must be changed
- 256-bit random tokens stored as SHA-256 hashes
- server-side session expiry
- lockout
- token in the POST body rather than the URL

There are three clear gaps against current standards:
1. **PBKDF2 iterations are about 60 times too low.** STSO uses 10,000 (or 5,000 on the portable path); OWASP and ASVS want **600,000** for PBKDF2-HMAC-SHA256.
2. **The 8-character minimum password** is allowed by ASVS L1, but NIST requires **15** for single-factor passwords, and there is **no blocklist** of common passwords.
3. **Tokens in localStorage** are discouraged by NIST and OWASP but explicitly *tolerated* by ASVS 5.0 (14.3.3). If kept, STSO needs a strict CSP, an idle timeout and "sign out everywhere".

### Cited Findings

**What STSO does today (checked in this repo, `sql/13_student_login.sql`):**
- PBKDF2-HMAC-SHA256 with a 16-byte random salt. Rounds are stored per account (`pw_rounds`). The defaults are `c_rounds_crypto = 10000` and `c_rounds_portable = 5000`, and the code notes they must be benchmarked to about 0.3 s per hash.
- New passwords must be 8–64 characters. There is no blocklist.
- Temporary passwords are 8 characters, valid for **14 days** (`c_temp_days`), and must be changed at first login.
- Lockout: 5 wrong tries gives 15 minutes; a second lock on the same day gives 60 minutes.
- Session tokens are `random_hex(32)`, that is 64 hex characters or 256 bits. They last 12 hours, or 30 days with "remember me".
- The token is held in localStorage ("remember") or sessionStorage (`web/js/api.js`).

**NIST SP 800-63B-4 (final, 2025), read from the official repo:**
- "Verifiers and CSPs **SHALL** require passwords that are used as a single-factor authentication mechanism to be a minimum of **15 characters** in length." Shorter passwords, but at least 8, are allowed only as part of multi-factor authentication. The maximum allowed length **SHOULD** be at least 64 — [NIST 800-63B-4 §3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/) (mirror: [usnistgov/800-63-4](https://github.com/usnistgov/800-63-4)).
- Composition rules **SHALL NOT** be imposed. Periodic password changes **SHALL NOT** be required. A change **SHALL** be forced if there is evidence of compromise — [NIST §3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).
- New passwords **SHALL** be compared against a blocklist of commonly used, expected or compromised values, and the reason for rejection **SHALL** be given. "Excessively large blocklists are of little incremental security benefit" — [NIST §3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).
- Verifiers **SHALL** allow password managers and autofill, and **SHOULD** allow paste. They **SHOULD** offer a "show password" option — [NIST §3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).
- Hashing:
  - passwords **SHALL** be salted and hashed with a suitable scheme, with a salt of at least 32 bits;
  - the cost factor **SHOULD** be "as high as practical" and increased over time;
  - a reference to the scheme and cost factor **SHOULD** be stored, to allow migration;
  - an extra keyed hash using a secret key ("pepper") **SHOULD** be applied, with the key stored separately from the hashes.

  Source: [NIST §3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).
- Throttling: no more than **100** consecutive failed attempts per account. Lower limits **MAY** be set. Suggested alternatives to hard lockout are bot challenges, and "wait after a failed attempt … that increases as the account approaches its maximum (e.g., 30 seconds up to an hour)" — [NIST §3.2.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).
- Sessions:
  - session secrets need at least 64 bits from an approved random generator;
  - they **SHOULD NOT** be placed "in insecure locations (e.g., HTML5 Local Storage) due to the potential exposure … to cross-site scripting (XSS) attacks";
  - cookies **SHOULD** be HttpOnly and use the `__Host-` prefix;
  - bearer session secrets **SHOULD NOT** persist across restarts.

  Source: [NIST §5.1](https://pages.nist.gov/800-63-4/sp800-63b/session/).
- Reauthentication:
  - **AAL1:** overall timeout **SHOULD** be no more than **30 days**; an inactivity timeout is optional.
  - **AAL2:** no more than **24 hours** overall and **1 hour** of inactivity.
  - Limits **SHALL** be documented.

  Source: [NIST §2.1.3, §2.2.3](https://pages.nist.gov/800-63-4/sp800-63b/aal/); [NIST §5](https://pages.nist.gov/800-63-4/sp800-63b/session/).
- "Email **SHALL NOT** be used for out-of-band authentication." Email confirmation codes and *issued recovery codes* are excluded from that ban — [NIST §3.1.3](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).
- Recovery codes:
  - an issued recovery code needs at least 6 random digits;
  - it is valid for at most **24 hours** when sent by email;
  - it is throttled;
  - account recovery must always send a notification.

  Source: [NIST §4.2](https://pages.nist.gov/800-63-4/sp800-63b/events/).
- Syncable passkeys can meet AAL2 under the conditions in the syncable-authenticators appendix — [NIST Appendix B](https://pages.nist.gov/800-63-4/sp800-63b/syncable/).

**OWASP ASVS 5.0, read from the official repo** (requirement numbers, with level L1/L2/L3):
- **6.2.1 (L1):** user-set passwords at least 8 characters, "although a minimum of 15 characters is strongly recommended".
- **6.2.4 (L1):** check against at least the **top 3,000** passwords that match the policy.
- **6.2.12 (L2):** check against breached passwords.
- **6.2.10 (L2):** no periodic rotation.
- **6.2.3 (L1):** a password change needs the current password.

Source: [ASVS 5.0 V6](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md).

- **6.4.1 (L1):** system-generated initial passwords must be securely random, follow the policy, and "expire after a short period of time or after they are initially used". They must not become the long-term password.
- **6.4.6 (L3):** an admin may start a reset but must not be able to choose or know the user's password.
- **6.1.1 / 6.3.1 (L1):** document the anti-brute-force controls and how they "prevent malicious account lockout".

Source: [ASVS 5.0 V6](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x15-V6-Authentication.md).

- **11.4.2 (L2), with Appendix C:** approved password hashing is **PBKDF2-HMAC-SHA-256 with at least 600,000 iterations**, or PBKDF2-HMAC-SHA-512 with at least 210,000 — [ASVS 5.0 V11](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x20-V11-Cryptography.md); [ASVS Appendix C](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x92-Appendix-C_Cryptography.md).
- Sessions:
  - **7.1.1 (L2):** document the inactivity and absolute timeouts, and justify any departure from NIST.
  - **7.3.1 / 7.3.2 (L2):** enforce both timeouts.
  - **7.2.4 (L1):** issue a new token at login.
  - **7.4.1 (L1):** invalidate the token on logout.
  - **7.4.2 (L1):** end all sessions when an account is disabled.
  - **7.4.3 (L2):** offer to end other sessions after a password change.
  - **7.4.5 (L2):** admins can end a user's sessions.
  - **7.5.2 (L2):** users can see and end their active sessions.

  Source: [ASVS 5.0 V7](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x16-V7-Session-Management.md).
- **14.3.3 (L2):** browser storage (localStorage, sessionStorage, IndexedDB, cookies) must not contain sensitive data, "**with the exception of session tokens**".
- **14.3.1 (L1):** authenticated data must be cleared from client storage after the session ends.
- **14.2.1 (L1):** sensitive data must not be sent in URLs or query strings.

  Source: [ASVS 5.0 V14](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md).

**OWASP Cheat Sheets (current main branch):**
- **Password Storage:** prefer Argon2id (19 MiB memory, t=2, p=1), then scrypt, then bcrypt (cost 10 or more). Use PBKDF2 where FIPS-140 is needed, with "PBKDF2-HMAC-SHA256: **600,000** iterations (recommended)" or SHA-512 at 220,000 — [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- **Session Management:**
  - "Do not store authentication tokens, session IDs … in `localStorage` or `sessionStorage` … a single XSS vulnerability discloses every token. Use `HttpOnly; Secure; SameSite=Strict` cookies (preferred) or a Backend-for-Frontend (BFF) pattern."
  - IDs need at least 64 bits of entropy; generate them with at least 128 bits.
  - Typical idle timeouts are 15–30 minutes for low-risk apps.

  Source: [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
- **HTML5 Security:** "Do not store session identifiers in local storage as the data is always accessible by JavaScript". Use sessionStorage instead of localStorage "if persistent storage is not needed" — [OWASP HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html).
- **Conflict to note:** ASVS 5.0 (14.3.3) explicitly permits session tokens in browser storage. The OWASP Session Cheat Sheet and NIST advise against it.

**Passkeys and magic links:**
- Magic-link risks: links can be forwarded or shared with no admin visibility, and inboxes are open on unattended or shared devices. Recommended mitigations are single-use links and short expiry (for example 15 minutes) — [Okta](https://www.okta.com/blog/product-innovation/magic-links/); [WorkOS](https://workos.com/blog/a-guide-to-magic-links).
- Passkeys suit personal devices but fit poorly on shared or kiosk devices, because "a passkey has to belong to someone" — [MojoAuth](https://mojoauth.com/blog/when-passkeys-are-the-wrong-answer-kiosks-shared-devices-frontline-workers.md); [UK NCSC: FIDO2 vs traditional credentials (2026)](https://www.ncsc.gov.uk/sites/default/files/2026-07/Comparing-the-security-properties-of-traditional-user-credentials-and-FIDO2-credentials-for-personal-use_0.pdf).

### Inferences

**1. PBKDF2 rounds (highest priority).** Run `stso_auth.benchmark` on oracleapex.com and raise `c_rounds_crypto` as high as about 0.3–0.5 s per hash allows. The aim is 100,000 or more, and 600,000 if DBMS_CRYPTO is fast enough. Login volume is tiny (tens per day), so CPU cost is negligible. The stored `pw_rounds` already allows rehashing on the next login.

If the portable path (STANDARD_HASH-based HMAC) cannot reach 100,000 or more in reasonable time:
- add a pepper, kept outside the `member_account` table (for example in a separate schema or package body not exposed through REST);
- move toward longer passwords, which add more entropy than extra rounds.

**2. Password policy.**
- Raise the minimum to 12, or ideally 15, and recommend passphrases ("three random words").
- Add a small blocklist covering:
  - the top ~3,000 common passwords
  - "stso", "orchestra", the school name
  - the student's own IC number or email
- Allow paste and add a show-password toggle.
- Do *not* add composition rules or forced rotation.

For students, 15 characters may cause friction. ASVS L1 accepts 8, so 12 plus a blocklist is a defensible middle ground. Document the choice (ASVS 7.1.1-style justification).

**3. Temporary passwords.** 14 days is long compared with ASVS 6.4.1's "short period". Reduce it to about 3–7 days; teachers can reissue with one click. The current design, where the teacher sees the generated temporary password, is acceptable at L1/L2. It only conflicts with L3 (6.4.6).

**4. Lockout.** 5 tries leading to 15/60 minutes is within NIST (100 or fewer) and fine for a club. The risk is that MOE emails are guessable, so anyone can lock a student out (malicious lockout, ASVS 6.1.1).
- Keep teacher unlock.
- Consider escalating delays (for example 30 s → 1 min → 5 min) before a hard lock.
- Add a per-IP or global rate limit if ORDS or Vercel allows it.
- Record the reasoning in the docs.

**5. Sessions.**
- 30-day "remember me" matches NIST AAL1's 30-day ceiling. 12 hours otherwise is fine.
- Add a server-side **idle timeout** for remember-me sessions (for example 7 days without use) and a "sign out of all devices" button (ASVS 7.4.3, 7.5.2).
- Let teachers kill a student's sessions, and auto-kill sessions when a member is deactivated (7.4.2, 7.4.5).
- Clear storage on logout (14.3.1).

**6. localStorage.** HttpOnly cookies would be the textbook fix. But the API is on oracleapex.com and the site on vercel.app, so cookies would be *third-party* and would be blocked by modern browsers. STSO's choice is therefore pragmatic and ASVS-compliant (14.3.3).

The compensating control is a **strict Content-Security-Policy** on Vercel (see Q6) to cut XSS risk. This also means minimising third-party scripts. Google Fonts CSS is currently loaded from fonts.googleapis.com; self-hosting the fonts would allow a tighter CSP.

**7. Passkeys and magic links.**
- Magic links need reliable outbound email (see Q5: APEX_MAIL is unconfirmed on the free service) and are weak on shared school computers.
- Passkeys are a good *optional* second method for students with their own phones, but they require WebAuthn verification server-side, which is non-trivial in PL/SQL.
- Neither is worth building before the items above.

### Gaps
- DBMS_CRYPTO PBKDF2 throughput on oracleapex.com was not measured here, so it is unknown whether 600,000 iterations fits in about 0.5 s.
- No source was found on ORDS built-in per-IP rate limiting (see Q5).
- No Malaysian or school-specific guidance on passwords for minors was found.

---

## Q4. Storing IC numbers and payment-receipt images: minimisation, masking, encryption, retention

### Takeaway
STSO stores the **full IC number** (`member.ic_no`, `NOT NULL`, `UNIQUE`). It also stores **receipt screenshots as base64 CLOBs** (`payment_proof.receipt_data`) with no deletion after verification. Both conflict with the minimisation and retention principles.
- **Lowest-effort, highest-value fix for IC numbers:** stop requiring the full number. Make it optional, or store only the last 4 digits, and use the MOE email or a school student ID as the unique key.
- **For receipts:** delete the image after a short window once a teacher has verified it, and keep only the metadata.

### Cited Findings
- **Repository facts:**
  - `sql/01_create_tables.sql`: `ic_no VARCHAR2(14) NOT NULL`, with `uq_member_ic UNIQUE (ic_no)`.
  - `sql/12_payment_proofs.sql`: `receipt_data CLOB`, a status of Submitted/Verified/Rejected, and a column for who verified it. No purge step exists.
- **[LAW, if the PDPA applies] Retention Principle and Standard:** personal data must not be kept longer than necessary, and data users must "take reasonable steps to ensure that all personal data is destroyed or deleted permanently if no longer processed". Retention periods can be set by other laws; payroll records kept for 7 years is the usual example — [JPDP: PDP Standard 2015](https://www.pdp.gov.my/ppdpv1/en/personal-data-protection-standard-2015/); [Azmi & Associates](https://www.azmilaw.com/insights/six-6-things-your-business-need-to-know-on-personal-data-protection-in-malaysia/).
- **[LAW, if the PDPA applies] Financial information:** it counts toward the "sensitive personal data, including financial information" DPO threshold, and its loss is a "significant harm" breach trigger — [OneAsia](https://oneasia.legal/en/wp-content/themes/standard_black_cmspro/img/March-Newsletter-PDPA.pdf); [CMS](https://cms.law/en/sgp/legal-updates/new-guidelines-on-mandatory-breach-notifications-under-malaysia-s-personal-data-protection-act-2010).
- **[POLICY] MyKad handling:** the National Registration Department (JPN) has warned that only authorised officers may demand or handle identity cards. This is a signal of regulatory sensitivity around MyKad, although it does not concern IC *numbers* in records — [The Vibes](https://www.thevibes.com/articles/news/109203/no-legal-right-security-guards-cannot-demand-or-scan-mykad-warns-nrd).
- **[Comparative, not Malaysian law] Singapore:** Singapore's PDPC says organisations "are generally not allowed to collect, use or disclose NRIC numbers" unless required by law or necessary to verify identity to a high degree, and recommends partial identifiers. This is the closest regional regulator guidance on national ID minimisation — [PDPC Singapore NRIC Advisory Guidelines](https://www.pdpc.gov.sg/Guidelines-and-Consultation/2020/02/Advisory-Guidelines-on-the-Personal-Data-Protection-Act-for-NRIC-and-other-National-Identification-Numbers).
- **[BEST PRACTICE] ASVS 5.0:**
  - **14.2.6:** return only the minimum sensitive data needed (for example only some digits), and mask the full value in the UI unless specifically viewed.
  - **14.2.7:** sensitive data is subject to retention classification and deleted automatically on schedule.
  - **14.2.8:** strip sensitive metadata (for example EXIF) from uploaded files.
  - **14.1.1 / 14.1.2:** classify data and document protection requirements per level.

  Source: [ASVS 5.0 V14](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x23-V14-Data-Protection.md).
- **[BEST PRACTICE] ASVS 5.0 file uploads:**
  - **5.2.1:** size limits.
  - **5.2.2:** check the extension and content magic bytes, and re-write images.
  - **5.2.6:** cap pixel dimensions.
  - **5.1.1:** document allowed types and sizes.

  Source: [ASVS 5.0 V5](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md).
- **[BEST PRACTICE] Logging:** do not log credentials or payment details; session tokens may be logged only hashed or masked — [ASVS 5.0 16.2.5](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md).

### Inferences

**IC numbers.** Ask "what breaks if we drop it?"
- If the IC number serves only as a unique identifier, replace it with the MOE email, which is already unique and used for login.
- If teachers need it (for example for an insurance or loss claim), take one of these routes:
  - make it optional and visible only to teachers, masked as `******-**-1234` in all lists and APIs, with the full value shown only on an explicit "reveal" that is logged; or
  - encrypt the column with DBMS_CRYPTO using a key held outside the table.
- **Never** return the IC number to the student website API.

**Receipts.**
1. Tell students in the upload screen to **crop out account numbers and balances**.
2. Re-encode the image client-side. This already happens in some form ("compressed receipt screenshot"), and it also strips EXIF.
3. Enforce size and type limits server-side.
4. Once status is Verified (or Rejected and resolved), keep the image for a short dispute window, then NULL the `receipt_data` column with a scheduled job. Keep amount, date, reference and verifier.
5. Suggested window: 30–90 days after verification. Note that the free service's scheduler minimum is 10 minutes, so a daily purge is fine.

**Suggested retention schedule.** All periods are best practice, to be confirmed with the school.

| Data | Keep for |
|---|---|
| Receipt images | 30–90 days after verification |
| Payment metadata | current year + 1, or follow school bursar practice (school financial records may have longer statutory periods; unverified) |
| Loan history | until the student leaves the orchestra + 1 year, then anonymise |
| Login/session records | 90 days |
| Breach register | 2 years or more |
| Inactive member accounts | disable at graduation, delete or anonymise within 12 months |

**Encryption at rest.** Oracle's cloud databases encrypt storage by default (TDE in Autonomous Database), but it was not verified for oracleapex.com. Column-level encryption is worth adding only for IC numbers, if they are kept at all.

### Gaps
- No JPDP guidance specific to MyKad numbers or ID copies was found.
- No KPM or school-finance rule on how long *school club* payment records must be kept was found. Government financial records may fall under Treasury instructions or the National Archives Act; not researched.
- Whether oracleapex.com encrypts data at rest was not confirmed.

---

## Q5. Oracle APEX/ORDS on the free oracleapex.com service: terms, limits, backups, APEX_MAIL, unused ORDS security features. Is OCI Always Free Autonomous Database a better home?

### Takeaway
**This is the most serious finding.** Oracle's own service page says the free evaluation service (apex.oracle.com, now **oracleapex.com** since 17 August 2025) is for demonstration only. Its terms rule out:
- "running of production applications"
- "storing of production or sensitive data"

It also has **no backups or recovery**, and inactive workspaces can be purged. STSO currently breaks these terms.

The realistic free alternative is the **OCI Always Free APEX Service / Always Free Autonomous Database**:
- it does *not* prohibit production;
- it is limited to about 20 GB and roughly 30 sessions;
- it auto-stops after 7 days without connections;
- it has no manual or long-term DB backups, so self-managed exports are still needed.

The fully supported option is a paid OCI APEX Service.

### Cited Findings

**Free evaluation service (oracleapex.com) [POLICY: Oracle terms]**
- "Oracle provides the apex.oracle.com service for demonstration purposes only." The listed limitations are:
  - "No customization of APEX Instance settings."
  - "No running of production applications."
  - "No storing of production or sensitive data."
  - "No scheduler job frequency below 10 minutes."

  Source: [apex.oracle.com Service Information](https://apex.oracle.com/en/learn/getting-started/apex-oracle-com/).
- Oracle does not back up workspaces or provide recovery for the free service. The service moved to oracleapex.com on 17 August 2025; existing workspaces carried over, and social sign-in or integrations referencing apex.oracle.com need updating — [apex.oracle.com Service Information](https://apex.oracle.com/en/learn/getting-started/apex-oracle-com/); [Free APEX Evaluation Service](https://apex-ext-lb.oracle.com/en/learn/getting-started/apex-oracle-com).
- Free hosted workspaces are for evaluation and learning, and unused workspaces may be purged after about 60 days of inactivity (search summary of Oracle's getting-started page) — [Oracle APEX Getting Started](https://www.oracle.com/apex/getting-started/).
- A 2018 Oracle Application Express Service Agreement also limited use to non-production purposes. It is dated; check whether it is current — [Oracle APEX Service Agreement 2018](https://academy.oracle.com/pages/legal/apex_service_agreement/Oracle_APEX_Service_Agreement_21May2018.pdf).

**OCI Always Free APEX Service / Autonomous Database [POLICY: Oracle docs]**
- Limits:
  - about 20 GB storage per database, with no scaling;
  - the HTTP interface is rate-limited to restrict the number of simultaneous users;
  - a maximum of about 30 simultaneous database sessions.

  Sources: [Always Free APEX Service](https://docs.oracle.com/en/cloud/paas/apex/gsadd/always-free-apex-service.html); [Always Free Autonomous AI Database](https://docs.oracle.com/iaas/autonomous-database-shared/doc/autonomous-always-free.html).
- Inactivity: a persistently inactive database is stopped after **7 days**, and data is kept. For APEX, a successful HTTPS connection resets the counter. A database stopped for **90 days** cumulative may be reclaimed and deleted (an older doc says 3 consecutive months). After a stop, wait about 5 minutes after restart before APEX or ORDS respond — [Always Free Autonomous AI Database](https://docs.oracle.com/iaas/autonomous-database-shared/doc/autonomous-always-free.html).
- Forum users report stops despite regular use. This is anecdotal — [Oracle Forums](https://forums.oracle.com/ords/apexds/post/always-free-autonomous-database-automatically-stopped-every-3952).
- Backups: Always Free databases "do not support long-term backups or manual backups" to Object Storage, and full-database restore is not supported on the APEX Service. The Always Free APEX Service *does* let you back up applications within a workspace — [Always Free Autonomous AI Database](https://docs.oracle.com/iaas/autonomous-database-shared/doc/autonomous-always-free.html); [ADB Backup and Restore Notes](https://docs.oracle.com/iaas/autonomous-database-serverless/doc/backup-restore-notes.html).
- Intended use: Oracle describes Always Free as suited to "small-scale applications, development, testing, or learning". Search found no explicit production ban for Always Free. Oracle *does* say the separate "Autonomous Database for Developers" product is not recommended for production and has no SLA — [Always Free docs](https://docs.oracle.com/en-us/iaas/Content/GSG/Concepts/alwaysfree.htm); [Autonomous Database for Developers](https://docs.oracle.com/en-us/iaas/autonomous-database-serverless/doc/autonomous-database-for-developers.html).
- Third-party hosting guides likewise say Always Free can carry small production use while apex.oracle.com/oracleapex.com cannot. These are secondary sources — [APEX HostMate (2026)](https://apexhostmate.com/blog/oracle-apex-hosting-options).
- Compute is described as up to 2 ECPU (shared) in one Oracle blog and 1 OCPU in an older one — [Oracle APEX blog](https://blogs.oracle.com/apex/getting-started-with-oracle-cloud-free-tier-always-free-services-including-oracle-autonomous-database).

**APEX_MAIL [POLICY: Oracle docs]**
- On Autonomous Database, APEX mail needs a configured provider; the documented provider is **OCI Email Delivery**. The default limit is 5,000 emails per workspace per 24 hours — [Send Email from Oracle APEX (ADB)](https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/adbsb/apex-send-email.html).
- No source confirmed that APEX_MAIL works on the free evaluation service at oracleapex.com.

**ORDS security features STSO is not using [BEST PRACTICE: Oracle docs]**
- **Roles and privileges:** create an ORDS role and a *privilege* that protects module or URI patterns. Unauthenticated calls then get 401.
- **OAuth2 clients:** register an OAuth2 client (client_credentials or authorization-code grant) bound to that privilege. Use the **ORDS_SECURITY** package; the older OAUTH and OAUTH_ADMIN packages are deprecated.

Sources: [SQL Developer Web: Securing RESTful Services](https://docs.oracle.com/en/database/oracle/sql-developer-web/25.1/sdweb/securing-restful-services.html); [ORDS_SECURITY package reference](https://docs.oracle.com/en/database/oracle/oracle-rest-data-services/25.2/orddg/ords_security-pl-sql-package-reference.html); [APEX 26.1: Securing APIs with RBAC](https://docs.oracle.com/en/database/oracle/apex/26.1/apxdc/securing-apis-role-based-access-control.html); [Oracle Integration: connect to ORDS with fixed credentials](https://docs.oracle.com/en/cloud/paas/integration-cloud/visual-developer/connect-ords-apis-using-fixed-credentials.html).

**Export and backup tooling [BEST PRACTICE: Oracle docs]**
- SQLcl `apex export -applicationid <id> [-expSupportingObjects Y]`.
- `-expWorkspace` exports a whole workspace.
- `-split` writes per-component files for version control.
- The older APEXExport utility is deprecated in favour of SQLcl.

Sources: [APEX: Exporting and Importing Using SQLcl](https://docs.oracle.com/en/database/oracle/apex/23.1/aeadm/exporting-and-importing-using-sqlcl.html); [Exporting a Workspace](https://docs.oracle.com/en/database/oracle/apex/22.1/aeadm/exporting-a-workspace.html); [APEX Lifecycle Management paper](https://www.oracle.com/a/tech/docs/apex-lifecycle-management-v3.pdf); [OraOpenSource/apexbackup](https://github.com/oraopensource/apexbackup) (unmaintained in favour of SQLcl).

### Inferences

**1. Move off oracleapex.com before the next intake.** The terms violation is the biggest risk in the whole system. It is a compliance problem, and an availability problem too: no backups, and a possible purge.

Options, in order of cost:
- **(a) OCI Always Free APEX Service or Always Free ADB.** Free. The data region can be chosen; Singapore is likely, but this was not verified. Production is not prohibited. Accept the 7-day auto-stop, which is reset by HTTPS use, so an uptime monitor pinging an ORDS endpoint every 5 minutes keeps it awake.
- **(b) Paid OCI APEX Service.** Has an SLA and backups.
- **(c) A school or KPM-provided platform.** Ask whether one exists.

Moving to OCI also brings OCI Email Delivery, which makes APEX_MAIL usable for password-reset or overdue emails.

**2. Backups.** On any free tier, take a **nightly logical backup** of the *data*, not just the app:
- export the schema tables, for example via SQLcl `unload`/`export`, a Data Pump export where allowed, or an ORDS-protected admin "dump as JSON" endpoint;
- also run `apex export -expWorkspace`.

Store backups encrypted, for example with `age`/GPG, in a **private** location (a private GitHub repo with encrypted artifacts, or the school's Google Drive). **Never** keep plaintext student data in the public repo.

**3. Restore drills.** Once a term, restore the latest backup into a scratch schema or workspace and run `sql/07_tests.sql` and `sql/14_login_tests.sql` against it.

**4. ORDS hardening.**
- Protect every teacher or committee-only module with an ORDS privilege.
- Leave only login, public instrument list and the student self-service endpoints anonymous, with the session-token check that already exists.
- Make sure no AutoREST-enabled tables or views expose raw tables. Run a review query on `user_ords_enabled_objects`.

### Gaps
- The full current text of the oracleapex.com terms or service agreement (as opposed to the service information page) was not read. The 60-day purge figure comes from a search summary.
- Whether APEX_MAIL or outbound UTL_HTTP work on oracleapex.com is unconfirmed.
- No ORDS built-in rate-limiting feature was found in sources. ORDS on ADB has its own pool limits, but STSO would need a gateway (for example Vercel middleware or Cloudflare) for per-IP throttling.
- OCI Always Free regional availability (Singapore or Malaysia) and data-residency implications under the PDPA cross-border rules were not confirmed.
- No explicit Oracle statement was found that *permits* production use on Always Free, only the absence of a ban and "small-scale applications" wording.

---

## Q6. Operational best practice for a small system: backups and restore drills, uptime monitoring, error tracking, audit logs, CI, test/live separation, incident response, Vercel security headers, dependency and secret hygiene

### Takeaway
Everything needed fits in free tiers:
- GitHub Actions for CI and nightly backups
- UptimeRobot for uptime and keep-alive
- Sentry's Developer plan, or a small in-database error log, for front-end errors
- `vercel.json` headers for CSP and the other security headers
- an in-database audit log table

The missing pieces are documents and habits, not money:
- a one-page incident plan
- a data map
- a test workspace separate from live
- a termly restore drill

### Cited Findings

**Vercel security headers [BEST PRACTICE: vendor docs]**
- **HSTS:** `*.vercel.app` responses carry `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` by default, and the domain is HSTS-preloaded. Custom domains also get HSTS. You can override it in the project headers config — [Vercel: Encryption](https://vercel.com/docs/cdn-security/encryption); [Vercel: Security headers](https://vercel.com/docs/cdn-security/security-headers).
- **CSP:** you set it yourself. Vercel recommends starting with `Content-Security-Policy-Report-Only` to watch for violations before enforcing — [Vercel: Content Security Policy guide](https://vercel.com/guides/content-security-policy).
- **Repository fact:** the repo has **no `vercel.json`** and no CSP meta tag (checked `web/`). It loads Google Fonts from fonts.googleapis.com and fonts.gstatic.com, and calls oracleapex.com.

**ASVS 5.0 header and config requirements [BEST PRACTICE]**
- **3.4.1 (L1):** HSTS with max-age of at least 31,536,000.
- **3.4.3 (L2):** CSP with at minimum `object-src 'none'`, `base-uri 'none'`, and an allowlist or nonces/hashes.
- **3.4.6 (L2):** `frame-ancestors`; X-Frame-Options is obsolete.
- **3.4.4 (L2):** `X-Content-Type-Options: nosniff`.
- **3.4.5 (L2):** Referrer-Policy.
- **3.4.2 (L1):** a CORS allowlist.

Source: [ASVS 5.0 V3](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md).

- **13.4.1 (L1):** no `.git` in deployments.
- **13.4.2 (L2):** debug off in production.
- **13.3.1:** keep secrets out of source code and in a secrets manager.

Source: [ASVS 5.0 V13](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md).

- **15.2.1 (L1):** components must be within documented update time frames — [ASVS 5.0 V15](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x24-V15-Secure-Coding-and-Architecture.md).

**Audit logging [BEST PRACTICE; PDP Security Standard expects a "record of access"]**
- **16.3.1 (L2):** log all authentication operations, successful and failed.
- **16.3.2:** log failed authorisation.
- **16.2.1:** each entry records when, where, who and what.
- **16.2.2:** use UTC, or include the offset.
- **16.2.5:** never log credentials or payment details; mask tokens.
- **16.1.1:** keep a log inventory with retention.
- **16.4.3:** ideally ship logs to a separate system.

Sources: [ASVS 5.0 V16](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x25-V16-Security-Logging-and-Error-Handling.md); [Azmi & Associates on the PDP Security Standard](https://www.azmilaw.com/insights/six-6-things-your-business-need-to-know-on-personal-data-protection-in-malaysia/).

**Free tooling [vendor pricing; verify before relying]**
- **UptimeRobot Free:** 50 monitors, 5-minute checks, 1 status page. One secondary source says free-plan terms since December 2024 limit it to personal or non-commercial use — [UptimeRobot pricing](https://uptimerobot.com/pricing.md); [DEV Community](https://dev.to/r0tten0x/uptimerobot-free-plan-in-2026-the-limits-thatll-actually-bite-you-445g).
- **Sentry Developer (free):** 1 user, about 5,000 errors per month. Retention is reported as 30 days by one source and 14 days by another — [Sentry pricing](https://sentry.io/pricing/); [Sentry docs: pricing](https://docs.sentry.io/pricing).
- **GitHub Actions:** standard GitHub-hosted runners are free in public repositories. Private repos on GitHub Free get about 2,000 minutes a month; one secondary source says this changed to a dollar allowance in late 2026 — [GitHub Docs: Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions); [DEV Community](https://dev.to/kalemi/how-github-actions-pricing-works-m0o).

**Incident response [LAW, if the PDPA applies]**
- Breach notification runs on a 72-hour clock, data subjects are notified on significant harm, and the breach register is kept for 2 years (see Q1).
- **[POLICY]** KPM's cyber-security policy makes third parties accountable for the security of assets they use (see Q2).

### Inferences

**Minimum viable ops kit** (roughly a day of work, RM0):

1. **`web/vercel.json` with headers.** Start in Report-Only mode for a week, then enforce. Use `connect-src` for the ORDS host. Self-hosting fonts removes the googleapis and gstatic entries.

   | Header | Value |
   |---|---|
   | `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src https://oracleapex.com; form-action 'self' https://oracleapex.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'` |
   | `X-Content-Type-Options` | `nosniff` |
   | `Referrer-Policy` | `strict-origin-when-cross-origin` or `no-referrer` |
   | `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
   | `Cache-Control` | `no-store` on any HTML that shows personal data |

   HSTS is already applied by Vercel.

2. **Uptime and keep-alive.** UptimeRobot monitors:
   - the Vercel homepage;
   - one cheap read-only ORDS health endpoint (for example `GET api/health` returning `ok` and the DB time).

   Send alerts to the teacher-in-charge and a committee member. If STSO moves to OCI Always Free, this ping also prevents the 7-day auto-stop. Check UptimeRobot's non-commercial clause; a school club is likely fine, but alternatives exist.

3. **Error tracking.** Either:
   - Sentry's browser SDK on the static site (add its domain to CSP `connect-src`, and scrub personal data with `beforeSend`); or
   - simpler, a `client_error_log` table fed by a `window.onerror` POST to ORDS, rate-limited and with no personal data.

   On the PL/SQL side, log exceptions in API handlers to an `app_error_log` table with a correlation ID returned to the user ("error ref ABC123").

4. **Audit log table.** `audit_event(id, at_utc, actor_type [student/teacher/committee/system], actor_id, action, target_type, target_id, ip_hash, detail_json)`. Write to it from:
   - login success and failure, lockouts, unlocks;
   - temporary password issue;
   - password change;
   - session revoke;
   - loan create, approve, return;
   - payment verify or reject;
   - IC number reveal;
   - member deactivate;
   - data export.

   Keep it for 1 year, and never store passwords, tokens or images in it. A teacher-facing APEX report over this table gives the "record of access" the PDP Security Standard expects.

5. **CI in GitHub Actions** (free if the repo is public; make sure no data or secrets are in it):
   - a static check job: HTML validation, eslint on `web/js`, and a secret scan with GitHub secret scanning or gitleaks;
   - optionally, a job that runs SQLcl against a **test** workspace to deploy `sql/*.sql` and run `07_tests.sql` and `14_login_tests.sql`;
   - Dependabot or `npm audit`, if any npm dependencies are added later.

6. **Test vs live separation.** Use two workspaces or schemas, `STSO_TEST` and `STSO_LIVE`, and two Vercel environments (Preview → test API, Production → live API), chosen by an environment variable or build-time config. Seed test from `04_sample_data.sql` with fake ICs. **Never** copy live personal data into test.

7. **Nightly encrypted backup** via a GitHub Actions cron, or a teacher-run script if credentials cannot be stored safely (see Q5). Do a termly **restore drill** with a written checklist and record the date of the last successful restore.

8. **Secrets.**
   - Keep database and REST credentials only in GitHub Actions secrets or Vercel environment variables, never in `web/` (which is public).
   - Rotate teacher APEX passwords when staff change.
   - Enable 2FA on GitHub, Vercel and the Oracle accounts used by teachers.
   - Limit who has admin on each.

9. **One-page incident plan** (Malay and English). Cover:
   - who decides (the teacher-in-charge, then the Pengetua or PK HEM);
   - first steps: revoke all sessions (a "panic button" `DELETE FROM member_session`), rotate credentials, take a snapshot or export;
   - a 72-hour assessment against the PDPA "significant harm" test;
   - who notifies parents, and with what template;
   - the JPDP notification route if the school decides the PDPA applies;
   - recording the event in the breach register.

   Run a 30-minute tabletop exercise once a year.

10. **Data map / ROPA-lite.** A single table listing each data field, purpose, who can see it, where it is stored (Oracle region, Vercel), and retention. It underpins the privacy notice, any DPIA if regulations later require one, and Q4's retention jobs.

### Gaps
- UptimeRobot's non-commercial-use restriction and Sentry's current retention were not confirmed on vendor pages.
- Whether oracleapex.com permits SQLcl or JDBC connections from outside (needed for CI and backups via SQLcl) was not confirmed. The free service may allow only browser-based SQL Workshop and REST, in which case backups would go through an ORDS export endpoint or a manual APEX "Data Export".
- No source was found on Vercel's built-in per-IP rate limiting for free (Hobby) projects; WAF rate limiting may be paid-only.

---

## Q7. Prioritised action list: what STSO must do legally, what it should do as best practice, sized for a school club

### Takeaway
1. **Do now:**
   - get off the free evaluation hosting, or at least stop storing sensitive data there (Oracle terms);
   - start backups;
   - publish a bilingual privacy notice and collect parental consent;
   - stop requiring full IC numbers;
   - purge receipt images after verification.
2. **Do next:** raise PBKDF2 rounds and password length, add a blocklist, set Vercel CSP headers, add an audit log, set up uptime monitoring.
3. **Do later:** CI, test/live separation, a DELIMa SSO pilot, passkeys.

### Cited Findings
- Oracle's free service bans production applications and sensitive data, and has no backups — [apex.oracle.com Service Information](https://apex.oracle.com/en/learn/getting-started/apex-oracle-com/).
- PDPA notice in Malay and English (s 7) — [lawplayer s 7](https://lawplayer.com/my/article/act-709/s-7).
- Parental consent for under-18s (Reg 3(3)) — [Linklaters](https://www.linklaters.com/insights/data-protected/data-protected---malaysia).
- Google places the consent duty on the school for under-18 third-party app use — [Google Admin Help](https://support.google.com/a/answer/13288950).
- 72-hour breach notice and 2-year register — [Chambers](https://chambers.com/articles/data-breach-the-first-72-hours); [CMS](https://cms.law/en/sgp/legal-updates/new-guidelines-on-mandatory-breach-notifications-under-malaysia-s-personal-data-protection-act-2010).
- Retention and security standards — [JPDP PDP Standard 2015](https://www.pdp.gov.my/ppdpv1/en/personal-data-protection-standard-2015/).
- PBKDF2-SHA256 at 600,000 iterations — [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html); [ASVS Appendix C](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x92-Appendix-C_Cryptography.md).
- 15-character single-factor minimum and blocklist — [NIST 800-63B-4 §3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/).
- CSP and other headers — [ASVS 5.0 V3](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md); [Vercel CSP guide](https://vercel.com/guides/content-security-policy).

### Inferences

**Must do.** Labels: [POLICY] means binding now. [LAW?] means binding if the PDPA applies; treat it as binding.

| # | Action | Basis | Effort |
|---|---|---|---|
| 1 | Get written approval from the school administration for the system and its data, and name the teacher-in-charge as data contact | KPM policy (Q2); good governance | 1 meeting |
| 2 | Move live data off oracleapex.com, to OCI Always Free APEX or a paid service. Until then, minimise what is stored (IC numbers, receipts) | [POLICY] Oracle terms | 1–3 days |
| 3 | Bilingual (BM and English) privacy notice; parent consent record with notice version and date | [LAW?] s 7, Reg 3(3); [POLICY] Google under-18 consent if SSO is used | 1 day |
| 4 | Retention schedule plus automated purge (receipts, stale accounts, logs) | [LAW?] Retention Principle and Standard | 0.5–1 day |
| 5 | Backups: nightly export plus termly restore test | [LAW?] PDP Security Standard ("backup/recovery system"); Oracle gives none | 1 day |
| 6 | Incident plan plus breach register (72 h; keep 2 years) | [LAW?] DBN Guideline | 0.5 day |
| 7 | Data subject access and correction: "My data" page or export, and a correction request path | [LAW?] Access, Integrity, portability | 1 day |

**Should do (best practice):**

| # | Action | Basis | Effort |
|---|---|---|---|
| 8 | PBKDF2 rounds to 100,000 or more (target 600,000) after benchmarking; consider a pepper | OWASP, ASVS 11.4.2, NIST §3.1.1.2 | 1–2 hours |
| 9 | Minimum password 12–15 characters, top-3,000 blocklist, allow paste, show-password toggle | NIST §3.1.1.2, ASVS 6.2.1/6.2.4 | 2–4 hours |
| 10 | Temporary password expiry from 14 days to 3–7 days | ASVS 6.4.1 | 5 minutes |
| 11 | Session idle timeout; "sign out everywhere"; teacher can revoke; revoke on deactivate | ASVS 7.3.1, 7.4.2–7.4.5, 7.5.2 | 0.5 day |
| 12 | `vercel.json` with CSP, nosniff, Referrer-Policy, Permissions-Policy, frame-ancestors; self-host fonts | ASVS V3; Vercel docs | 2–3 hours |
| 13 | Mask IC numbers in all views; never return them via the student API; logged "reveal" for teachers | ASVS 14.2.6 | 0.5 day |
| 14 | Audit log table and teacher report | ASVS V16; PDP "record of access" | 0.5–1 day |
| 15 | UptimeRobot for site and ORDS health; Sentry or an in-DB client error log | Ops norm | 1–2 hours |
| 16 | ORDS privileges on all non-public modules; review AutoREST exposure | Oracle ORDS docs | 2–4 hours |
| 17 | Document the lockout design (anti-malicious-lockout reasoning) and session timeouts | ASVS 6.1.1, 7.1.1 | 1 hour |

**Later or optional:**

| # | Action | Notes |
|---|---|---|
| 18 | GitHub Actions CI (lint, secret scan, SQL tests on a test workspace) | Free on a public repo |
| 19 | Separate test and live workspaces plus Vercel Preview/Production environments | — |
| 20 | DELIMa Google SSO pilot | Only if the KPM tenant allows it; verify the `hd` claim server-side |
| 21 | Passkeys as an optional method for students with personal phones | — |
| 22 | Email notifications (APEX_MAIL via OCI Email Delivery) for overdue loans or password resets | Only after the move to OCI |

### Gaps
- All "[LAW?]" items depend on the unresolved question of whether the PDPA binds a government school club (Q1). A short query to JPDP (pdp.gov.my) or the State Education Department (JPN) legal or ICT unit would settle it.
- The effort estimates are the researcher's judgement, not sourced.
