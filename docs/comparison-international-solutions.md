# Competitive Landscape: IPS/Emergency Health Data Solutions vs. APS Notfallkarte

**Date:** 2026-03-26
**Purpose:** Compare existing international patient summary and emergency health data solutions to our APS emergency card design for Austria.

---

## 1. The Landscape at a Glance

No single deployed solution today combines **standards-based clinical data (FHIR IPS)**, **offline emergency access**, **NFC + QR sharing**, and **patient control** in one app. Our design sits in a unique gap.

### Comparison Matrix

| Solution | Country | Standard | Patient-Held | Offline | QR | NFC | Emergency Access | Apple Health | Open Source |
|---|---|---|---|---|---|---|---|---|---|
| **APS Notfallkarte (our design)** | **Austria** | **APS/IPS FHIR R4** | **Yes** | **Yes (SHC fallback)** | **Yes (SHL)** | **Yes** | **Primary goal** | **Phase 3** | **Planned** |
| Apple Medical ID | Global (iOS) | Proprietary | Yes | Yes | No | No | Lock screen | Native (manual) | No |
| Android Emergency Info | Global (Android) | Proprietary | Yes | Yes | No | No | Lock screen | N/A | No |
| CommonHealth | USA (Android) | IPS/FHIR + SHL | Yes | Partial | Yes (SHL) | No | Via QR sharing | No | Partial |
| WHO IPS Pilgrimage | Saudi Arabia (Hajj) | IPS/FHIR + SHL/SHC + GDHCN | Yes (wallet app) | Partial | Yes | No | Break-the-glass | No | Spec is open |
| German NFDM (eGK) | Germany | gematik MIO | No (on card) | Yes (on card) | No | Smartcard | Primary goal | No | Specs open |
| German ePA 3.0 | Germany | gematik FHIR R4 | Yes (app) | Cached docs | No | No | Via eGK card | No | Specs open |
| French Mon Espace Sante | France | CDA R2 / FHIR (future) | Yes (app) | Cached docs | No | No | Break-the-glass | No | No |
| Italian FSE 2.0 | Italy | CDA R2 → FHIR R4 | Yes (portal/app) | No | No | No | Consent override | No | IGs open |
| Dutch PGO (MedMij) | Netherlands | FHIR R4 (nl-core) | Yes (PGO apps) | Cached | No | No | Provider exchange | Some apps | Specs open |
| Belgian MaSante.be | Belgium | KMEHR → FHIR | Yes (portal) | No | No | No | SumEHR access | No | No |
| Estonian Digilugu | Estonia | CDA / X-Road | Yes (portal) | No | No | No | Broad provider access | No | No |
| Finnish OmaKanta | Finland | CDA R2 | Yes (app/web) | Limited | No | No | Provider access | No | No |
| MyHealth@EU | EU cross-border | IPS CDA → FHIR | No (provider-to-provider) | No | No | No | Unplanned care | No | No |
| Australian My Health Record | Australia | CDA / AU Core FHIR | Yes (app) | Cached | No | No | Provider access | No | IGs open |
| Canadian PS:CA | Canada | IPS FHIR (draft) | Planned | TBD | Planned (SHL) | TBD | TBD | TBD | Specs open |
| MedicAlert | Global | Proprietary | Yes (wearable) | Wearable present | Yes | No | QR on bracelet | No | No |
| NFC emergency cards (Knock ID, TapMedID, etc.) | Global | Proprietary | Yes | NFC tag present | Yes | Yes | NFC tap | No | No |
| WA Verify+ | USA (Washington) | IPS/FHIR + SHL | Yes (web) | No | Yes | No | Via QR | No | Yes |
| Smile CDR EasyShare | Commercial | IPS/FHIR + SHL | No (server module) | No | Yes | No | Via QR | No | No |

---

## 2. Detailed Analysis by Category

### 2.1 National EHR Systems with Patient Summaries

#### Germany: NFDM + ePA — The Most Mature Emergency Model

Germany has the most developed emergency health data infrastructure in Europe:

- **NFDM (Notfalldaten-Management):** Emergency data stored directly on the **elektronische Gesundheitskarte (eGK)** smartcard. Readable by any Konnektor-equipped facility without network. Contains diagnoses, medications, allergies. This is the closest existing analog to what we're building — but it requires proprietary card readers and is not patient-controlled.
- **ePA 3.0 (January 2025):** National EHR with opt-out model. Each insurer provides their own app (TK, AOK, Barmer, etc.). FHIR R4 for medications, MIO profiles for structured data. Documents can be cached locally.

**Comparison with our design:**
| Aspect | German NFDM/ePA | APS Notfallkarte |
|---|---|---|
| Emergency data access | eGK smartcard (proprietary reader) | QR code + NFC (any smartphone) |
| Patient control | Limited (data managed by providers) | Full (patient decides what to share) |
| Cross-border | No (German infrastructure only) | Yes (SHL works globally, web viewer) |
| Offline | Yes (data on card) | Yes (SHC fallback for critical subset) |
| Standards | gematik-specific MIO profiles | International IPS/APS profiles |
| Reader requirements | Konnektor hardware (~EUR 3k/practice) | Any smartphone camera or NFC |

**Key insight:** Germany solved the "emergency data" problem but locked it into proprietary infrastructure. Our design achieves the same goal with commodity hardware (any smartphone).

#### France: Mon Espace Sante — Scale Without Emergency Focus

- 70M+ eligible citizens, DMP stores structured documents including the "Volet de Synthese Medicale" (patient summary)
- Mobile app with cached document viewing
- Break-the-glass emergency access for ER physicians
- No patient-initiated emergency sharing (no QR, no NFC)
- Moving from CDA R2 to FHIR, but slowly

**Key insight:** France has the data and the scale, but no mechanism for the patient to surface it in an emergency without provider infrastructure.

#### Italy, Netherlands, Belgium, Spain, Nordics, Estonia

All have national patient summary systems with varying maturity. Common pattern:
- **Provider-to-provider** exchange works (especially for MyHealth@EU participants)
- **Patient portals** exist for viewing
- **No patient-initiated emergency sharing** — no QR, no NFC, no offline card
- Standards vary widely (CDA, national profiles, some FHIR)

**Key insight:** The "last mile" problem — getting the patient summary from the national system into the patient's hands for emergency use — is universally unsolved.

### 2.2 WHO SMART IPS Pilgrimage — The Government-Scale Approach

The WHO project targets Hajj pilgrimage (1.8M+ pilgrims annually) with a comprehensive architecture:

**Architecture:**
- IPS FHIR Bundle → Verifiable Health Link (VHL) → CBOR Web Token → QR code
- WHO GDHCN trust network for cross-country signature verification
- COSE/CWT signing layer (from EU COVID certificate infrastructure)
- IHE profiles for infrastructure (mCSD, MHD, PCF, BALP)

**Status:** Demo specification (v2.0.3, May 2025). Only Malaysia has a documented reference implementation (via MySejahtera app, ~30-40k pilgrims/year).

**Comparison with our design:**
| Aspect | WHO IPS Pilgrimage | APS Notfallkarte |
|---|---|---|
| Scale target | Millions (government-to-government) | Individual (patient-to-provider) |
| Trust model | GDHCN (PKI, country-level keys) | SHL (symmetric encryption + PIN) |
| Complexity | Very high (GDHCN + COSE + CWT + IHE) | Moderate (SHL + AES-GCM + QR/NFC) |
| Deployment | Requires bilateral agreements | Works immediately (no infrastructure) |
| Emergency access | Break-the-glass (Phase 2, network required) | Primary design goal (offline capable) |
| Patient control | Limited (government manages) | Full (patient manages on device) |
| App required on reader | EMR integration needed | No (web viewer via QR scan) |

**Key insight:** The WHO approach is designed for organized mass events with pre-arranged bilateral trust. Our design is for ad-hoc emergencies where no prior arrangement exists. Complementary, not competing.

**Lessons learned from WHO:**
- Malaysia used a **standard passcode** (not individual PINs) for throughput — interesting tradeoff we should consider for group/institutional settings
- **No expiry dates** on QR codes for Hajj — we default to 1 year, which seems reasonable
- **QR size constraints** forced hosted (SHL) over embedded (SHC) for full IPS — we reached the same conclusion
- **Terminology harmonization** is the hardest problem — validates our mapping layer design (section 7)

### 2.3 SMART Health Links Ecosystem — The Technical Foundation

SHL is our chosen sharing protocol. Here's who else is using it:

#### CommonHealth (The Commons Project) — Closest Analog

The most similar existing app to our design:
- Android app, US-only
- Aggregates health records from US providers → compiles IPS → shares via SHL QR
- Passcode-protected, AES-256-GCM encrypted
- 72-hour cloud-hosted links (AWS)

**What CommonHealth does that we don't (yet):**
- Connects to 1000+ US health systems via SMART on FHIR

**What we do that CommonHealth doesn't:**
- NFC support
- Offline fallback (SHC for critical subset)
- iOS native (they're Android only)
- Lock screen widget
- Apple Watch complication
- Apple Health integration with mapping layer
- Austrian/EU regulatory compliance
- Web viewer works without their app

#### WA Verify+ (Washington State)

Evolved from COVID-era WA Verify (1.8M+ SHC QR codes issued). Now expanding to IPS via SHL. Web-based, no native app. Open source.

#### Smile CDR EasyShare

Commercial server module implementing SHL for IPS sharing. Not patient-facing — designed for healthcare organizations running Smile CDR FHIR servers.

#### Canada PS:CA + CA:SHL

Canada Health Infoway is building a national SHL-based patient summary sharing framework. Reference architecture v0.2.0 published. Pre-ballot stage — still early.

### 2.4 Emergency Health Products — The Consumer Approach

#### Apple Medical ID — The Ubiquity Benchmark

- Pre-installed on every iPhone. Accessible from lock screen without passcode.
- Manually curated: medications, allergies, conditions, blood type, emergency contacts.
- Auto-shared during emergency calls (iOS 13.5+).
- **No structured data, no FHIR, no sharing beyond lock screen display.**

**The gap we fill:** Apple Medical ID has reach but no depth. It's manually maintained, often incomplete, and cannot share structured clinical data. Our app would supplement it with a full, clinically structured APS — and could potentially populate Medical ID fields from APS data.

#### NFC Emergency Products (MedicAlert, Knock ID, TapMedID)

All use proprietary cloud profiles:
- QR/NFC scan → URL → cloud-hosted profile page
- No encryption standard (vendor-controlled)
- No FHIR/IPS compliance
- Internet required after scan
- Subscription-based (EUR 5-15/month)

**Our advantage:** Standards-based, encrypted, patient-controlled, no subscription, offline-capable for critical data.

---

## 3. Gap Analysis: What Doesn't Exist Yet

| Capability | Exists? | Who comes closest? |
|---|---|---|
| Patient-held IPS on mobile | Partially | CommonHealth (Android, US only) |
| IPS sharing via QR (SHL) | Yes | CommonHealth, WA Verify+ |
| IPS sharing via NFC | **No** | NFC products exist but aren't IPS-based |
| Offline IPS emergency access | **No** | Apple Medical ID (offline but not IPS) |
| IPS + Apple Health integration | **No** | Apple Health Records (FHIR but not IPS) |
| IPS + Lock Screen widget | **No** | — |
| IPS + Apple Watch | **No** | — |
| IPS emergency card for EU/Austria | **No** | MyHealth@EU (provider-side only) |
| Standards-based NFC health card | **No** | All NFC products are proprietary |

**The APS Notfallkarte would be the first app to combine all of these.**

---

## 4. Architectural Lessons for Our Design

### From WHO IPS Pilgrimage
1. **Keep it simple for the reader.** Their EMR integration requirement is a deployment barrier. Our "scan QR → browser" approach is correct.
2. **Terminology mapping is the hardest problem.** Malaysia's deployment confirmed this. Our mapping layer (section 7) with confidence tagging is the right approach.
3. **Passcode vs. throughput tradeoff.** Consider a "fast mode" where birthdate is pre-set as passcode for institutional settings.

### From CommonHealth
1. **SHL + IPS is proven at the protocol level.** No need to reinvent.
2. **Android-only leaves a huge gap.** iOS-first is the right call for Austria/EU.
3. **72-hour expiry is too short for emergency use.** Our 1-year default is better.
4. **Cloud dependency is a weakness.** Our SHC offline fallback addresses this.

### From German NFDM
1. **Emergency data on a physical token works.** NFC wristband/card is the right UX.
2. **But proprietary readers are a barrier.** Our NFC-to-URL approach uses any smartphone.
3. **Provider-authored data is more trusted.** Our provenance labeling (section 7.7) distinguishes clinical vs. patient-reported.

### From Apple Medical ID
1. **Lock screen access is essential.** Our widget approach is correct.
2. **Manual curation leads to incomplete data.** Auto-population from APS is our advantage.
3. **Simplicity wins adoption.** The emergency view must work in 5 seconds.

### From NFC Emergency Products
1. **Wearables (wristband, card) drive real-world usage.** We should prioritize NFC tag writing UX.
2. **Subscription models limit adoption.** Free/open approach is better for emergency infrastructure.
3. **Internet dependency after scan is a real limitation.** Our SHC offline fallback is a differentiator.

---

## 5. Competitive Positioning

### Our Unique Value Proposition

> **The APS Notfallkarte is the first standards-based (FHIR IPS), patient-controlled emergency health card that works offline, across borders, and on any smartphone — without requiring an app on the reader's device.**

### Positioning by Audience

| Audience | Message |
|---|---|
| Patients | "Your complete medical summary, accessible in any emergency, on any phone" |
| Emergency physicians | "Scan QR or tap NFC — structured clinical data in 5 seconds, no app needed" |
| Austrian health policy | "IPS-compliant, ELGA-compatible, EHDS-ready — bridges the last-mile gap" |
| EU/international | "Works cross-border today, no bilateral agreements needed" |

### Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Apple Health clinical records adoption is low in Austria | "Fill gaps" mode works with whatever data is available; ELGA import (Phase 4) is the primary data source |
| SHL requires a server for full APS | SHC offline fallback for critical subset; serverless deployment minimizes cost |
| Terminology mapping accuracy | Confidence tagging + user review; never auto-include approximate mappings |
| Regulatory (MDR classification) | Display-only app — unlikely to be classified as medical device. Include disclaimer. |
| Adoption without ELGA API | MVP supports file import, QR scan from provider, FHIR server connection — multiple paths |

---

## 6. Open Source Ecosystem to Build On

| Library/Project | How We Can Use It |
|---|---|
| [apple/FHIRModels](https://github.com/apple/FHIRModels) | Parse APS Bundle JSON (Swift) |
| [StanfordBDHG/HealthKitOnFHIR](https://github.com/StanfordBDHG/HealthKitOnFHIR) | HealthKit → FHIR conversion |
| [Stanford Spezi Framework](https://github.com/StanfordSpezi) | Building blocks (HealthKit, FHIR, onboarding) |
| [jddamore/IPSviewer](https://github.com/jddamore/IPSviewer) | Reference for web viewer rendering |
| [the-commons-project/shc-web-reader](https://github.com/the-commons-project/shc-web-reader) | Reference for SHL/SHC QR scanning + viewing |
| [jembi/smart-health-links-portal](https://github.com/jembi/smart-health-links-portal) | Reference for SHL generation/management |
| [smart-on-fhir/health-cards-dev-tools](https://github.com/smart-on-fhir/health-cards-dev-tools) | SHC validation tooling |
| [uwcirg/smart.health.links](https://github.com/uwcirg/smart.health.links) | SHL reference implementation |

---

## 7. Summary

The international landscape validates our design decisions:

1. **The problem is real and unsolved.** No country has a fully deployed, patient-held, offline-capable, standards-based emergency health card.
2. **The standards are ready.** IPS, SHL, SHC are mature enough to build on.
3. **The closest analog (CommonHealth) proves the concept** but is Android-only, US-only, and cloud-dependent.
4. **The biggest gap is the "last mile"** — getting clinical data from national EHR systems into patients' hands for emergency use. Every country has this gap.
5. **Austria is well-positioned** — APS IG is published, FHIR R4 is the base, and the app can work without ELGA API access via file import and FHIR server connection.
6. **NFC + offline is our differentiator.** No existing standards-based solution offers this.
