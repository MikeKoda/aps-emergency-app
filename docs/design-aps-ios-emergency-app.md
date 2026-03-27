# Design Document: APS Emergency Card — iOS App for Austrian Patient Summary

**Status:** Draft
**Date:** 2026-03-25
**Author:** Generated design document — to be reviewed and refined

---

## 1. Problem Statement

In an emergency, healthcare providers need immediate access to a patient's critical
medical information: allergies, medications, active conditions, implants. This data
exists in Austria's ELGA system as a structured FHIR document (Austrian Patient
Summary / APS), but there is no patient-facing mechanism to surface it in an
emergency — especially across borders where ELGA access doesn't exist.

Apple's Medical ID provides basic emergency access on iOS, but it is manually
curated, often incomplete, and has no API for programmatic updates from clinical
systems.

**Goal:** Build an iOS app that stores the patient's APS and makes it instantly
accessible in emergencies — to any healthcare provider, on any device, without
requiring an app installation on the provider's side.

---

## 2. Design Principles

1. **Works offline** — emergency = no guaranteed internet
2. **Works without an app on the reader's device** — scan QR → browser
3. **Works cross-border** — any smartphone, any country
4. **Privacy by design** — encrypted at rest, PIN-protected sharing
5. **Standards-based** — FHIR IPS/APS, SMART Health Links, SMART Health Cards
6. **Progressive complexity** — MVP first, Apple Health integration later

---

## 3. Solution Architecture

### 3.1 High-Level Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Data Sources                                 │
│                                                                     │
│   ELGA Portal ──→ APS Bundle (FHIR JSON)                           │
│   HAPI Server ──→ $summary operation                                │
│   Manual import ──→ file / scan / paste                             │
└──────────────────────────┬──────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     iOS App ("APS Notfall")                         │
│                                                                     │
│   ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐      │
│   │ APS Storage  │  │ SHL/SHC      │  │ Summary Renderer     │      │
│   │ (encrypted   │  │ Generator    │  │ (native SwiftUI      │      │
│   │  CoreData /  │  │ (encrypt +   │  │  emergency view)     │      │
│   │  Keychain)   │  │  QR encode)  │  │                      │      │
│   └──────┬───────┘  └──────┬───────┘  └──────────┬───────────┘      │
│          │                 │                      │                  │
│          ▼                 ▼                      ▼                  │
│   ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐      │
│   │ HealthKit    │  │ QR Display   │  │ Lock Screen Widget   │      │
│   │ Bridge       │  │ + NFC Writer │  │ + Watch Complication  │      │
│   │ (read Apple  │  │              │  │                      │      │
│   │  Health →    │  │              │  │                      │      │
│   │  merge APS)  │  │              │  │                      │      │
│   └──────────────┘  └──────────────┘  └──────────────────────┘      │
└─────────────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Emergency Access                                  │
│                                                                     │
│   QR scan ──→ Web Viewer (static HTML/JS, no backend)               │
│   NFC tap  ──→ Same web viewer (URL-triggered)                      │
│   App open ──→ Native emergency summary screen                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.2 Component Breakdown

| Component | Technology | Phase |
|---|---|---|
| APS Storage | CoreData + iOS Keychain (AES-256 encryption at rest) | MVP |
| SHL Generator | SMART Health Links protocol (AES-256-GCM encryption) | MVP |
| QR Code Display | CoreImage QR generation, SwiftUI view | MVP |
| Web Viewer | Static HTML/JS (hosted on CDN, works offline via Service Worker) | MVP |
| NFC Writer | CoreNFC (write NDEF URL record to NFC tag) | MVP |
| Summary Renderer | SwiftUI native view parsing FHIR Bundle JSON | MVP |
| Lock Screen Widget | WidgetKit (iOS 16+), displays QR or "tap to open" | Phase 2 |
| Apple Watch | WatchKit complication + paired app | Phase 2 |
| HealthKit Bridge | HKClinicalRecord queries + FHIR merge logic | Phase 3 |
| ELGA Integration | SMART on FHIR OAuth + ELGA patient portal API | Phase 4 |

---

## 4. Data Model

### 4.1 APS Bundle Structure (stored on device)

```
AtApsBundle (FHIR document Bundle)
├── Composition (table of contents)
│   ├── section: Gesundheitsprobleme  → Condition[]
│   ├── section: Allergien            → AllergyIntolerance[]
│   ├── section: Medikationsliste     → MedicationStatement[]
│   ├── section: Eingriffe            → Procedure[]
│   ├── section: Implantate           → DeviceUseStatement[]
│   ├── section: Impfungen            → Immunization[]          (optional)
│   ├── section: Diagnostik           → Observation[]            (optional)
│   ├── section: Vitalparameter       → Observation[]            (optional)
│   └── ... (up to 16 sections)
├── Patient (demographics)
├── Organization (custodian)
├── Practitioner (author)
└── Clinical resources (referenced from sections)
```

### 4.2 Local Storage Model

```swift
// CoreData entity
@Model
class StoredSummary {
    var id: UUID
    var patientName: String          // display only, derived from Patient.name
    var createdDate: Date            // Composition.date
    var lastUpdated: Date            // when the app received it
    var bundleJSON: Data             // encrypted FHIR Bundle JSON
    var shlPayload: String?          // pre-generated SHL for QR display
    var pinHash: String              // bcrypt hash of the sharing PIN
    var expiryDate: Date?            // optional SHL expiry
}
```

### 4.3 Emergency View Data Model

```swift
// Parsed from FHIR Bundle for display
struct EmergencySummary {
    let patient: PatientInfo         // name, birthdate, gender, SSN
    let allergies: [AllergyItem]     // agent, severity, reaction
    let medications: [MedicationItem] // name, dose, frequency
    let conditions: [ConditionItem]  // name, status (active/resolved)
    let devices: [DeviceItem]        // type (pacemaker, implant, etc.)
    let procedures: [ProcedureItem]  // name, date
    let immunizations: [ImmunizationItem]  // vaccine, date
    let emergencyContacts: [ContactInfo]   // from Patient.contact
}
```

---

## 5. SMART Health Links (SHL) — Sharing Protocol

### 5.1 How SHL Works

```
1. App encrypts the APS Bundle with AES-256-GCM
   Key = random 256-bit key
   Ciphertext = AES-GCM(key, bundle_json)

2. App creates a SHL manifest:
   {
     "url": "https://aps-viewer.example.com/api/shl/{id}",
     "key": base64url(key),
     "exp": 1735689600,          // optional expiry timestamp
     "flag": "P",                // P = PIN required
     "label": "APS Notfallkarte"
   }

3. App encodes the manifest as a shlink:// URI:
   shlink://<base64url(manifest_json)>

4. App generates a QR code from this URI

5. Scanner opens the URI → web viewer:
   - Fetches the encrypted bundle from the URL
   - Decrypts with the key embedded in the URI
   - Prompts for PIN if flag "P" is set
   - Renders the emergency summary
```

### 5.2 Offline Mode (SMART Health Cards)

For fully offline operation (no network needed at scan time), the APS can be
encoded as a SMART Health Card (SHC) — a JWS-signed, deflate-compressed payload
embedded directly in the QR code.

**Size constraint:** A single QR code holds ~2.9 KB of raw data. A minimal APS
(T1 scenario, ~5 KB JSON) compresses to ~1.5 KB with deflate — fits in one QR.
A typical APS (T2-T3, ~25 KB) requires chunking across 3-5 QR codes.

**Recommendation:** Use SHL (URL-based) as primary, SHC (embedded) as fallback
for the emergency-critical subset (allergies + medications + conditions only).

### 5.3 QR Payload Decision Matrix

| Scenario | Method | QR count | Offline? | Full data? |
|---|---|---|---|---|
| Normal use | SHL (URL) | 1 QR | No (needs network) | Yes |
| Emergency subset | SHC (embedded) | 1 QR | Yes | Partial (critical sections) |
| Full offline | SHC (embedded) | 3-5 QR | Yes | Yes |
| NFC tag | SHL URL as NDEF | 1 tap | No (needs network) | Yes |

---

## 6. User Flows

### 6.1 Onboarding — Import APS

```
User opens app for the first time
  │
  ├─→ Option A: "Connect to ELGA"
  │     └─ SMART on FHIR OAuth → ELGA patient portal
  │        └─ Download APS Bundle → store encrypted locally
  │        (Phase 4 — requires ELGA API access)
  │
  ├─→ Option B: "Import from FHIR server"
  │     └─ Enter server URL → authenticate → GET /Patient/$summary
  │        └─ Download APS Bundle → store encrypted locally
  │        (Phase 3 — works with any IPS-capable FHIR server)
  │
  ├─→ Option C: "Import file"
  │     └─ Open .json file from Files app, email, AirDrop
  │        └─ Parse + validate → store encrypted locally
  │        (MVP — simplest path, works with test data generator output)
  │
  ├─→ Option D: "Scan from provider"
  │     └─ Provider generates QR with patient's APS
  │        └─ Scan QR → decrypt → store locally
  │        (MVP — reverse flow, hospital provides QR to patient)
  │
  └─→ Option E: "Import from Apple Health"
        └─ HealthKit authorization prompt → select record types
           └─ Map clinical records through pipeline (§7)
              └─ Review flagged items → generate draft APS
              (Phase 3 — patient-reported, not clinically verified)

After import:
  └─ Set sharing PIN (e.g., birthdate: DDMMYYYY)
  └─ Generate SHL + QR code
  └─ Optionally write NFC tag
  └─ Summary ready for emergency access
```

### 6.2 Emergency Access — Provider Side

```
Patient is unconscious, phone is locked
  │
  ├─→ Path A: QR on wallet card / wristband
  │     Provider scans QR with their phone camera
  │       └─ Browser opens web viewer
  │            └─ Enter PIN (birthdate, visible on ID card)
  │                 └─ View emergency summary
  │
  ├─→ Path B: NFC wristband / card
  │     Provider taps NFC tag with their phone
  │       └─ URL opens → same web viewer flow
  │
  ├─→ Path C: Lock Screen widget (if configured)
  │     Provider sees QR widget on patient's Lock Screen
  │       └─ Scan QR → same web viewer flow
  │
  └─→ Path D: Patient unlocks phone (if conscious)
        └─ Opens app → shows emergency summary natively
```

### 6.3 Routine Update

```
User receives notification: "Your APS is 6 months old"
  │
  └─→ Tap "Update now"
        └─ Re-import from ELGA / FHIR server / provider
        └─ Old SHL invalidated, new SHL generated
        └─ QR code updates automatically
        └─ NFC tag can be re-written with new URL
```

---

## 7. HealthKit-to-APS Mapping Layer (Phase 3)

Apple Health stores clinical records as generic FHIR R4 resources (US-origin coding
systems). The Austrian Patient Summary requires conformance to `AtAps*` profiles with
Austrian coding systems. This section defines the mapping layer that bridges the gap.

### 7.1 Pipeline Overview

```
┌──────────────────────────────────────────────────────────────────────┐
│                    HealthKit Clinical Records                         │
│   HKClinicalRecord → .fhirResource.data (raw FHIR R4 JSON)          │
└────────────────────────────┬─────────────────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│                 1. Resource Type Router                               │
│   Routes each FHIR resource to the appropriate section mapper        │
│   AllergyIntolerance → AllergyMapper                                 │
│   Condition          → ConditionMapper                               │
│   MedicationStatement/Request/Dispense → MedicationMapper            │
│   Procedure          → ProcedureMapper                               │
│   Immunization       → ImmunizationMapper                            │
│   Observation (vital)→ VitalSignMapper                               │
│   Observation (lab)  → LabResultMapper                               │
└────────────────────────────┬─────────────────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│              2. Terminology Mapper (per resource)                     │
│                                                                      │
│   Input code (e.g. RxNorm 860975) ──→ Lookup table ──→ Output code   │
│                                                                      │
│   Mapping tables:                                                    │
│   ┌──────────────────────────────────────────────────────┐           │
│   │ RxNorm          → ASP-Liste (Austrian meds)          │           │
│   │ ICD-10-CM       → ICD-10 BMG (Austrian variant)      │           │
│   │ CVX (vaccines)  → Austrian Impfplan codes             │           │
│   │ LOINC           → LOINC (often 1:1, subset filter)   │           │
│   │ SNOMED CT (US)  → SNOMED CT Austrian subset          │           │
│   └──────────────────────────────────────────────────────┘           │
│                                                                      │
│   Each mapping returns: { code, confidence, fallback }               │
│   Confidence: .exact | .equivalent | .approximate | .unmapped        │
└────────────────────────────┬─────────────────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│              3. Profile Conformance Transformer                      │
│                                                                      │
│   Adds required APS profile metadata:                                │
│   - meta.profile = "http://fhir.at/elga/aps/r4/StructureDefinition/│
│     AtAps[Resource]"                                                 │
│   - Required extensions (e.g. translation extensions for display)    │
│   - Must-support elements with defaults where safe                   │
│   - Removes US-specific extensions Apple may include                 │
└────────────────────────────┬─────────────────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│              4. Confidence Tagger                                     │
│                                                                      │
│   Tags each mapped resource with provenance + confidence:            │
│   - source: "apple-health" (vs "elga", "manual", "fhir-server")     │
│   - mappingConfidence: .exact / .equivalent / .approximate           │
│   - unmappedCodes: [codes that could not be mapped]                  │
│   - requiresReview: true/false                                       │
│                                                                      │
│   Resources with .approximate or .unmapped are flagged for           │
│   user review before inclusion in the APS.                           │
└────────────────────────────┬─────────────────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────────────────┐
│              5. APS Bundle Assembler                                  │
│                                                                      │
│   Assembles mapped resources into a valid AtApsBundle:               │
│   - Creates Composition with correct section structure               │
│   - Sets Composition.author to Patient (self-reported)               │
│   - Sets Composition.attester = none (not clinically verified)       │
│   - Adds "patient-reported" tag to Composition.meta                  │
│   - Bundles all section resources with proper references             │
└──────────────────────────────────────────────────────────────────────┘
```

### 7.2 Terminology Mapping Tables

| Source System | Target System | Strategy | Expected Coverage |
|---|---|---|---|
| **RxNorm** (US meds) | **ASP-Liste** (AT meds) | ATC code as pivot: RxNorm→ATC (via RxNorm REL), ATC→ASP-Liste (via ASP ATC field) | ~60-70% of common meds |
| **ICD-10-CM** (US conditions) | **ICD-10 BMG** (AT conditions) | Strip CM-specific suffixes; map 5-char CM→3-char BMG base. Exact match for shared stems. | ~80% (3-char level) |
| **SNOMED CT US** | **SNOMED CT AT subset** | Direct code match where AT subset includes the concept. GPS (Global Patient Set) as fallback. | ~70% |
| **CVX** (US vaccines) | **Austrian Impfplan** | Manual curated table (~50 common vaccines). CVX→ATC→Impfplan where direct map missing. | ~90% for standard vaccines |
| **LOINC** (labs) | **LOINC** (labs) | 1:1 — LOINC is international. Filter to Austrian lab panel subset. | ~95% |

**Pivot strategy for medications (the hardest mapping):**

```
Apple Health medication (RxNorm 860975 "Metformin 500mg tablet")
  │
  ├─→ Step 1: RxNorm → ATC via UMLS/RxNorm REST API lookup table
  │           RxNorm 860975 → ATC A10BA02 (metformin)
  │
  ├─→ Step 2: ATC → ASP-Liste via asp-liste code bank
  │           ATC A10BA02 → ASP entries for metformin products
  │           (multiple matches: pick closest strength/form)
  │
  └─→ Step 3: If no ASP match → keep original RxNorm code
              + add ATC as secondary coding
              + flag confidence = .approximate
              + tag requiresReview = true
```

### 7.3 Mapping Table Data Sources

| Table | Source | Format | Update frequency |
|---|---|---|---|
| RxNorm→ATC | [NIH RxNorm API](https://rxnav.nlm.nih.gov/REST) `rxcui/{id}/property?propName=ATC` | REST/JSON | Ship static snapshot, refresh quarterly |
| ATC→ASP-Liste | `code_banks/asp-liste.json` (scraped from termgit.elga.gv.at) | JSON | Already in aps-testdata-gen; copy here |
| ICD-10-CM→BMG | [BfArM ClaML](https://www.bfarm.de/EN/Code-systems/Classifications/ICD/ICD-10-GM/) + [BMG Katalog](https://www.sozialministerium.at) | CSV | Annual (ICD updates yearly) |
| CVX→Impfplan | Manual curation based on [CDC CVX list](https://www2a.cdc.gov/vaccines/iis/iisstandards/vaccines.asp?rpt=cvx) + Austrian Impfplan | JSON | Annual |
| SNOMED US→AT | [SNOMED International browser](https://browser.ihtsdotools.org/) AT edition diff | JSON | Biannual (SNOMED release cycle) |

### 7.4 Confidence Levels and User Review

```swift
enum MappingConfidence {
    case exact       // code exists in target system with identical meaning
    case equivalent  // different code, clinically equivalent meaning
    case approximate // closest match, may lose specificity (e.g. ICD 5→3 char)
    case unmapped    // no mapping found, original code preserved
}

struct MappedResource {
    let resource: FHIRResource       // the transformed FHIR resource
    let source: DataSource           // .appleHealth, .elga, .manual, .fhirServer
    let confidence: MappingConfidence
    let originalCoding: Coding?      // preserved original code for transparency
    let requiresReview: Bool         // true if approximate or unmapped
}
```

**UI behavior by confidence:**

| Confidence | Included in APS? | User sees | Action needed |
|---|---|---|---|
| `.exact` | Yes, automatically | Green checkmark | None |
| `.equivalent` | Yes, automatically | Blue info icon, shows both codes | None (can review) |
| `.approximate` | Pending review | Yellow warning, shows mapping rationale | User confirms or corrects |
| `.unmapped` | Not included | Red flag, shows original code | User can add manually or skip |

### 7.5 Merge Modes

Two distinct use cases for combining Apple Health data with an APS:

**Mode A: "Fill Gaps" (no existing APS)**

When the user has no APS yet, generate a draft from Apple Health data alone.

```
Apple Health records
  │
  ├─→ Map all resources through pipeline (§7.1)
  ├─→ Assemble into AtApsBundle
  ├─→ Mark Composition.author = Patient (self-reported)
  ├─→ Add Composition.meta.tag = "patient-reported"
  ├─→ Present all .approximate/.unmapped items for review
  └─→ Store as draft APS (clearly labeled as not clinically verified)
```

**Mode B: "Enrich" (existing APS from ELGA or provider)**

When the user already has a clinically authored APS, show Apple Health data as
supplementary — never silently overwrite clinical data.

```
Existing APS (from ELGA/provider)    Apple Health records
         │                                    │
         ▼                                    ▼
    ┌─────────┐                    ┌──────────────────┐
    │ Current  │                   │ Mapped resources  │
    │ sections │                   │ (through pipeline)│
    └────┬─────┘                   └────────┬──────────┘
         │                                  │
         └──────────┬───────────────────────┘
                    ▼
         ┌─────────────────────┐
         │  Diff Engine         │
         │                     │
         │  For each AH item:  │
         │  - Match by code?   │
         │    → Skip (exists)  │
         │  - No match?        │
         │    → Show as "new"  │
         │  - Conflict?        │
         │    → Show both,     │
         │      user decides   │
         └─────────┬───────────┘
                   ▼
         ┌─────────────────────┐
         │  Review Screen       │
         │                     │
         │  "Apple Health has   │
         │   3 items not in     │
         │   your APS:"         │
         │  ☐ Ibuprofen 400mg  │
         │  ☐ COVID Booster    │
         │  ☐ Vitamin D (lab)  │
         │                     │
         │  [Add selected]     │
         └─────────────────────┘
```

**Merge rules:**

| Scenario | Behavior |
|---|---|
| Same resource, same code | Skip — APS version is authoritative |
| Same resource, different code (e.g. both "metformin" but different coding) | Show conflict, user picks |
| New item only in Apple Health | Show as suggestion, user opts in |
| Item in APS but not in Apple Health | Keep — Apple Health may be incomplete |
| Apple Health item with `.unmapped` confidence | Show but don't auto-add |

### 7.6 File Structure (Mapping Layer)

```
Services/
├── HealthKitBridge.swift              — HKClinicalRecord queries
├── Mapping/
│   ├── ResourceRouter.swift           — routes FHIR types to mappers
│   ├── TerminologyMapper.swift        — code system translation engine
│   ├── ProfileTransformer.swift       — adds AtAps profile conformance
│   ├── ConfidenceTagger.swift         — tags resources with provenance
│   ├── APSBundleAssembler.swift       — assembles final AtApsBundle
│   ├── DiffEngine.swift               — compares AH data vs existing APS
│   └── Mappers/
│       ├── AllergyMapper.swift        — AllergyIntolerance mapping
│       ├── ConditionMapper.swift      — Condition mapping
│       ├── MedicationMapper.swift     — MedicationStatement mapping
│       ├── ProcedureMapper.swift      — Procedure mapping
│       ├── ImmunizationMapper.swift   — Immunization mapping
│       ├── VitalSignMapper.swift      — vital sign Observation mapping
│       └── LabResultMapper.swift      — lab result Observation mapping
├── MappingTables/
│   ├── rxnorm-to-atc.json            — RxNorm→ATC lookup (~5k entries)
│   ├── atc-to-asp.json               — ATC→ASP-Liste (from code_banks)
│   ├── icd10cm-to-bmg.json           — ICD-10-CM→BMG base codes
│   ├── cvx-to-impfplan.json          — CVX→Austrian vaccine codes
│   └── snomed-us-to-at.json          — SNOMED US→AT subset filter
```

### 7.7 Provenance and Labeling

Any APS that includes Apple Health data must be clearly distinguished from
a clinically authored APS:

| Field | Clinically authored APS | Apple Health-derived APS |
|---|---|---|
| `Composition.author` | Practitioner / Organization | Patient (self-reported) |
| `Composition.attester` | Practitioner (attested) | None |
| `Composition.meta.tag` | (none) | `patient-reported` |
| `Composition.title` | "Patient Summary" | "Patient Summary (Entwurf)" |
| Emergency card display | Standard header | Yellow banner: "Selbstberichtet — nicht ärztlich verifiziert" |

This ensures emergency responders can assess data trustworthiness at a glance.

---

## 8. Emergency Summary Screen Design

### 7.1 Layout — "Five-Second Rule"

The emergency view must convey critical info within 5 seconds of opening.

```
┌─────────────────────────────────────────┐
│  ⚕ APS NOTFALLKARTE                    │
│─────────────────────────────────────────│
│  Max Mustermann                         │
│  geb. 15.03.1958 (68 J.) · männlich    │
│  SVNr: 1234 150358                      │
│─────────────────────────────────────────│
│                                         │
│  ⚠ ALLERGIEN                           │
│  ┌─────────────────────────────────────┐│
│  │ Penicillin         Anaphylaxie     ││
│  │ Latex              Hautausschlag   ││
│  └─────────────────────────────────────┘│
│                                         │
│  💊 MEDIKAMENTE                        │
│  ┌─────────────────────────────────────┐│
│  │ Metformin 850mg    2x täglich      ││
│  │ Ramipril 5mg       1x täglich      ││
│  │ Eliquis 5mg        2x täglich      ││
│  └─────────────────────────────────────┘│
│                                         │
│  🔴 AKTIVE DIAGNOSEN                   │
│  ┌─────────────────────────────────────┐│
│  │ Diabetes mellitus Typ 2            ││
│  │ Arterielle Hypertonie              ││
│  │ Vorhofflimmern                     ││
│  └─────────────────────────────────────┘│
│                                         │
│  🔧 IMPLANTATE                         │
│  ┌─────────────────────────────────────┐│
│  │ Herzschrittmacher (seit 2024)      ││
│  └─────────────────────────────────────┘│
│                                         │
│  ▼ Eingriffe (3)                       │
│  ▼ Impfungen (7)                       │
│  ▼ Laborwerte                          │
│                                         │
│  Erstellt: 15.03.2026 · Quelle: AKH   │
│  [QR teilen]  [NFC schreiben]          │
└─────────────────────────────────────────┘
```

### 7.2 Design Rules

- **Allergies always first** (red accent) — highest criticality
- **Medications second** — drug interaction risk
- **Active conditions third** — treatment context
- **Devices fourth** — MRI/imaging contraindications
- **Everything else collapsible** — expandable sections for detail
- **German primary**, English secondary labels (for cross-border use)
- **High contrast, large fonts** — readable in poor lighting (ambulance)
- **No scrolling for top 4 sections** on standard iPhone screen

---

## 9. Web Viewer Architecture

The web viewer is what emergency providers see after scanning the QR code.
It must work on any device, any browser, without installation.

### 8.1 Architecture

```
Static site (hosted on CDN, e.g., Cloudflare Pages / Vercel / GitHub Pages)
├── index.html          — SHL decoder + PIN prompt
├── viewer.js           — FHIR Bundle parser + renderer
├── crypto.js           — AES-256-GCM decryption (Web Crypto API)
├── style.css           — emergency-optimized layout
├── i18n/
│   ├── de.json         — German labels
│   ├── en.json         — English labels
│   └── ...             — other EU languages
└── sw.js               — Service Worker for offline caching
```

### 8.2 Flow

```
1. User scans QR → browser opens:
   https://aps-viewer.example.com/#shlink://<base64url_payload>

2. JavaScript extracts the SHL manifest from the URL fragment
   (fragment never sent to server — stays client-side)

3. If flag "P": prompt for PIN

4. Fetch encrypted bundle from manifest.url
   (or decode from SHC if embedded)

5. Decrypt with AES-256-GCM key from manifest

6. Parse FHIR Bundle JSON client-side

7. Render emergency summary (same layout as native app)

8. All processing happens in the browser — no data sent to any server
```

### 8.3 Privacy Model

- The AES key is in the URL **fragment** (after `#`) — never sent to the server
- The server only stores encrypted blobs — cannot read the data
- PIN adds a second factor (key derivation from PIN + manifest key)
- Expiry timestamps prevent indefinite access
- The patient controls sharing by generating/revoking SHL links

---

## 10. Technology Stack

### 9.1 iOS App

| Layer | Technology |
|---|---|
| UI Framework | SwiftUI (iOS 16+) |
| Data Layer | SwiftData / CoreData |
| FHIR Parsing | Custom lightweight parser (Bundle → EmergencySummary) |
| Encryption | CryptoKit (AES-GCM, SHA-256) |
| QR Generation | CoreImage CIQRCodeGenerator |
| NFC | CoreNFC (NDEF URL records) |
| HealthKit | HKClinicalType queries (Phase 3) |
| Widgets | WidgetKit (Phase 2) |
| Watch | WatchKit + WatchConnectivity (Phase 2) |
| Networking | URLSession (for FHIR server import) |
| Auth | ASWebAuthenticationSession (SMART on FHIR OAuth) |

### 9.2 Web Viewer

| Layer | Technology |
|---|---|
| Hosting | Static site on CDN (Cloudflare Pages / GitHub Pages) |
| Crypto | Web Crypto API (SubtleCrypto) |
| Rendering | Vanilla JS + HTML (no framework, minimize load time) |
| Offline | Service Worker cache |
| i18n | JSON translation files |
| QR scanning | Built-in camera (no JS QR library needed — the URL opens directly) |

### 9.3 SHL Backend (minimal)

| Layer | Technology |
|---|---|
| Storage | S3-compatible object store (encrypted blobs) |
| API | Single endpoint: `GET /shl/{id}` → return encrypted blob |
| Hosting | Serverless function (Cloudflare Worker / AWS Lambda) |
| Alternative | No backend needed if using SHC (fully embedded in QR) |

---

## 11. Phased Delivery Plan

### Phase 1 — MVP: Emergency Card (4-6 weeks)

**Goal:** A working app that imports an APS file and generates a shareable
emergency QR code.

| Task | Effort | Priority |
|---|---|---|
| FHIR Bundle parser (JSON → EmergencySummary) | 3 days | P0 |
| Native emergency summary SwiftUI view | 3 days | P0 |
| APS file import (from Files app / AirDrop) | 2 days | P0 |
| SHL encryption + QR code generation | 3 days | P0 |
| Web viewer (SHL decoder + emergency renderer) | 5 days | P0 |
| SHL backend (single GET endpoint for encrypted blobs) | 2 days | P0 |
| PIN setup and verification | 1 day | P0 |
| NFC tag writing (NDEF URL) | 1 day | P1 |
| Printable wallet card (PDF generation with QR) | 1 day | P1 |
| Basic settings + data management | 2 days | P1 |
| App Store submission + privacy policy | 2 days | P0 |
| **Total** | **~25 days** | |

**Input:** APS Bundles from the test data generator (this repo).
**Output:** Working app + hosted web viewer.

### Phase 2 — Rich Client (4-6 weeks)

| Task | Effort |
|---|---|
| Lock Screen widget (QR code display) | 3 days |
| Apple Watch companion app | 5 days |
| SHC offline QR (embedded encrypted subset) | 3 days |
| Multi-language web viewer (DE, EN, IT, FR, HR, HU, SK, CZ, SI) | 3 days |
| Update notifications (APS age tracking) | 2 days |
| Family mode (store summaries for dependents/children) | 3 days |
| Share via AirDrop / Messages | 1 day |
| Accessibility audit (VoiceOver, Dynamic Type) | 2 days |

### Phase 3 — Apple Health Integration (6-8 weeks)

| Task | Effort |
|---|---|
| HealthKit Clinical Records read (HKClinicalType) | 3 days |
| HealthKit-to-APS mapping layer (see §7) | 8 days |
| Terminology mapping tables (RxNorm→ASP, ICD-10-CM→BMG, LOINC→AT) | 5 days |
| Merge logic — two modes: "fill gaps" and "enrich" (see §7.5) | 5 days |
| Mapping confidence UI (user reviews flagged items) | 3 days |
| SMART on FHIR client (connect to any FHIR server) | 5 days |
| $summary operation support (auto-generate APS from server) | 2 days |

### Phase 4 — ELGA Integration (6-12 weeks, dependent on ELGA API access)

| Task | Effort |
|---|---|
| ELGA patient portal OAuth integration | 4 weeks |
| Automated APS refresh from ELGA | 2 weeks |
| MyHealth@EU cross-border readiness | TBD (regulatory dependency) |

---

## 12. Security & Privacy

### 11.1 Data Protection

| Aspect | Approach |
|---|---|
| Storage encryption | AES-256 via iOS Data Protection (NSFileProtectionComplete) |
| Keychain | SHL keys and PIN hash stored in iOS Keychain |
| SHL encryption | AES-256-GCM per SMART Health Links spec |
| PIN | Not stored in plaintext; bcrypt hash for verification |
| Biometrics | Face ID / Touch ID to open app (configurable) |
| Server-side | Zero-knowledge — server stores encrypted blobs only |
| Expiry | SHL links expire after configurable period (default: 1 year) |
| Revocation | Patient can revoke any SHL link from the app |
| Audit log | Local log of when SHL was accessed (if server-mediated) |

### 11.2 GDPR / Austrian Data Protection

- All health data stays on device by default (no cloud sync)
- SHL server stores only encrypted blobs — cannot access content
- Patient controls all sharing decisions
- Data deletion: patient can delete all data from within the app
- Privacy policy must be clear about what data is stored and where
- No analytics on health data
- Austrian DSB (Datenschutzbehörde) notification may be required

### 11.3 Threat Model

| Threat | Mitigation |
|---|---|
| Phone stolen | iOS Data Protection encrypts storage when locked |
| QR code photographed | PIN required to decrypt; expiry limits window |
| NFC tag cloned | Same PIN protection; expiry; revocation |
| Web viewer compromised | Key in URL fragment never reaches server; CSP headers |
| SHL server breached | Zero-knowledge — encrypted blobs are useless without key |
| Man-in-middle | HTTPS everywhere; key in fragment not transmitted |

---

## 13. Regulatory Considerations

### 12.1 Medical Device Classification

- The app **displays** health data but does not **interpret** or provide
  clinical decision support → likely **not** a medical device under MDR
  (EU Medical Device Regulation 2017/745)
- Similar to Apple's Health app or Medical ID — informational display
- Consult with a regulatory specialist before final determination
- If classified as Class I medical device: self-certification + CE marking

### 12.2 EHDS Alignment

- **EHDS Regulation (EU) 2025/327** mandates Patient Summary exchange by 2029
- Building on IPS/APS format ensures forward compatibility
- The app could eventually become a **citizen-facing gateway** to MyHealth@EU
- Consider alignment with the **EHDS Secondary Use** provisions for research opt-in

### 12.3 App Store Review

- HealthKit entitlement requires Apple review team approval
- Must explain clearly why each HealthKit data type is needed
- Health-related apps must provide accurate information
- Must include a disclaimer that the app is not a substitute for professional
  medical advice
- Privacy nutrition labels must declare all data types collected

---

## 14. Testing Strategy

### 13.1 Test Data

The APS test data generator (this repo: `aps-testdata-gen`) provides:
- 7 clinical scenarios (T1 minimal → T7 maximum)
- 10,000+ valid bundles generated in ~1.3 seconds
- All bundles validated against the official APS IG profiles
- Realistic Austrian names, addresses, SSN formats, medical codes

```bash
# Generate test bundles for the app
./generate.sh -n 100 --seed 42

# Validate
./validator/server.sh
./validator/validate-server.sh ./output
```

### 13.2 Test Matrix

| Test | Tool | Phase |
|---|---|---|
| FHIR parser unit tests | XCTest | MVP |
| SHL encryption round-trip | XCTest | MVP |
| QR encode → scan → web viewer → display | Manual + UI tests | MVP |
| NFC write → tap → web viewer | Manual | MVP |
| Web viewer on iOS Safari, Chrome, Firefox | BrowserStack | MVP |
| Web viewer on Android Chrome | BrowserStack | MVP |
| HealthKit mock data import | XCTest + HealthKit simulator | Phase 3 |
| Accessibility (VoiceOver, Dynamic Type) | Manual + accessibility inspector | Phase 2 |
| Performance (large T7 bundles, 90KB) | XCTest + Instruments | MVP |
| Offline web viewer (airplane mode) | Manual | MVP |

---

## 15. Open Questions

| # | Question | Impact | Status |
|---|---|---|---|
| 1 | Does ELGA expose a patient-facing FHIR API for APS download? | Phase 4 scope | To research |
| 2 | Will Apple approve a Lock Screen widget showing a QR code? | Phase 2 feasibility | To verify with Apple guidelines |
| 3 | What is the maximum NDEF URL payload for iOS NFC writing? | NFC tag selection | ~8 KB for NTAG216 |
| 4 | Should the web viewer be self-hosted or use an existing IPS viewer? | Build vs. fork decision | To evaluate IPSviewer fork |
| 5 | Is the app a medical device under MDR? | Regulatory path | Needs legal review |
| 6 | Can SHC fit a meaningful APS subset in a single QR? | Offline emergency access | ~2.9 KB limit, test with real data |
| 7 | Multi-patient support (family/children)? | Phase 2 scope | Design needed |
| 8 | How to handle APS updates (new data from ELGA)? | Data freshness UX | Design needed |
| 9 | Should the app support IPS (international) in addition to APS (Austrian)? | Market scope | Strategic decision |

---

## 16. Success Metrics

| Metric | Target | How measured |
|---|---|---|
| Time from QR scan to readable summary | < 3 seconds | Web viewer performance test |
| APS import success rate | 100% for valid bundles | Automated test with 10k bundles |
| QR scan success rate (various lighting) | > 95% | Manual testing |
| Web viewer language coverage | DE + EN at MVP | Translation file completeness |
| App Store approval | First submission | Apple review |
| Monthly active users (6 months post-launch) | 1,000+ | App Store Connect analytics |

---

## 17. References

### Specifications
- [FHIR R4](https://www.hl7.org/fhir/R4/)
- [International Patient Summary (IPS)](https://www.hl7.org/fhir/uv/ips/)
- [Austrian Patient Summary (APS)](https://fhir.hl7.at/elga/aps/r4/1.0.0)
- [SMART Health Links](https://docs.smarthealthit.org/smart-health-links/spec/)
- [SMART Health Cards](https://spec.smarthealth.cards/)
- [EHDS Regulation (EU) 2025/327](https://health.ec.europa.eu/ehealth-digital-health-and-care/european-health-data-space-regulation-ehds_en)

### Apple Developer
- [HealthKit Clinical Records](https://developer.apple.com/documentation/healthkit/accessing-health-records)
- [HKFHIRResourceType](https://developer.apple.com/documentation/healthkit/hkfhirresourcetype)
- [WidgetKit](https://developer.apple.com/documentation/widgetkit)
- [CoreNFC](https://developer.apple.com/documentation/corenfc)
- [App Review Guidelines — Health](https://developer.apple.com/app-store/review/guidelines/#health-and-health-research)

### Open Source
- [IPSviewer](https://github.com/jddamore/IPSviewer) — IPS document viewer (web)
- [HealthKitOnFHIR](https://github.com/StanfordBDHG/HealthKitOnFHIR) — HealthKit → FHIR (Swift)
- [Spezi Framework](https://github.com/StanfordBDHG) — FHIR digital health app framework (Swift)
- [CommonHealth IPS](https://www.commonhealth.org/international-patient-summary) — Android IPS viewer
- [WHO SMART IPS Pilgrimage](https://smart.who.int/ips-pilgrimage/) — QR-based IPS at scale

### Related
- [Austria MyHealth@EU](https://www.gesundheit.gv.at/en/service/my-health-eu.html)
- [ELGA Portal](https://www.elga.gv.at/)

---

## Appendix A: Project Structure (proposed)

```
aps-notfall-ios/
├── App/
│   ├── APSNotfallApp.swift          — app entry point
│   ├── Models/
│   │   ├── EmergencySummary.swift    — parsed summary model
│   │   ├── FHIRParser.swift          — Bundle JSON → EmergencySummary
│   │   └── StoredSummary.swift       — CoreData/SwiftData model
│   ├── Views/
│   │   ├── EmergencyCardView.swift   — main emergency display
│   │   ├── QRCodeView.swift          — QR code display + share
│   │   ├── ImportView.swift          — file import flow
│   │   ├── SettingsView.swift        — PIN, expiry, NFC
│   │   └── SectionDetailView.swift   — expandable section detail
│   ├── Services/
│   │   ├── SHLGenerator.swift        — SMART Health Link creation
│   │   ├── CryptoService.swift       — AES-GCM encryption
│   │   ├── NFCWriter.swift           — CoreNFC tag writing
│   │   ├── HealthKitBridge.swift     — Apple Health import (Phase 3)
│   │   └── Mapping/                 — HealthKit→APS mapping layer (§7)
│   │       ├── ResourceRouter.swift
│   │       ├── TerminologyMapper.swift
│   │       ├── ProfileTransformer.swift
│   │       ├── ConfidenceTagger.swift
│   │       ├── APSBundleAssembler.swift
│   │       ├── DiffEngine.swift
│   │       ├── Mappers/             — per-resource-type mappers
│   │       └── MappingTables/       — JSON lookup tables
│   └── Widgets/
│       └── EmergencyWidget.swift     — Lock Screen widget (Phase 2)
├── Watch/
│   └── EmergencyWatchView.swift      — watchOS companion (Phase 2)
├── WebViewer/
│   ├── index.html                    — SHL decoder + renderer
│   ├── viewer.js                     — FHIR parser + display
│   ├── crypto.js                     — AES-GCM decryption
│   ├── style.css                     — emergency layout
│   ├── i18n/de.json                  — German translations
│   ├── i18n/en.json                  — English translations
│   └── sw.js                         — Service Worker for offline
├── Tests/
│   ├── FHIRParserTests.swift         — parser tests with generator output
│   ├── SHLRoundTripTests.swift       — encrypt → QR → decrypt → verify
│   └── WebViewerTests/               — Playwright/Cypress browser tests
└── TestData/
    └── (symlink to aps-testdata-gen/output/)
```

---

## Appendix B: Technical Research Findings

The following details were gathered from primary source documentation and validated
against current (March 2026) specifications.

### B.1 SMART Health Links — Protocol Details

**QR payload structure:**
```
shlink:/<base64url-encoded JSON>

JSON contains:
{
  "url":   "https://server.example.com/shl/{id}",  // manifest endpoint
  "key":   "<43-char base64url, 32 random bytes>",  // AES-256-GCM decryption key
  "exp":   1735689600,                               // optional expiry (epoch seconds)
  "flag":  "LP",                                     // L=long-term, P=passcode-required, U=direct-file
  "label": "APS Notfallkarte"                        // optional human label
}
```

**Encryption:** JWE compact serialization, `"alg": "dir"`, `"enc": "A256GCM"`.
Optional `"zip": "DEF"` for DEFLATE compression before encryption.

**Flow:**
1. Scanner decodes `shlink:/` payload from QR
2. POSTs to manifest `url` with recipient identity (+ passcode if `P` flag)
3. Server returns `{ "files": [{ "location": "https://..." }] }`
4. Scanner fetches each file, decrypts with embedded key
5. All data rendered client-side — key is in URL fragment, never sent to server

**QR size:** Typically under 500 characters (just a pointer + key). No limit on actual
data since it's server-hosted. Fits comfortably in a single QR code.

**Libraries:**
- JS: [smart-on-fhir/health-cards-dev-tools](https://github.com/smart-on-fhir/health-cards-dev-tools) — validates SHC/SHL, includes `shl-server`
- JS: [jembi/smart-health-links-portal](https://github.com/jembi/smart-health-links-portal) — Next.js SHL sharing portal
- Swift/Python: No dedicated libraries exist yet. Implement directly with CryptoKit (iOS) or `cryptography` (Python) — AES-GCM is standard.

**Spec:** [docs.smarthealthit.org/smart-health-links/spec/](https://docs.smarthealthit.org/smart-health-links/spec/)

### B.2 SMART Health Cards vs SHL

| | SHC (embedded) | SHL (server-hosted) |
|---|---|---|
| Data location | Inside QR code (JWS signed, deflate compressed) | On server (AES-256-GCM encrypted) |
| Offline | Yes | No (needs network at scan time) |
| Max data | ~2.9 KB per QR (1195 JWS chars), multi-QR for more | Unlimited |
| Full APS? | No (~25 KB APS won't fit) | Yes |
| Signing | ES256 (ECDSA P-256), issuer publishes JWKS | AES-GCM (symmetric, key in URL) |
| Best for | Vaccination cards, small lab results | Full patient summaries (IPS/APS) |

**Recommendation:** Use **SHL** as primary (full APS). Optionally generate an SHC for
a critical-only subset (allergies + medications + conditions) as offline fallback.

### B.3 Apple HealthKit Clinical Records API

**Swift API:**
```swift
let store = HKHealthStore()
let type = HKObjectType.clinicalType(forIdentifier: .allergyRecord)!
let query = HKSampleQuery(sampleType: type, predicate: nil,
    limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, samples, _ in
    guard let records = samples as? [HKClinicalRecord] else { return }
    for record in records {
        let fhirJSON = record.fhirResource?.data    // Raw FHIR JSON (Data)
        let type = record.fhirResource?.resourceType // HKFHIRResourceType
    }
}
store.execute(query)
```

**Supported FHIR resource types** (`HKFHIRResourceType`):
`allergyIntolerance`, `condition`, `coverage`, `diagnosticReport`,
`documentReference`, `immunization`, `medicationDispense`, `medicationOrder`,
`medicationRequest`, `medicationStatement`, `observation`, `procedure`

**Required entitlements:**
- `com.apple.developer.healthkit` — base HealthKit
- `com.apple.developer.healthkit.access` with `["health-records"]` — clinical records
- `NSHealthClinicalHealthRecordsShareUsageDescription` in Info.plist

Supports **FHIR R4** (4.0.1) and DSTU2. Read-only. Apple presents a consent UI
where the user selects which institutions and record types to share.

### B.4 iOS Lock Screen Widgets

| Widget family | Size | Use case |
|---|---|---|
| `accessoryCircular` | ~50x50 pt | Medical symbol icon → tap to open app |
| `accessoryRectangular` | ~160x55 pt | Short text summary → tap to open app |
| `accessoryInline` | Single line text | "APS: 2 Allergien, 3 Medikamente" |

**QR on Lock Screen:** Not practical — too small to scan at `accessoryRectangular`
resolution. Use as a **tap-to-launch** shortcut instead. User taps widget → app
opens → shows full-screen QR code.

**Interaction:** Tap only (no buttons/scrolling on Lock Screen widgets). Use
`.widgetURL(URL)` for deep linking into the app's QR display view.

### B.5 Apple Watch

- **Medical ID (side button hold):** System-controlled. Third-party apps **cannot**
  inject data into the Medical ID emergency screen.
- **Complications:** Third-party apps can provide WidgetKit complications on watch
  faces. Tapping opens the Watch app → can show QR or key health summary.
- **Recommendation:** Provide a complication with a medical symbol. Tapping opens
  the Watch app showing the emergency summary. The Watch screen is too small for
  a scannable QR, so display text-based summary instead.

### B.6 NFC Tag Specifications

| NFC Chip | Memory | Max URL length | Price/unit |
|---|---|---|---|
| NTAG213 | 144 bytes | ~136 chars | ~€0.15 |
| **NTAG215** | **504 bytes** | **~488 chars** | **~€0.25** |
| NTAG216 | 888 bytes | ~868 chars | ~€0.40 |

**SHL URL length:** Typically 200-400 characters. **NTAG215 is the minimum safe choice.**

**iOS NFC writing** (CoreNFC, iOS 13+):
```swift
let payload = NFCNDEFPayload.wellKnownTypeURIPayload(
    string: "https://aps-viewer.example.com/#shlink:/...")!
let message = NFCNDEFMessage(records: [payload])
tag.writeNDEF(message) { error in ... }
```

Required: `Near Field Communication Tag Reading` capability, `NFCReaderUsageDescription`
in Info.plist. Background tag reading (tap without opening app first) requires
iPhone XS/XR or later.

### B.7 Key Swift Libraries

| Library | Purpose | Use in this app |
|---|---|---|
| [apple/FHIRModels](https://github.com/apple/FHIRModels) | Official Apple FHIR R4/R5 Swift models | Parse APS Bundle JSON |
| [StanfordBDHG/HealthKitOnFHIR](https://github.com/StanfordBDHG/HealthKitOnFHIR) | HealthKit → FHIR conversion | Phase 3: merge Apple Health data |
| CryptoKit (built-in) | AES-GCM, SHA-256 | SHL encryption/decryption |
| CoreImage (built-in) | QR code generation | CIQRCodeGenerator |
| CoreNFC (built-in) | NFC tag read/write | NDEF URL records |

### B.8 ELGA Patient Portal — Current State

**No patient-facing FHIR API exists.** ELGA is document-oriented (HL7 CDA R2)
with IHE XDS repositories. Patients access data via the web portal at
[gesundheit.gv.at](https://www.gesundheit.gv.at) using ID Austria authentication.

**Implication for the app:** Phase 4 ELGA integration depends on a future FHIR
gateway. For MVP, patients import APS bundles via:
- File import (AirDrop, Files app, email attachment)
- QR scan from a provider who generated the APS
- Connection to a FHIR server that supports `$summary`

A [2022 research paper](https://www.researchgate.net/publication/360741867) describes
CDA-to-FHIR mapping for generating IPS from ELGA data — this could inform a future
server-side conversion layer.

### B.9 App Store Review — Health Apps

**Key requirements:**
- Health data must **not** be used for advertising, marketing, or data mining
- Health data must **not** be sold to data brokers or stored in iCloud
- Privacy policy required; App Privacy nutrition labels must declare "Health & Fitness"
- `NSHealthClinicalHealthRecordsShareUsageDescription` must clearly explain why
  clinical records are accessed
- App must include disclaimer: not a substitute for professional medical advice
- If classified as medical device: CE marking required in EU (unlikely for display-only app)

**Ref:** [App Review Guidelines §5.1.3](https://developer.apple.com/app-store/review/guidelines/#health-and-health-research)

---

## Appendix C: Key Technology Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Sharing protocol | **SHL** (not SHC) | Full APS support; SHC limited to ~2.9 KB |
| FHIR parsing | **apple/FHIRModels** | Official Apple library, Swift Package |
| Lock Screen widget | Tap-to-launch (not QR display) | QR too small to scan at widget resolution |
| Apple Watch | Complication → text summary | Screen too small for QR; can't inject into Medical ID |
| NFC tag | **NTAG215** (504 bytes) | SHL URLs fit; good price/capacity balance |
| ELGA integration | Manual import for MVP | No patient FHIR API exists yet |
| Apple Health mapping | ATC as pivot code for meds; confidence tagging | No direct RxNorm→ASP path; ATC is international bridge |
| Apple Health merge | Two modes: "fill gaps" + "enrich" | Never silently overwrite clinical data |
| Patient-reported labeling | Yellow banner + meta tag | Emergency responders must assess data trustworthiness |
| Web viewer | Static site, no backend for viewer | Client-side decryption; zero-knowledge |
| SHL backend | Minimal blob store | Single `GET /shl/{id}` endpoint; serverless |

---

## Appendix D: Glossary

| Term | Definition |
|---|---|
| **APS** | Austrian Patient Summary — Austria's national FHIR patient summary profile |
| **IPS** | International Patient Summary — the international base standard APS builds on |
| **FHIR** | Fast Healthcare Interoperability Resources — HL7's modern healthcare data standard |
| **SHL** | SMART Health Links — protocol for sharing encrypted health data via URL/QR |
| **SHC** | SMART Health Cards — self-contained signed health data in QR codes |
| **ELGA** | Elektronische Gesundheitsakte — Austria's national electronic health record system |
| **EHDS** | European Health Data Space — EU regulation for cross-border health data exchange |
| **MDR** | Medical Device Regulation (EU 2017/745) |
| **NDEF** | NFC Data Exchange Format — standard payload format for NFC tags |
| **SNOMED CT** | Systematized Nomenclature of Medicine — international clinical terminology |
