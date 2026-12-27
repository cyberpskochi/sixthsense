# SIXTH SENSE — Cyber Financial Intelligence & Transaction Tracing System

Local-first investigation-support web app for Cyber Crime PS, Kochi City: bank-statement parsing (Excel/CSV/PDF/OCR),
UPI app statements (Google Pay, PhonePe, Paytm), multi-layer money trail (complainant → accused → suspects),
NCRP trail with every Sec. 94 / 106 BNSS notice (bank, freeze, ATM, cheque, POS, UPI / wallet, telecom, ISP, other),
CDR Analyzer in seven sections (key findings, live map with scene check, journey map with time slider and HTML copy,
common routes, stay and night stay, same place, call then met, incident timeline, silent gaps, roaming, handsets,
link graph, time gap A-B-C, call chains and delay, bank SMS with calls, search with source rows, Malayalam / English report;
Jio, Airtel, Vi and BSNL layouts; OpenCellID estimates), CDR Quick (CDR analysis without a case, like the NCRP Trail), CAF analysis, Google / Gmail data, e-mail header and APK analyzers, number checks, CDR / CAF / IP request proforma with ISP-wise IP Excel, station Word templates for every letter, bank login IP → IPDR → subscriber correlation, WhatsApp chat viewer, leads and reports.

Version 2.4.1 — ready-made Android app (SIXTH-SENSE.apk), Sixth Sense logo icons, phone screen fixes; 2.4.0 — maps with free OpenStreetMap / Esri pictures and fall-back servers, request proforma, templates, CAF, Gmail, APK tools; 2.3.0 — CDR Quick, a top search that covers the NCRP trail and CDRs (with a phone search button); six main tabs with drop-downs (Case · Money Trail · Phone & Location · Intelligence · Letters & Reports · Tools),
and an Android app: `android/` is a Trusted Web Activity that opens this site full screen. GitHub Actions
(`.github/workflows/android.yml`) builds and signs `SIXTH-SENSE.apk` and puts it on the Releases page; the signing key
lives only in the repository secrets. `web/` holds the install files (manifest, service worker, icons).
Case data never leaves the browser unencrypted; Google Drive holds only AES-256-GCM encrypted backups.

**Live app:** `https://cyberpskochi.github.io/sixthsense/` (after the first deployment)

- Setup, OAuth and security details: [SETUP_GUIDE.md](SETUP_GUIDE.md)
- This repository contains **no case data** and **no secrets**. The Google OAuth client ID is public by design.
- Never commit statements, CDRs, IPDRs, `.enc` backups or the app signing key (`.p12` / `.jks`) to this repository.

Developed by ARUN R, Cyber Crime PS Kochi City.
