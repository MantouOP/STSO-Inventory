# Malaysian school technology and payment context for a school orchestra instrument loan system (SMJK, Ipoh, Perak; as of Dec 2026)

> **Method note for the report writer.** This session's network policy blocked direct page fetches for most hosts: toyyibpay.com, support.google.com, muftiwp.gov.my and jknkedah.moh.gov.my all failed with ENOTFOUND. So nearly every finding below comes from search-engine extracts of the cited pages, not from reading the pages in full.
>
> - Treat exact fee numbers and form layouts as "reported by the cited page via search extract".
> - **(unverified)** marks single-source, third-party or anecdotal items.
> - ecentral.my is a third-party Malaysian explainer site, not an official KPM site.
> - HitPay is a competitor of the gateways it compares, so treat its figures as vendor-sourced.

---

## 1. DELIMa accounts: format, issuance, reliability, and "Sign in with Google"

### Takeaway
Every student has a school-issued DELIMa Google account, reportedly in the format `m-xxxxxxxx@moe-dl.edu.my`.

- **Account control:** the class teacher or the school ICT coordinator (GPICT) issues the account and resets its password. Students reportedly cannot reset it themselves.
- **Active use is low:** about 27% of students actively used DELIMa in mid-2024.
- **Google sign-in is not safe to rely on:** all Form 1–5 students are under 18. Google blocks under-18 users from unconfigured third-party apps unless the central DELIMa (KPM) admin allows them. A single school cannot change that setting.
- **Recommendation:** keep teacher-issued passwords as the login method. Use the DELIMa address as the username or identifier.

### Cited Findings
- **Launch:** MOE launched DELIMa (Digital Educational Learning Initiative Malaysia) in June 2020 as a national platform with Google, Microsoft and Apple taking part. — [Microsoft News MY, 15 Jun 2020](https://news.microsoft.com/en-my/2020/06/15/ministry-of-education-launches-new-digital-learning-platform-with-participation-from-google-microsoft-and-apple/); [NST, Jun 2020](https://nst.com.my/lifestyle/bots/2020/06/600934/tech-moe-launches-delima)
- **Student ID format:** a school-hosted page gives it as "ID DELIMa mempunyai format m-xxxxxxxx@moe-dl.edu.my". The meaning of the "xxxxxxxx" part is not explained. **(unverified; school-hosted Google Site, not an official KPM spec)** — [PSS Putra Digital e-NILAM page (sites.google.com/moe-dl.edu.my)](https://sites.google.com/moe-dl.edu.my/pss-putra-digital/e-nilam)
- **Issuance:** the account is issued by the school, not self-registered: "ID DELIMa ini diberi terus oleh guru kelas atau pentadbir ICT di sekolah". Students without an ID are told to see their class teacher. **(third-party)** — [ecentral.my – ID DELIMa](https://ecentral.my/id-delima/); [ecentral.my – Email DELIMa](https://ecentral.my/email-delima-2-0/)
- **Password resets (DELIMa 3.0):** students reportedly cannot change or reset their own password. A student who forgets it must tell the class teacher or the school ICT teacher (GPICT), who resets it through the school admin system. **(third-party)** — [ecentral.my – DELIMa 3.0](https://ecentral.my/delima-3-0/)
- **Portal addresses:** DELIMa 2.0 is at d2.delima.edu.my and DELIMa 3.0 at d3.delima.edu.my. **(third-party)** — [ecentral.my – DELIMa 2.0](https://ecentral.my/delima-2-0-kpm/)
- **Active use:**
  - 1,301,593 pupils, about 27% of students (another report says 26%), had actively used DELIMa as of 10 July 2024, along with 401,619 teachers. — [Sinar Harian](https://www.sinarharian.com.my/article/675665/berita/nasional/lebih-13-juta-murid-akses-delima-setakat-10-julai-lepas---kpm)
  - An earlier NST report put total users at 5.3 million. — [NST, Nov 2023](https://www.nst.com.my/amp/news/nation/2023/11/983571/education-ministry-53-million-users-accessed-delima)
- **Google's under-18 rule:** in Google Workspace for Education, users designated as under 18 are blocked by default from unconfigured third-party apps and see a "request access" message.
  - Admins can configure each app as Trusted, Limited, Specific Google data or Blocked.
  - Admins can let under-18 users use apps that need only basic sign-in information without configuring each one.
  - "Your organization is responsible for obtaining parental consent, if required by applicable law."
  - Sources: [Google Admin Help 13288950](https://support.google.com/a/answer/13288950?hl=en); announced in [Google Workspace Updates, Aug 2023](https://workspaceupdates.googleblog.com/2023/08/third-party-app-access-enhancements-for-google-workspace-edu.html); Marketplace apps: [Google Admin Help 13437370](https://support.google.com/a/answer/13437370?hl=en-HK)
- **Restricting sign-in to one domain:**
  - The `hd` request parameter is only a hint about which accounts Google lists. Servers must check the `hd` claim inside the verified ID token.
  - Google says you "can't rely on the domain of the email claim"; use the `hd` claim instead. If the claim is missing, the account is not in a Google hosted domain.
  - Sources: [Google OpenID Connect reference](https://developers.google.com/identity/openid-connect/reference?hl=en); [Verify the Google ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token); a community thread on why the request parameter is insufficient: [Keycloak users group](https://groups.google.com/g/keycloak-user/c/t6fv_XcGwZc)
- **DELIMa 3.0 features:** DELIMa 3.0 reportedly integrates 16 AI apps and a "DETa" AI chatbot. **(Bernama, July 2026, via search extract; page not opened)** — [Bernama](https://bernama.com/en/news.php?id=2584910)

### Inferences
- **Google sign-in is risky for this app.** All STSO users are aged 13–17. If KPM has applied Google's under-18 designation to DELIMa student accounts, "Sign in with Google" will be blocked unless KPM's central admin has:
  - allowed basic-sign-in apps for under-18 users, or
  - configured this specific app.

  A teacher at one school almost certainly cannot change KPM's central settings. The current design avoids this dependency: a teacher-registered @moe-dl.edu.my email plus a temporary password.
- **If Google sign-in is added later,** make it optional, keep the password login as a fallback, and verify the `hd` claim on the server (`hd == "moe-dl.edu.my"`), not just the email suffix.
- **Teacher-led resets match existing habits.** Students are already used to "ask the teacher to reset my password" because of DELIMa itself. A one-click "reset to new temporary password" for teachers fits that mental model.
- **The email is a good identifier but may be hard to recall.** It is unique and school-issued. However, only about a quarter of students actively used DELIMa in 2024, so many may not know their address by heart.
  - Show the expected format (`m-xxxxxxxx@moe-dl.edu.my`) as placeholder text.
  - Consider accepting only the part before the @ and adding the domain automatically.
- **The ID number might be personal data.** If the digits in the address encode a student identity number, which is not verified, the email should not appear on public pages or in group-visible lists.

### Gaps
- **No official KPM definition of the ID format,** including what the digits after "m-" are and whether teachers use a "g-" prefix. Only third-party and school-hosted pages were found.
- **No public information on KPM's Google Admin settings,** such as whether DELIMa student accounts carry the under-18 designation or whether basic-sign-in apps are allowed. This can only be settled by testing with a real student account or asking the school GPICT or the JPN Perak ICT unit.
- **No MOE circular (Surat Pekeliling) found on third-party apps using DELIMa sign-in** or student data.
- **No source found on whether DELIMa accounts are created at the start of Form 1** (a new school means a transfer between schools), or whether accounts are deleted after a student leaves school or after SPM.
- **Microsoft 365 for students:** the specifics, such as the UPN format and whether students use it, were not researched in depth.
- **Fetch failure:** support.google.com could not be fetched; the Admin Help content comes from search extracts.

---

## 2. School payments in Malaysia: how fees are collected, gateways, automatic confirmation, fees for RM10, and DuitNow QR merchant options

### Takeaway
Automatic payment confirmation is technically easy with Malaysian gateways: toyyibPay and Billplz both POST a server callback per bill, and Billplz signs it with HMAC-SHA256.

- **Cost:** the per-transaction minimum is about RM1–RM1.35. That is roughly 10–13% of an RM10 rental unless the fee is charged to the payer.
- **Free option:** a bank-issued static DuitNow QR (e.g. Maybank QRPayBiz) costs nothing for small merchants for now and pushes a notification to the teacher's phone. It has no API.
- **Fee changes:** bank and e-wallet merchant fees on QR payments are starting to change in late 2026 and 2027.
- **School accounting rules still apply:** school money is governed by the Kumpulan Wang Sekolah accounting procedure and official student receipts (RM01). Automating payment does not remove the need for the bursar's receipt process.

### Cited Findings
**Gateways and callbacks**
- **toyyibPay callbacks:** bills are created with a `billCallbackUrl` (server callback) alongside a return URL and a `billExternalReferenceNo` field for your own reference. — [Omnipay toyyibPay package (Packagist)](https://packagist.org/packages/sitehandy/omnipay-toyyibpay)
- **toyyibPay fees** **(third-party, not confirmed on toyyibpay.com/pricing)**:
  - RM1 per FPX transaction on the Standard Plan, with no setup or annual fee. — [CartDNA toyyibPay merchant guide](https://cartdna.com/en/resources/blog/toyyibpay-payment-gateway-in-malaysia-full-merchant-guide-for-online-and-offline-payments)
  - DuitNow QR "admin fee" of RM1 or 1%, whichever is higher. The merchant can choose whether the fee is charged to the customer. — [toyyibPay for WooCommerce plugin page](https://srd.wordpress.org/plugins/toyyibpay-for-woocommerce/)
  - toyyibPay's merchant terms define "fees" to include transaction fees, withdrawal fees and other charges. — [toyyibPay Merchant T&C (PDF)](https://toyyibpay.com/pdf/toyyibPay-Merchant-Terms-and-Conditions.pdf)
- **Billplz pricing:** pay-as-you-go, with a free Basic plan and a Standard plan at RM999 a year. FPX is a flat RM1.25 per payment on Basic plus 8% SST, or about RM0.75 on Standard. DuitNow QR pricing on Billplz is unclear: one comparison says 1.5% on wallets, another says it is not listed. **(competitor HitPay's comparison; official page not retrieved)** — [HitPay – Billplz pricing comparison](https://hitpayapp.com/my/blog/billplz-pricing-comparison); [Billplz pricing guide (Vercel-hosted help mirror)](https://support-billplz-prod.vercel.app/guide/understanding-billplz-pricing)
- **Billplz callbacks:**
  - `callback_url` and `redirect_url` are set per bill in the Create Bill API call.
  - Billplz POSTs to `callback_url` and retries if your server doesn't respond.
  - With X Signature enabled, both callback and redirect payloads carry an `x_signature`. It is computed with HMAC-SHA256 over the parameters, sorted ascending and joined with pipes.
  - The redirect is for display only, not the source of truth for payment status.
  - Sources: [Billplz – Webhook and callback setup](https://support-billplz-prod.vercel.app/guide/webhook-and-callback-setup); [Billplz – Enable X Signature](https://support-billplz-prod.vercel.app/guide/enable-x-signature-key-verification)
- **SenangPay:** FPX is reportedly RM1 or 1.5%, whichever is higher, with a setup or annual fee from RM199. On an RM100 FPX sale, senangPay charges RM1.50 and Billplz Basic RM1.25. **(third-party)** — [Jumix Design comparison 2026](https://jumixdesign.com/payment-gateway-malaysia-comparison-2026/); [TransFi comparison](https://www.transfi.com/id/blog/senangpay-ipay88-and-billplz-compared-fees-features-and-which-to-choose)
- **HitPay's own rates (vendor's own figures; its pages conflict):** DuitNow 1.2%, FPX 1.8% + RM0.40, no monthly fee. Another HitPay page lists DuitNow at 2.3% online. — [HitPay – Payment processing fees Malaysia 2026](https://hitpayapp.com/my/blog/payment-processing-fees-malaysia-2026)

**DuitNow QR merchant options (bank-issued)**
- **Maybank QRPayBiz:** a free merchant app for DuitNow QR that sends a push notification after a buyer pays. Maybank also offers a free merchant kit and a paid "Soundbox" that announces each successful payment by voice. — [Maybank QRPayBiz merchant FAQ (PDF)](https://www.maybank2u.com.my/iwov-resources/pdf/personal/digital_banking/faq-qrpaybiz-merchant.pdf); [Maybank QRPay product page](https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/services/digital_banking/maybank_qrpay.page)
- **QRPayBiz sign-up** is reportedly possible with just a MyKad (IC). — [SAYS](https://says.com/my/lifestyle/maybank-qrpaybiz-smes)
- **Who sets the fee:** PayNet says the DuitNow QR merchant fee (MDR) "is subject to the rates set by the merchant acquirer". — [PayNet Knowledgebase – DuitNow QR fees](https://knowledgebase.paynet.my/hc/en-us/articles/49584785490201-Are-There-Any-Fees)
- **2023 waiver for small merchants:** BNM said major banks and non-bank providers, covering about 75% of DuitNow QR businesses, would keep waiving MDR for micro and small businesses, with PayNet funding a reserve to support this. — [BNM – DuitNow QR payments](https://www.bnm.gov.my/-/duitnow-qr-payments); [RinggitPlus, Sep 2023](https://ringgitplus.com/en/blog/personal-finance-news/bnm-banks-to-continue-waiving-duitnow-qr-transaction-fee-for-small-businesses.html)
- **2026 changes** **(competitor HitPay plus a LinkedIn post; bank notices not seen)**:
  - Some banks are revising DuitNow QR MDR. RHB reportedly charges 0.35% on current/savings-account and e-wallet payments and 0.60% on credit-card-funded payments from late October 2026, on RHB's own merchant channels.
  - CIMB reportedly extended 0% MDR on static DuitNow QR for eligible SMEs.
  - Maybank says QRPayBiz merchants pay no fee "until further notice".
  - The Finance Ministry reportedly called a viral "government QR charge from 1 Nov 2026" claim false.
  - Source: [HitPay – QR payment gateway Malaysia comparison](https://hitpayapp.com/ph/blog/qr-payment-gateway-malaysia-comparison)
- **Touch 'n Go eWallet** will charge merchants 0.5% on QR payments from 1 January 2027, with a rebate for small merchants. Customers are not charged. — [Lowyat.NET](https://www.lowyat.net/2026/411374/tng-ewallet-mdr-qr-payments-jan-2027/); [RinggitPlus](https://ringgitplus.com/en/blog/e-wallet/touch-n-go-ewallet-merchants-to-pay-0-5-fee-from-2027-not-customers.html); [SoyaCincau, 11 Dec 2026](https://soyacincau.com/2026/12/11/tng-ewallet-mdr-0-5-pct-time-to-go-back-to-cash/)

**How schools and PIBG collect money today**
- **Official procedure:** MOE's *Tatacara Pengurusan Perakaunan Kumpulan Wang Sekolah* (2012) says the designated officer issues and signs an official student receipt (Resit Rasmi Murid, RM01) for collections and passes the money to the office with a collection form. — [Copy on AnyFlip](https://anyflip.com/kufa/gxvu/basic/51-100)
- **eSPKWS:** schools use the eSPKWS portal (spkws.moe.gov.my) for school accounts, with electronic receipt-number series per fund: KK (government fund), KS (SUWA fund) and KA (boarding fund). Whether club fees fall under SUWA was inferred by the search tool, not confirmed. **(third-party)** — [ecentral.my – eSPKWS](https://ecentral.my/espkws/)
- **PIBG contributions:**
  - KPM sets no national maximum on PIBG contributions; they are set by members' agreement. — [Kosmo, 4 Dec 2025](https://www.kosmo.com.my/2025/12/04/tiada-had-maksimum-sumbangan-pibg-ikut-persetujuan-ahli/)
  - A PIBG cannot raise fees without parents' agreement. — [Utusan, Feb 2025](https://www.utusan.com.my/nasional/2025/02/tidak-boleh-naik-yuran-pibg-tanpa-persetujuan-ibu-bapa/)
  - Commentators distinguish "sumbangan" (voluntary contributions) from charges for activities and services. — [Utusan, May 2026](https://www.utusan.com.my/nasional/2026/05/kutipan-pibg-sebenarnya-yuran-atau-sumbangan/)
- **Sensitivity around unpaid fees:** in April 2026 a state education department probed a school accused of withholding a student's SPM certificate over unpaid PTA fees. — [The Star, 15 Apr 2026](https://www.thestar.com.my/news/nation/2026/04/15/school-under-probe-for-allegedly-withholding-spm-result-for-not-paying-pta-fees); [FMT, 15 Apr 2026](https://www.freemalaysiatoday.com/category/nation/2026/04/15/education-dept-probes-claim-spm-cert-withheld-over-pta-fees)
- **Low-tech practice example:** one primary school's PIBG collects online contributions through a Jotform that shows a Maybank account for bank transfer. — [Jotform – Sumbangan PIBG SK Taman Putra Perdana](https://form.jotform.com/70861486447466)
- **School fee and parent apps found:**
  - "SMA Yuran" (free, for Pahang state religious secondary schools). — [App Store](https://apps.apple.com/us/app/-/id1194010240)
  - "Didik Digital" (attendance, merit/demerit, e-wallet; an App Store review complains of being unable to log in). — [App Store](https://apps.apple.com/my/app/didik-digital/id6443979315)
  - "Skoolcom" (school–parent requests; no fee feature confirmed). — [App Store](https://apps.apple.com/my/app/skoolcom/id6476054820?l=ms)
  - A UKM student project proposed an "iPIBG" app with PIBG payments. It is a proposal, not a product. — [UKM FTSM technical report](https://ftsm.ukm.my/v5/file/research/technicalreport/A188476_TReport.pdf)

### Inferences
- **The real cost of RM1 on an RM10 rental:**
  - toyyibPay DuitNow QR: minimum RM1, i.e. 10%.
  - toyyibPay FPX: RM1.
  - Billplz Basic FPX: RM1.25 + 8% SST ≈ RM1.35, i.e. 13.5%.
  - senangPay: minimum RM1 plus a setup/annual fee.

  Options are to absorb it, pass it on (toyyibPay lets the merchant charge the fee to the payer, so the student pays RM11), or bundle the fee into the RM10/RM20 price. Percentage-only rails such as HitPay's 1.2% DuitNow cost about RM0.12 on RM10, but HitPay's own pages conflict.
- **Who owns the merchant account is a governance question, not a technical one.** A gateway account needs an owner: the school, the PIBG or a teacher. Money for a school co-curricular unit may legally need to flow through school funds with RM01/eSPKWS receipts. Collecting into a teacher's personal QR or account is a common informal practice but an accountability risk. The school bursar (Bendahari) or principal should decide before any gateway is adopted.
- **Lowest-friction improvement without a gateway:** keep the DuitNow QR plus receipt upload, but make each payment easy to match.
  - Generate a unique short reference, e.g. `STSO-1234`, that the student types into the DuitNow "recipient reference" field.
  - Ask for the amount, the payment time and the bank reference number alongside the screenshot.
  - The teacher can then match it against the QRPayBiz or bank app history. That history is the source of truth; a screenshot can be faked.
- **If a gateway is adopted later:** the callback-driven "Paid" status (toyyibPay `billCallbackUrl` or Billplz signed callback) would remove manual checking.
  - Mark a loan paid only from the server callback, never from the browser redirect, as Billplz's own docs warn.
  - Keep manual override for cash payments.
- **Rising QR merchant fees:** with fees rising from late 2026 (RHB) and January 2027 (TNG eWallet), any "free QR" assumption should be re-checked yearly.

### Gaps
- **toyyibPay's official pricing page and API reference could not be fetched** (toyyibpay.com blocked). Its callback payload fields (status, refno, billcode, order_id, hash) and minimum bill amount are therefore unconfirmed.
- **Gateway eligibility unknown:** no information found on whether toyyibPay, Billplz or senangPay accept a government school, a PIBG or a registered society as a merchant without SSM registration, or what documents are required.
- **Not found at all:** "SchoolPay", "eDidik", "Kidzz" or any "Sistem Pengurusan Yuran" product in the search results. iPay88 was not researched.
- **No official source** on whether co-curricular club rental fees must go through Kumpulan Wang Sekolah (SUWA) with RM01 receipts or may be held by the club or PIBG.
- **Bank merchant QR reconciliation:** no detail found on export formats or APIs for QRPayBiz or other bank merchant QR. They appear to offer app notifications and statements only.

---

## 3. Communication: how schools notify students and parents, and what automatic reminders cost

### Takeaway
WhatsApp is the default channel in Malaysian schools and families: about 92% of internet users used it monthly in 2024, and 98% use messaging apps.

- **Teacher burden is real:** the teachers' union (NUTP) has asked KPM for guidelines on after-hours WhatsApp demands.
- **WhatsApp automation costs money:** automated WhatsApp messages through the Business Platform cost about USD0.014 per utility message in Malaysia (2026). The rules on free messages inside the 24-hour window appear to have changed from 1 Nov 2026.
- **Telegram bots are free.**
- **The under-16 rule:** Malaysia has barred under-16s from holding social media accounts since 1 June 2026. Whether messaging apps such as WhatsApp are covered is unsettled. That matters for Form 1–3 students.
- **Most robust zero-cost reminders:** in-app status plus "click-to-WhatsApp" links that teachers send from their own phone, with optional email.

### Cited Findings
- **Messaging app use:** 98.2% of Malaysian internet users use messaging apps such as WhatsApp, Messenger and Telegram (citing the Digital 2026 Malaysia report). — [Sarawak Tribune, Dec 2025](https://www.sarawaktribune.com/?p=536741). About 92% of Malaysian internet users used WhatsApp monthly in 2024. — [Statista (DE) – social network reach in Malaysia](https://de.statista.com/statistik/daten/studie/505966/umfrage/reichweite-von-social-networks-in-malaysia)
- **Teacher burden on WhatsApp:**
  - NUTP has asked KPM for specific guidelines after teachers received non-urgent WhatsApp instructions outside working hours. — [SAYS](https://says.com/my/seismik/guru-sering-diganggu-pihak-sekolah-ppd-di-luar-waktu-bertugas-nutp)
  - Teachers report repetitive questions in school WhatsApp groups and some mute group notifications after school hours. — [SAYS](https://says.com/my/seismik/guru-bukan-babu-ibu-bapa-diminta-hormati-waktu-rehat-tugas-pendidik)
- **KPM guidance on teachers' social media:** SPI Bil. 11/2023 (Garis Panduan Nilai dan Etika Penggunaan Media Sosial KPM). No KPM rule specifically on parent WhatsApp contact was found. — [Sinar Harian](https://www.sinarharian.com.my/article/652620/berita/nasional/tak-salah-guna-media-sosial-tapi-guru-perlu-patuhi-garis-panduan-kpm---fadhlina)
- **Schools announce major decisions by WhatsApp.** For example, a KL school told parents via WhatsApp that Standard 1 pupils would be split into DLP and non-DLP classes. — [FMT, Aug 2023](https://www.freemalaysiatoday.com/category/nation/2023/08/01/parents-in-the-dark-over-kl-schools-sudden-dlp-cuts)
- **WhatsApp Business Platform pricing:**
  - Billing moved to per-message pricing on 1 July 2025, with volume tiers for utility and authentication messages. Rates change only at the start of a quarter. — [Meta – Pricing on the WhatsApp Business Platform](https://developers.facebook.com/docs/whatsapp/pricing)
  - Malaysia rates as of 1 Jan 2026: about USD0.0860 marketing, USD0.0140 utility and USD0.0140 authentication. **(SleekFlow, a Meta partner; not Meta's own card)** — [SleekFlow](https://sleekflow.io/blog/whatsapp-business-price)
  - About RM0.0564 per utility message. — [respond.io](https://respond.io/blog/whatsapp-api-pricing-malaysia)
- **Conflict on free messages inside the 24-hour window:** Meta's page says utility templates sent inside an open customer-service window are free. A Salesforce rate card effective 1 Nov 2026 says utility templates and service messages inside the window "will also be charged". — [Meta pricing](https://developers.facebook.com/docs/whatsapp/pricing); contradicted by [Salesforce WhatsApp rate card, Nov 2026](https://www.salesforce.com/en-us/wp-content/uploads/sites/4/Salesforce-Message-Credits-WhatsApp-Rate-Card-per-message-Nov-2026.pdf)
- **WhatsApp rules on age:**
  - The Business Terms require the business account holder to be at least 18 (or the age of majority). — [WhatsApp Business Terms](https://www.whatsapp.com/legal/business-terms)
  - The Business Messaging Policy requires businesses to gate messages by legal age and comply with applicable age and safety requirements. No explicit ban on messaging minors was found. — [WhatsApp Business Messaging Policy](https://business.whatsapp.com/policy)
- **Malaysia's under-16 social media rule:**
  - Since 1 June 2026, social media platforms with at least 8 million Malaysian users must verify age with MyKad, passport, birth certificate or similar documents, and bar under-16 accounts. This comes under the Online Safety Act 2025 (Child Protection Code and Risk Mitigation Code). — [AP via NY1, 1 Jun 2026](https://ny1.com/nyc/all-boroughs/ap-top-news/2026/06/01/malaysia-enforces-ban-on-social-media-accounts-for-children-younger-than-16); [The Star, 2 Jun 2026](https://www.thestar.com.my/news/nation/2026/06/02/new-online-safety-laws-aimed-at-protecting-youths-are-coming-into-force)
  - Whether private messaging apps such as WhatsApp are covered is reported as not settled. — [SCMP](https://scmp.com/week-asia/lifestyle-culture/article/3355496/malaysia-bars-under-16s-social-media-new-rules-come-force); [ProductNation – WhatsApp teen controls Malaysia 16](https://productnation.co/my/32045/whatsapp-teen-controls-malaysia-16-Z8uP/)
- **Telegram:** bots can message their users at no cost. Limits are about 30 messages per second for broadcasts, about 1 per second per chat and 20 per minute in a group. Paid broadcasts cost 0.1 Telegram Stars per message above the free rate. — [Telegram Bots FAQ](https://core.telegram.org/bots/faq)
- **New KPM parent portal:** KPM launched the "Sekolahku" portal (sekolahku.moe.gov.my) on 3 Nov 2026 with public information on about 10,000 schools (vacancies, programmes, facilities), built with the Digital Ministry and GovTech. It is information-only; registration stays in idMe. — [The Star, 3 Nov 2026](https://www.thestar.com.my/news/nation/2026/11/03/new-sekolahku-portal-to-help-parents-access-school-information); [Berita Harian, Nov 2026](https://www.bharian.com.my/amp/berita/nasional/2026/11/1697631/portal-sekolahku-satukan-maklumat-10000-sekolah-dalam-satu-platform); [Berita RTM](https://berita.rtm.gov.my/nasional/senarai-berita-nasional/senarai-artikel/portal-sekolahku-mudahkan-akses-maklumat-sekolah/)

### Inferences
- **Cheapest reliable option:** reminders that cost nothing and need no API approval: in-app status and badges, plus a teacher-side "Send WhatsApp reminder" button.
  - The button opens `https://wa.me/<number>?text=<prefilled message>` on the teacher's own phone.
  - This fits existing habits and keeps the teacher in control.
  - It needs the student's or parent's phone number, which the system may not store today.
- **WhatsApp Business Platform automation is affordable but has a high setup burden.** At about RM0.06 per utility message, 100 reminders a month costs about RM6.
  - It needs a Meta Business account, a dedicated number, a template approval for each message type and an adult account holder.
  - It is probably over-engineered for one school orchestra.
  - Messages to under-18s must respect Meta's age-gating policy, and possibly the under-16 rule if messaging apps are brought into scope.
- **Telegram bot:** free and programmable, but less universal than WhatsApp among parents and older teachers. The under-16 rule also creates uncertainty for Form 1–3 students' accounts.
- **Email to @moe-dl.edu.my addresses** is a zero-cost automatic channel that works regardless of the under-16 rule. Its effectiveness depends on students actually opening Gmail, and only about 27% actively used DELIMa in 2024. Treat it as secondary.
- **Teacher workload:** given the NUTP complaints, reminders should be automatic or one-tap and should avoid adding more WhatsApp group traffic for the 60-year-old teachers.

### Gaps
- **No Digital 2026 Malaysia breakdown by app** for WhatsApp vs Telegram vs Messenger reach was retrievable.
- **Email deliverability:** no source on whether external email to @moe-dl.edu.my is filtered or restricted by KPM.
- **Which platforms the under-16 rule covers:** press reports listed an initial set of "high-risk" platforms (YouTube, TikTok, Facebook, Instagram, Threads, X, Bigo Live, Roblox) without WhatsApp or Telegram. The exact outlet and official MCMC list could not be confirmed.
- **No official Meta Malaysia rate card was opened;** the figures come from partners.
- **SMS:** cost and practicality for Malaysian school SMS were not researched.
- **Google Classroom:** no evidence found on its use as a school notification channel.

---

## 4. Existing systems teachers already know, government asset loan forms (KEW.PA-9), and data-protection context

### Takeaway
Malaysian teachers already work daily in KPM web systems and know these terms:

- **APDM** (student database; class teachers update records and attendance).
- **SAPS** (exam result analysis).
- **idMe** (single sign-on for KPM apps).
- **eSPKWS** (school accounts and receipts).

The government's movable-asset loan form is **KEW.PA-9** (Borang Permohonan Pergerakan/Pinjaman Aset Alih), under Treasury circular AM 2.4.

- **What it contains:** an application number and applicant details, plus an item table with registration serial number, description, approval, date borrowed, expected return date, date returned, received and remarks. It has signature blocks for borrower, approver, returner and receiver.
- **Loans to the public:** loans to members of the public or "target groups" (which could include students) also use KEW.PA-9.
- **Design implication:** mirroring its fields and the "Lulus / Dipinjam / Dijangka Pulang / Dipulangkan / Diterima" lifecycle would make the system feel official and familiar to teachers and auditors.

### Cited Findings
- **APDM (Aplikasi Pangkalan Data Murid)** holds student records, including parent/guardian details, attendance and registration. Class teachers and APDM admins appointed by the principal maintain it. — [ecentral.my – APDM](https://ecentral.my/apdm/); [UPSI course notes – Pengurusan Murid](https://myguru.upsi.edu.my/documents/2019/courses/KPS3014/material/K01947_20190408134902_Topik%205%20Pengurusan%20Murid.pdf)
- **SAPS (Sistem Analisis Peperiksaan Sekolah)** stores and analyses exam results; parents use it to check results. — [ecentral.my – SPS/APDM for parents](https://ecentral.my/sps-kpm-apdm-ibu-bapa/)
- **idMe KPM** is KPM's digital identity and SSO gateway. Teachers use one ID and password for SPLKPM, e-Operasi, e-GTukar and Year 1 registration. **(third-party)** — [ecentral.my – idMe guru](https://ecentral.my/idme-guru/); [ecentral.my – idMe KPM](https://ecentral.my/idme-kpm/)
- **Basis of KEW.PA-9:** Treasury circular AM 2.4 says asset loans and movements must use KEW.PA-9 (Lampiran A): "Pinjaman Aset Alih kepada orang awam/golongan sasar hendaklah menggunakan KEW.PA-9 dan tertakluk kepada syarat-syarat yang ditetapkan oleh Kementerian/Jabatan." — [AM 2.4 (Royal Malaysian Navy copy)](https://spa.navy.mil.my/knowledgebase/pekeliling/2/2.4.pdf); [AM 2.4 (Penang state copy)](https://epl.penang.gov.my/app/course_attachments/AM%202.4.pdf)
- **KEW.PA-9 fields** (from search extracts of hosted copies, not fully opened):
  - **Header:** No. Permohonan (application no.), Nama Pemohon (applicant name), Jawatan (position), Bahagian (division), Tujuan (purpose), Tempat Digunakan (place of use), Nama Pengeluar (issuing officer).
  - **Table columns:** Bil, No. Siri Pendaftaran (asset registration serial no.), Keterangan Aset (description), Tarikh (Lulus/Tidak Lulus) (approval decision), Dipinjam (borrowed), Dijangka Pulang (expected return), Dipulangkan (returned), Diterima (received back), Catatan (remarks).
  - **Signatures:** Tandatangan Peminjam (borrower) plus approver, returner and receiver blocks.
  - Sources: [MOH Kedah – Pendang hospital copy (PDF)](https://jknkedah.moh.gov.my/hpendang/images/pdf%20files/KEW.PA-9%20BORANG%20PERMOHONAN%20PERGERAKAN%20PINJAMAN%20ASET%20ALIH.pdf); [Mufti WP copy (PDF)](https://www.muftiwp.gov.my/images/pdf/Borang/Kew.PA-9.pdf); [JKN Negeri Sembilan – Rembau](https://jknns.moh.gov.my/hrembau/index.php/ict/207-ict-kew-pa-9-borang-permohonan-pergerakan-pinjaman-aset-alih)
- **Digital versions exist:**
  - NPRA runs KEW.PA-9 as an online form. — [NPRA online KEW.PA-9](https://www.npra.gov.my/index.php/en/component/rsform/form/30-kew-pa-9-borang-permohonan-pergerakan-pinjaman-aset-alih-di-npra.html)
  - The Navy's SPA-TD asset system has modules for Permohonan Pergerakan (request), Pemulangan (return), Pengesahan Pemulangan (return confirmation) and Senarai Aset Dipinjam (borrowed list), and prints KEW.PA-9 after submission. — [SPA-TD manual (Navy)](https://spa.navy.mil.my/knowledgebase/panduan/SPATD%20-%20Bab%20F%20-%20Pelupusan%20dan%20Hapuskira.pdf)
- **Numbering conflict:** some institutions (e.g. a UKM copy) label KEW.PA-9 as the damage complaint form (Borang Aduan Kerosakan Aset Alih). The Treasury-based numbering puts damage complaints at KEW.PA-10. — [UKM file](https://jbrepository.ukm.my/ukm/reference/forms/KEW.PA-9%20%20BORANG%20ADUAN%20KEROSAKAN%20ASET%20ALIH.pdf); compare [Mufti WP KEW.PA-10](https://www.muftiwp.gov.my/images/pdf/Borang/KEW.PA-10.pdf)
- **School co-curricular equipment loans:** a PPD Seremban co-curriculum manual (2021) describes this workflow:
  1. Check stock.
  2. The adviser fills in the loan form.
  3. Approval.
  4. Record in a loan book.

  — [PPD Seremban co-curriculum manual (AnyFlip)](https://anyflip.com/dejwb/nbjq/basic/101-150)
- **PDPA 2024 amendment:** the Personal Data Protection (Amendment) Act 2024 adds mandatory breach notification to the Commissioner and affected data subjects, and direct security obligations on data processors. Some provisions took effect from 1 Jan 2025. — [Baker McKenzie](https://insightplus.bakermckenzie.com/bm/data-technology/malaysia-personal-data-protection-amendment-act-2024-to-come-into-force); [Deloitte](https://www.deloitte.com/southeast-asia/en/services/consulting-risk/perspectives/my-pdpa-amendments.html)

### Inferences
- **Use KEW.PA-9 vocabulary and lifecycle** in the teacher (APEX) side, for example as status names or column labels: Mohon → Lulus/Tidak Lulus → Dipinjam → Dijangka Pulang → Dipulangkan → Diterima.
  - Include a printable "KEW.PA-9-style" loan slip with the instrument's registration or serial number, borrower name and class, purpose (e.g. "Latihan orkestra / bawa pulang"), dates, and borrower, approver and receiver sign-off.
  - This matches what a school asset officer (Pegawai Aset) or auditor would expect.
  - It also gives older teachers a familiar paper fallback.
- **Separate "returned by student" from "received and checked by teacher".** The form's split between "Dipulangkan" and "Diterima" maps directly to this, together with condition remarks (Catatan). Damage reports could follow KEW.PA-10 conventions.
- **Mirror APDM-style terms** ("Kelas", "Tingkatan", "Guru Penasihat") so teachers don't need to learn new words.
- **Treat student data with PDPA-level care regardless of the legal exemption question:** minimal data, no public lists of emails or IC-like IDs, and a breach plan. This is especially important if a third-party gateway (a data processor) is added.

### Gaps
- **Treasury PDFs could not be opened** (gov.my hosts blocked). So the following are unverified:
  - the exact KEW.PA-9 layout and wording;
  - whether AM 2.4 sets a maximum loan period;
  - the conditions for loans to "golongan sasar".
- **Instrument asset registers:** no source found on whether school instruments are registered as Harta Modal (KEW.PA-2) or Inventori (KEW.PA-3), or on the cost thresholds, so the right serial-number source for instruments is unconfirmed.
- **PDPA scope:** whether the PDPA (and its 2024 amendment) applies to government schools was not confirmed. Federal and state government are believed to be excluded, but no source was retrieved in this session. Its application to a teacher-run or third-party-hosted system is also unconfirmed.
- **Fees in KPM systems:** no evidence found of a KPM-wide fee or e-payment module in APDM or idMe used by students.

---

## 5. Language and culture in SMJK schools: English, Malay and Chinese

### Takeaway
SMJK schools teach in Bahasa Melayu under the national curriculum but keep Chinese as a subject and have Chinese-community boards. Many run the Dual Language Programme (DLP), with Science and Maths in English.

- **Government rule:** official government correspondence must be in Bahasa Melayu.
- **Gap in evidence:** no source documented how SMJK schools word their parent and student notices.
- **Recommendation:** English as the main UI language with Malay labels for official or form terms (KEW.PA, status words) is low-risk. A Chinese (简体) toggle for parent-facing text is a "nice to have", not a requirement.

### Cited Findings
- **History:** SMJK schools were converted from Chinese secondary schools after the 1961 Education Act. They first used English and later Malay as the medium of instruction, while keeping Chinese-language subjects and community-based school boards. — [Wikipedia – National-type Chinese secondary school](https://en.wikipedia.org/wiki/National-type_Chinese_secondary_school); [Malay Mail, 2017](https://www.malaymail.com/news/malaysia/2017/07/03/what-you-should-know-about-chinese-schools-in-malaysia/1412233)
- **Official status:** the government portal lists SMJK as a type of national secondary school following the national curriculum. — [MyGov – Getting into national secondary schools](https://www.malaysia.gov.my/en/personas/parents-to-teenagers-13-17-years-old/menghantar-anak-ke-sekolah-menengah/getting-into-national-secondary-schools)
- **DLP dispute:** boards and PTAs of 11 Penang SMJK/SM(C) schools opposed a KPM directive requiring DLP schools to offer at least one Science/Maths class in Bahasa Melayu. — [Malaysiakini](https://www.malaysiakini.com/news/707841); [Bernama](https://www.bernama.com/en/news.php?id=2305087)
- **Government language rule:** Pekeliling Perkhidmatan Bil. 1/2020 requires official government correspondence to be in Bahasa Melayu. Foreign correspondence may carry an English version. — [The Star, 11 Feb 2020](https://www.thestar.com.my/news/nation/2020/02/11/civil-service-told-to-use-bm)
- **Website circular:** the public-sector website management circular PPPA Bil. 1/2025 took effect on 12 Aug 2025. Its language provisions were not visible in search extracts. — [PPPA 1/2025 (PNM copy)](https://www.pnm.gov.my/pnm/resources/pdf%20file/dasar/PPPA2025lamanweb.pdf)

### Inferences
- **Students** in an SMJK are typically trilingual to some degree (Malay, English, Mandarin) and handle simple English UI.
- **Older teachers in an SMJK** may be most comfortable in Mandarin or Malay. Official KPM systems they use daily (APDM, idMe, eSPKWS) are Malay-first.
- **Recommendations for a teacher-facing tool:**
  - Pair Malay terms with English, e.g. "Dipulangkan / Returned".
  - Optionally add Chinese for status words and key buttons.
- **Parent-facing messages** such as payment reminders are where Chinese adds the most value.
- **Formal printed outputs** (e.g. a KEW.PA-9-style slip) should follow Malay form conventions, because asset records are a government process.

### Gaps
- **No source found on how SMJK schools word notices,** for example whether parent notices (通告) are bilingual Chinese/Malay or trilingual. School websites or Chinese-language press (e.g. Sin Chew, China Press) would be needed.
- **No source found on how Malaysian school apps handle language** (e.g. Didik Digital, Skoolcom).
- **No confirmation** that the government website circular mandates Bahasa Melayu for school-run web apps.

---

## 6. Devices and connectivity

### Takeaway
About 55–65% of mobile web traffic in Malaysia comes from Android and 35–46% from iOS (StatCounter, 2026). StatCounter measures page views, which over-weights iPhones, so the student population is likely more Android-heavy.

- **Brands:** Apple leads by brand, then Samsung, Oppo, Vivo and Xiaomi. Many students will have mid- or low-end Android phones.
- **Data is cheap:** unlimited-data prepaid plans cost about RM25–35 a month, and smaller quotas are about RM10.
- **Phones are banned at school:** KPM keeps the ban on bringing phones to school, so students will mostly use the system at home or outside school hours.
- **School internet is uneven:** 22% of schools in six states still lacked standard fibre in Nov 2026. In-school Wi-Fi for students should not be assumed.

### Cited Findings
- **Mobile OS share:** StatCounter Malaysia mobile OS share in 2026 ranges by month from Android 54.1% / iOS 45.9% (August) to Android 65.5% / iOS 34.4% (November). — [StatCounter – Mobile OS market share Malaysia](https://gs.statcounter.com/os-market-share/mobile/malaysia)
- **Vendor share (mid-2026):** Apple about 40–46%, Samsung about 10–13%, Oppo about 7–8%, Vivo about 6%, Xiaomi about 7%. — [StatCounter – Mobile vendor market share Malaysia](https://gs.statcounter.com/vendor-market-share/mobile/malaysia)
- **Prepaid data plans:**
  - CelcomDigi Prepaid 5G Power/Hyper "unlimited" (fair-usage) plans from RM30–35. — [CelcomDigi blog](https://discover.celcomdigi.com/blog-posts/prepaid-5g-hyper-vs-power-buy-celcomdigi-prepaid-plan); [Newswav](https://newswav.com/article/celcomdigi-prepaid-5g-hyper-and-power-plans-unlimited-data-calls-hotspot-fr-A2601_kOHKTY)
  - U Mobile Ultra prepaid from RM28. — [PriceShop](https://my.priceshop.com/en/news/u-mobile-ultra-prepaid-unlimited-speed-up-to-500gb-quota-from-rm28-month)
  - Unifi Uni5G Wow: RM35 unlimited and 10GB for RM10 (March 2024 pricing). — [SoyaCincau](https://soyacincau.com/2024/03/06/uni5g-wow-prepaid-unlimited-5g-rm35)
- **Phone rules at school:**
  - KPM's ban on students bringing or using personal devices at school remains, with SPI Bil. 2/2018 allowing specific devices for teaching and learning under strict conditions. — [SAYS](https://says.com/my/berita/larangan-telefon-di-sekolah-kekal-kpm-tegaskan-aspek-keselamatan-integriti-digital)
  - In Oct 2025 KPM said it was studying guidelines including a proposed smartphone ban for under-16s. — [Berita RTM](https://berita.rtm.gov.my/nasional/senarai-berita-nasional/senarai-artikel/kpm-teliti-garis-panduan-cadangan-larangan-penggunaan-telefon-pintar-di-sekolah/)
- **School connectivity:** 1,180 schools, 22% of 5,362 in six states, had not met KPM's fibre internet speed and stability standard (Deputy Education Minister, Dewan Rakyat, Nov 2026). **(via search extract)** — [Bernama (BM)](https://bernama.com/bm/news.php?id=2632725)
- **Wi-Fi plans:** the AI-Powered Classroom plan expands devices, stable internet and Wi-Fi in phases through 2028–2030. — same Bernama report as above.
- **Rural 4G:** 99.5% of rural schools reportedly have 4G coverage. — [Berita RTM](https://berita.rtm.gov.my/?p=731062)

### Inferences
- **Design for mid-range Android Chrome first, then test on iOS Safari.**
  - Keep pages light: compress receipt uploads on the device and avoid heavy fonts or JavaScript bundles.
  - Make it usable over patchy mobile data.
  - Phone use is mostly after school, so evening hours are peak.
- **Teacher-side use:** teachers (about 60) will likely use a desktop or laptop in the staffroom, or their own phone. The teacher UI must work well on both, with large tap targets and fonts.
- **"Pick up instrument at school" steps:** students may not have their phone at school because of the ban. Avoid flows that need a student's phone during school hours, such as a QR scan at handover; let the teacher confirm on their own device instead.

### Gaps
- **StatCounter is web-traffic share, not device ownership.** No teen-specific device-ownership statistics for Malaysia were found.
- **Ipoh specifics:** no Ipoh or Perak school Wi-Fi availability data was found.
- **Yes FT5G:** the RM25 plan's source URL could not be confirmed in the extracts.

---

## 7. Malaysian school orchestra, band and uniform-body equipment management examples

### Takeaway
No Malaysian app or system for school orchestra, band (pancaragam) or uniform-body instrument loans was found. Co-curricular units appear to use paper loan forms, a loan book (buku pinjaman) and stock or inventory lists, following district co-curriculum manuals and government asset rules (KEW.PA). The space is unserved, and the paper workflow is the baseline to digitise.

### Cited Findings
- **District manual:** the PPD Seremban co-curriculum manual (2021) sets out the equipment loan steps: check stock, prepare the loan form, adviser completes it, approval, record in the loan book. It also lists stock/inventory records among required co-curricular records. — [PPD Seremban co-curriculum manual (AnyFlip)](https://anyflip.com/dejwb/nbjq/basic/101-150)
- **No usable band material:** Yamaha Malaysia bulletins describe school music and band programmes but not loan or inventory practice. — [Yamaha Music Malaysia bulletin (PDF)](https://my.yamaha.com/en/files/5TH_Bulletin_LP_82edccf2f904231605427232d4fa617e.pdf)
- **No pancaragam-specific guideline found:** a UiTM thesis on school music programmes (Bahagian Sekolah-Sekolah) does not address loans. — [UiTM IR](https://ir.uitm.edu.my/id/eprint/102791/1/102791.pdf)
- **Government digital precedents** for the same workflow: NPRA's online KEW.PA-9 and the Navy's SPA-TD loan modules (section 4).

### Inferences
- **The value is replacing the paper loan book.** The system should provide:
  - a searchable "who has what" list;
  - overdue lists;
  - condition notes at handover and return;
  - a printable record matching the loan-book or KEW.PA-9 format for audits.
- **The system can be a reference for other SMJK music units.** Ipoh has several SMJKs with strong orchestra and band traditions, so a clean, KEW.PA-aligned system could be shared later. This is speculative.

### Gaps
- **No co-curricular guideline on instruments:** no Bahagian Kokurikulum (KPM) or JPN Perak guideline on instrument loans, rental fees or deposits for students was found.
- **No precedents for take-home rental fees:** none found from Malaysian school bands or orchestras charging students RM10–20, so community norms on deposits and fees are undocumented.
- **No Chinese-language sources searched** for SMJK orchestra (管乐团/华乐团) equipment management practices, e.g. Sin Chew or China Press school pages. This is a likely source of real practice.
