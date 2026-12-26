# SIXTH SENSE — Cyber Financial Intelligence & Transaction Tracing System

Local-first investigation-support web app for Cyber Crime PS, Kochi City: bank-statement parsing (Excel/CSV/PDF/OCR),
UPI app statements (Google Pay, PhonePe, Paytm), multi-layer money trail (complainant → accused → suspects),
NCRP trail with every Sec. 94 / 106 BNSS notice (bank, freeze, ATM, cheque, POS, UPI / wallet, telecom, ISP, other),
CDR Analyzer (journey, silent gaps, roaming and other-state numbers, SMS headers, handsets, call chains, links,
Malayalam / English report), bank login IP → IPDR → subscriber correlation, WhatsApp chat viewer, leads and reports.

Version 2.0.0 — six main tabs with drop-downs (Case · Money Trail · Phone & Location · Intelligence · Letters & Reports · Tools).
Case data never leaves the browser unencrypted; Google Drive holds only AES-256-GCM encrypted backups.

**Live app:** `https://cyberpskochi.github.io/sixthsense/` (after the first deployment)

- Setup, OAuth and security details: [SETUP_GUIDE.md](SETUP_GUIDE.md)
- This repository contains **no case data** and **no secrets**. The Google OAuth client ID is public by design.
- Never commit statements, CDRs, IPDRs or `.enc` backups to this repository.

Developed by ARUN R, Cyber Crime PS Kochi City.
