# Podcast: Your Health Data in Your Pocket — Can Austria's Patient Summary Save Your Life?

**Format:** Two hosts, conversational
**Duration:** ~18 minutes
**Host A:** Alex (tech/engineering perspective)
**Host B:** Sam (healthcare/user perspective)

---

## [INTRO — 0:00]

**Alex:** Welcome back to *Health Data Decoded*. I'm Alex.

**Sam:** And I'm Sam. Today we're tackling a question that might actually save someone's life one day: what happens when you're unconscious in a foreign country, and the paramedic needs to know your allergies, your medications, your medical history — right now?

**Alex:** Right. Not in five minutes. Not after calling your GP back in Vienna. *Right now*, on their phone, while you're on the ground.

**Sam:** And the wild thing is — technically, this data already exists. Austria has been building something called the *Austrian Patient Summary* — a structured, digital, standardized snapshot of your most critical health information. The question is: how do we get it from a hospital database to the paramedic's hands in sixty seconds?

**Alex:** That's what we're digging into today. The tech is called FHIR — Fast Healthcare Interoperability Resources — and there's a very real path from where we are now to a world where your phone carries your medical emergency card in a format any doctor on Earth can read.

---

## [SEGMENT 1: What is the Austrian Patient Summary? — 1:30]

**Sam:** OK, let's start with the basics. What exactly is this Patient Summary?

**Alex:** Think of it as the *executive summary* of your medical record. It's not your full history — it's the *critical stuff* a new doctor needs when they see you for the first time. Austria calls their version the *AT APS* — Austrian Patient Summary. It's built on an international standard called IPS — the International Patient Summary.

**Sam:** And what's actually in it?

**Alex:** Five mandatory sections. And this is really well thought out — it's the five things that, if a doctor doesn't know them, someone could die.

**Sam:** That's... a good filter.

**Alex:** Right? So: number one — your active medical problems. Diabetes, heart disease, whatever is currently going on. Number two — allergies and intolerances. Are you allergic to penicillin? Latex? Shellfish? Number three — current medications. What are you taking? What could interact with something they're about to give you?

**Sam:** Those three alone could prevent most medication errors.

**Alex:** Exactly. Then number four — past procedures. Have you had a coronary bypass? A hip replacement? And number five — medical devices. Do you have a pacemaker? Because that changes everything about what imaging they can do.

**Sam:** So five sections, always present. Even if you have no allergies, the section is there saying "no known allergies" — because "no data" and "checked, nothing found" are very different things in an emergency.

**Alex:** Precisely. And then there are eleven optional sections — immunizations, lab results, vital signs, pregnancy status, advance directives, a care plan. A full summary can have all sixteen sections. In our testing, a minimal one is about 5 kilobytes. A maximal one is about 90 kilobytes. We're talking about something that fits in a QR code.

---

## [SEGMENT 2: The Apple Health Question — 4:30]

**Sam:** Now, the obvious question. I have an iPhone. I have Apple Health. It already knows my heart rate, my steps, my sleep. Can it just... show this?

**Alex:** This is where it gets interesting — and a little frustrating. Apple Health *does* support FHIR. Since iOS 11.3, you can connect to a hospital's FHIR server and pull your clinical records — conditions, allergies, immunizations, lab results — right into the Health app.

**Sam:** So it works?

**Alex:** It works for *pulling data from a hospital*. But here's the catch: Apple Health can't import an arbitrary patient summary document. It only connects to registered healthcare providers via a protocol called SMART on FHIR. You can't just hand it a file and say "here's my Austrian Patient Summary."

**Sam:** So it's a pull model, not a push model.

**Alex:** Right. And there are gaps in what it supports. Apple has no concept of a MedicationStatement — which is what the APS uses for current medications. Apple has MedicationRequest, which is a prescription, not quite the same thing. And the whole *structure* of the APS — a Composition with sections, a document Bundle — Apple Health has no equivalent. It's a flat list of records, not a structured clinical document.

**Sam:** So even if you could get the data in, you'd lose the organization that makes it useful in an emergency.

**Alex:** Exactly. A paramedic doesn't want to scroll through a chronological list of 200 health records. They want: *allergies — here. medications — here. problems — here.* The sections matter.

---

## [SEGMENT 3: The Emergency Access Problem — 7:00]

**Sam:** OK, so Apple Health isn't the answer for emergency access. What about Apple's Medical ID? That thing you can see on a locked phone?

**Alex:** Medical ID is actually pretty good for what it is. You swipe up on the lock screen, tap Emergency, tap Medical ID, and you see conditions, allergies, medications, blood type, emergency contacts. It even gets shared automatically with emergency services when you call them.

**Sam:** Sounds perfect?

**Alex:** Two problems. One: it's *manually entered*. You type it in yourself. Which means it's often incomplete, outdated, or wrong. Two: there's no API for third-party apps to write to it. So even if we had the perfect APS data, we can't push it to Medical ID.

**Sam:** So the phone has this great emergency feature, but it's disconnected from the actual clinical data.

**Alex:** Right. And this is the gap. The data exists in hospitals, in ELGA — Austria's electronic health record system. The display mechanism exists on your phone. But there's no bridge.

---

## [SEGMENT 4: SMART Health Links — The Bridge — 9:00]

**Sam:** So what *is* the bridge?

**Alex:** There's a technology called SMART Health Links — SHL. And I think this is the most elegant solution to the emergency access problem I've seen. Here's how it works.

You take the APS Bundle — the full patient summary — and you encrypt it. Then you generate a URL that contains the encrypted data, or points to where it's hosted. Then you encode that URL as a QR code. And optionally, you protect it with a PIN — like your birthdate.

**Sam:** And then?

**Alex:** And then a paramedic in Rome, or a doctor in Bangkok, or an EMT in rural Montana scans that QR code with their phone. Any phone. No app needed. They enter your birthdate as the PIN. And they see your formatted patient summary in their browser. Allergies front and center, in red. Current medications. Active conditions. Immunizations.

**Sam:** That's... actually simple.

**Alex:** That's why it works. No app installation. No account creation. No hospital integration. Just scan and read. Works offline if the data is embedded in the QR. Works cross-platform — iPhone, Android, whatever.

**Sam:** And this isn't hypothetical?

**Alex:** No! The WHO deployed exactly this for Hajj pilgrims. Millions of people travel to Saudi Arabia for the Hajj, from countries with completely different health systems. The WHO created a system where each pilgrim has their International Patient Summary encoded as a QR code on their phone. Saudi healthcare providers scan it and get an instant clinical summary. It's in production. It works.

**Sam:** That gives me chills. That's exactly the use case.

---

## [SEGMENT 5: What Could an MVP Look Like? — 11:30]

**Sam:** So if someone wanted to build this for Austria — an emergency APS app — what would it look like?

**Alex:** Phase one is surprisingly small. You need two things: a tool that takes an APS Bundle and generates a SMART Health Link with a QR code, and a simple web page that decodes it and renders it as a formatted emergency summary.

**Sam:** How long are we talking?

**Alex:** Two to four weeks for a developer who knows FHIR. The APS test data generator we built already produces valid bundles — thousands of them. So the input side is solved. The encryption and SHL packaging is a defined standard with open-source libraries. The viewer is the most work, but you could fork the existing open-source IPS viewer and add German translations and APS section support.

**Sam:** And where does the QR code live?

**Alex:** Multiple options. A simple iOS app that stores your APS and shows the QR code. A Lock Screen widget that gives you one-tap access to display it. A printed card in your wallet. An NFC wristband — tap it with any phone and it opens the viewer. Or even your Apple Watch.

**Sam:** I love the wallet card idea. No battery, no screen, no app. Just a physical card with a QR code that works until your data changes.

**Alex:** And when your data changes, you regenerate the QR. The old one still works but shows outdated data — you could add an expiry mechanism. Or use a URL-based SHL where the hosted data gets updated and the QR stays the same.

---

## [SEGMENT 6: The EU Dimension — 14:00]

**Sam:** We should talk about the European angle, because something big just happened.

**Alex:** Yeah. On March 26, 2025 — literally yesterday as we record this — the European Health Data Space regulation entered into force. EHDS. It's EU regulation 2025/327.

**Sam:** What does it mandate?

**Alex:** By March 2029, every EU member state must support cross-border exchange of Patient Summaries and ePrescriptions. If you're an Austrian citizen in a Spanish hospital, that hospital must be able to access your patient summary electronically. The infrastructure is called MyHealth@EU, and Austria is already integrating ELGA with it through the National Contact Point for eHealth.

**Sam:** So this isn't optional. It's law.

**Alex:** It's law. And the format they're converging on is FHIR-based IPS — which is exactly what the Austrian Patient Summary is built on. So an APS emergency app wouldn't just be a nice-to-have. It would be riding a regulatory wave that's coming whether we build the app or not.

**Sam:** The data will flow. The question is just who builds the best patient-facing experience.

**Alex:** Exactly. And right now, there's a clear gap. On Android, there's an app called CommonHealth that does IPS viewing and sharing. On iOS? Nothing. No IPS viewer, no APS emergency card, no SMART Health Link generator. It's wide open.

---

## [SEGMENT 7: The Bigger Picture — 16:00]

**Sam:** Let me paint the picture for the future. It's 2030. I'm hiking in the Dolomites. I slip, hit my head, I'm unconscious. An Italian mountain rescue team arrives. What happens?

**Alex:** They check your wrist. NFC bracelet. They tap it with their phone. A browser opens. They enter your birthdate — it's on your Austrian ID card. They see: penicillin allergy, taking blood thinners, Type 2 diabetes, pacemaker implanted 2027. They radio the hospital. The helicopter knows what to prepare before you arrive.

**Sam:** And the data came from...

**Alex:** From ELGA, through the APS, through a SMART Health Link, through NFC, to a browser on an Italian paramedic's phone. Five different systems. One open standard. No app needed on either end.

**Sam:** That's worth building.

**Alex:** That's worth building.

---

## [OUTRO — 17:30]

**Sam:** If you want to explore this further — the Austrian Patient Summary spec is published at fhir.hl7.at. The IPS viewer is open source at ipsviewer.com. The SMART Health Links spec is at docs.smarthealthit.org. And the WHO pilgrimage IPS project shows it working at scale.

**Alex:** And if you're a developer in the Austrian health tech space: the EHDS clock is ticking. 2029 is closer than you think. The infrastructure is landing. The question is whether the patient-facing layer gets built with care — or gets thrown together last minute.

**Sam:** Thanks for listening. Stay healthy. And maybe... get your allergies documented.

**Alex:** *In FHIR format.*

**Sam:** *In FHIR format.* See you next time.

---

## References

- Austrian Patient Summary IG: https://fhir.hl7.at/elga/aps/r4/1.0.0
- International Patient Summary: https://www.hl7.org/fhir/uv/ips/
- Apple Health Records: https://developer.apple.com/documentation/healthkit/accessing-health-records
- SMART Health Links: https://docs.smarthealthit.org/smart-health-links/spec/
- WHO IPS for Pilgrimage: https://smart.who.int/ips-pilgrimage/
- IPS Viewer: https://github.com/jddamore/IPSviewer
- CommonHealth IPS: https://www.commonhealth.org/international-patient-summary
- Stanford HealthKitOnFHIR: https://github.com/StanfordBDHG/HealthKitOnFHIR
- EHDS Regulation (EU) 2025/327: https://health.ec.europa.eu/ehealth-digital-health-and-care/european-health-data-space-regulation-ehds_en
- Austria MyHealth@EU: https://www.gesundheit.gv.at/en/service/my-health-eu.html
