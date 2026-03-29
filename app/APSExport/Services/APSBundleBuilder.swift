import Foundation

struct APSBundleBuilder {

    static let bundleProfile = "https://fhir.hl7.at/elga/aps/r4/StructureDefinition/at-aps-bundle"
    static let compositionProfile = "https://fhir.hl7.at/elga/aps/r4/StructureDefinition/at-aps-composition"
    static let vitalSignsProfile = "https://fhir.hl7.at/elga/aps/r4/StructureDefinition/at-aps-observationvitalsigns"

    static func build(
        patient: PatientProfile,
        vitals: [VitalReading],
        allergies: [ClinicalRecord] = [],
        medications: [ClinicalRecord] = [],
        conditions: [ClinicalRecord] = []
    ) -> [String: Any] {
        let bundleId = UUID().uuidString
        let compositionId = UUID().uuidString
        let patientId = UUID().uuidString
        let orgId = UUID().uuidString
        let timestamp = isoDate(Date())

        // Build observation entries
        var observationEntries: [[String: Any]] = []
        var vitalSectionRefs: [[String: Any]] = []

        // Pair blood pressure readings
        let systolic = vitals.first { $0.type == .bloodPressureSystolic }
        let diastolic = vitals.first { $0.type == .bloodPressureDiastolic }
        let nonBpVitals = vitals.filter { $0.type != .bloodPressureSystolic && $0.type != .bloodPressureDiastolic }

        // Blood pressure panel (if we have at least one component)
        if systolic != nil || diastolic != nil {
            let bpId = UUID().uuidString
            let bpObs = buildBloodPressureObservation(id: bpId, systolic: systolic, diastolic: diastolic, patientId: patientId)
            observationEntries.append(["fullUrl": "urn:uuid:\(bpId)", "resource": bpObs])
            vitalSectionRefs.append(["reference": "urn:uuid:\(bpId)"])
        }

        // Other vitals
        for vital in nonBpVitals {
            let obsId = UUID().uuidString
            let obs = buildVitalObservation(id: obsId, vital: vital, patientId: patientId)
            observationEntries.append(["fullUrl": "urn:uuid:\(obsId)", "resource": obs])
            vitalSectionRefs.append(["reference": "urn:uuid:\(obsId)"])
        }

        // Clinical record entries (populated into the bundle alongside observations)
        var clinicalEntries: [[String: Any]] = []

        // Build sections
        var sections: [[String: Any]] = []

        // Allergies section
        if allergies.isEmpty {
            sections.append(emptySection(title: "Allergien und Intoleranzen", loinc: "48765-2", display: "Allergies and adverse reactions Document"))
        } else {
            var refs: [[String: Any]] = []
            for record in allergies {
                let entryId = UUID().uuidString
                let resource = buildClinicalResource(id: entryId, record: record, patientId: patientId)
                clinicalEntries.append(["fullUrl": "urn:uuid:\(entryId)", "resource": resource])
                refs.append(["reference": "urn:uuid:\(entryId)"])
            }
            sections.append([
                "title": "Allergien und Intoleranzen",
                "code": loincCoding("48765-2", display: "Allergies and adverse reactions Document"),
                "text": emptyNarrative(),
                "entry": refs,
            ])
        }

        // Medications section
        if medications.isEmpty {
            sections.append(emptySection(title: "Medikationsliste", loinc: "10160-0", display: "History of Medication use Narrative"))
        } else {
            var refs: [[String: Any]] = []
            for record in medications {
                let entryId = UUID().uuidString
                let resource = buildClinicalResource(id: entryId, record: record, patientId: patientId)
                clinicalEntries.append(["fullUrl": "urn:uuid:\(entryId)", "resource": resource])
                refs.append(["reference": "urn:uuid:\(entryId)"])
            }
            sections.append([
                "title": "Medikationsliste",
                "code": loincCoding("10160-0", display: "History of Medication use Narrative"),
                "text": emptyNarrative(),
                "entry": refs,
            ])
        }

        // Conditions section
        if conditions.isEmpty {
            sections.append(emptySection(title: "Problemliste", loinc: "11450-4", display: "Problem list - Reported"))
        } else {
            var refs: [[String: Any]] = []
            for record in conditions {
                let entryId = UUID().uuidString
                let resource = buildClinicalResource(id: entryId, record: record, patientId: patientId)
                clinicalEntries.append(["fullUrl": "urn:uuid:\(entryId)", "resource": resource])
                refs.append(["reference": "urn:uuid:\(entryId)"])
            }
            sections.append([
                "title": "Problemliste",
                "code": loincCoding("11450-4", display: "Problem list - Reported"),
                "text": emptyNarrative(),
                "entry": refs,
            ])
        }

        // Remaining empty sections
        sections.append(emptySection(title: "Prozeduren und Maßnahmen", loinc: "47519-4", display: "History of Procedures Document"))
        sections.append(emptySection(title: "Medizinprodukte", loinc: "46264-8", display: "History of medical device use"))

        // Vital signs section with data
        if !vitalSectionRefs.isEmpty {
            sections.append([
                "title": "Vitalparameter",
                "code": loincCoding("8716-3", display: "Vital signs"),
                "text": emptyNarrative(),
                "entry": vitalSectionRefs,
            ])
        }

        // Patient display name
        let patientDisplay = patient.hasName ? patient.fullName : "Patient (Apple Health)"

        // Composition
        let composition: [String: Any] = [
            "resourceType": "Composition",
            "id": compositionId,
            "meta": ["profile": [compositionProfile]],
            "text": emptyNarrative(),
            "status": "final",
            "type": loincCoding("60591-5", display: "Patient summary Document"),
            "subject": ["reference": "urn:uuid:\(patientId)", "display": patientDisplay],
            "date": timestamp,
            "author": [["reference": "urn:uuid:\(patientId)", "display": "Patient (selbstberichtet)"]],
            "title": "Austrian Patient Summary — Apple Health Export",
            "custodian": ["reference": "urn:uuid:\(orgId)", "display": "Apple Health (iOS)"],
            "section": sections,
        ]

        // Patient resource
        let patientResource = buildPatientResource(id: patientId, profile: patient)

        // Organization (placeholder)
        let org: [String: Any] = [
            "resourceType": "Organization",
            "id": orgId,
            "name": "Apple Health (iOS) — Selbstberichtete Daten",
        ]

        // Assemble bundle
        var entries: [[String: Any]] = [
            ["fullUrl": "urn:uuid:\(compositionId)", "resource": composition],
            ["fullUrl": "urn:uuid:\(patientId)", "resource": patientResource],
            ["fullUrl": "urn:uuid:\(orgId)", "resource": org],
        ]
        entries.append(contentsOf: clinicalEntries)
        entries.append(contentsOf: observationEntries)

        return [
            "resourceType": "Bundle",
            "id": bundleId,
            "meta": ["profile": [bundleProfile]],
            "identifier": [
                "system": "http://system-to-be-defined.com",
                "value": bundleId,
            ],
            "type": "document",
            "timestamp": timestamp,
            "entry": entries,
        ]
    }

    static func toJSONString(bundle: [String: Any]) -> String? {
        guard let data = try? JSONSerialization.data(withJSONObject: bundle, options: [.prettyPrinted, .sortedKeys]) else {
            return nil
        }
        return String(data: data, encoding: .utf8)
    }

    // MARK: - Patient builder

    private static func buildPatientResource(id: String, profile: PatientProfile) -> [String: Any] {
        var res: [String: Any] = [
            "resourceType": "Patient",
            "id": id,
            "gender": profile.gender.fhirCode,
        ]

        // Name
        var nameEntry: [String: Any] = [:]
        if !profile.familyName.isEmpty { nameEntry["family"] = profile.familyName }
        if !profile.givenName.isEmpty { nameEntry["given"] = [profile.givenName] }
        if !nameEntry.isEmpty { res["name"] = [nameEntry] }

        // Birth date
        if let dob = profile.birthDate {
            let formatter = DateFormatter()
            formatter.dateFormat = "yyyy-MM-dd"
            res["birthDate"] = formatter.string(from: dob)
        }

        // SVNr as identifier
        if !profile.svnr.isEmpty {
            res["identifier"] = [[
                "type": ["coding": [["system": "http://terminology.hl7.org/CodeSystem/v2-0203", "code": "SS"]]],
                "system": "urn:oid:1.2.40.0.10.1.4.3.1",
                "value": profile.svnr,
            ]]
        }

        // Address
        var hasAddress = false
        var address: [String: Any] = [:]
        if !profile.street.isEmpty { address["line"] = [profile.street]; hasAddress = true }
        if !profile.city.isEmpty { address["city"] = profile.city; hasAddress = true }
        if !profile.postalCode.isEmpty { address["postalCode"] = profile.postalCode; hasAddress = true }
        if hasAddress { address["country"] = "AUT"; res["address"] = [address] }

        return res
    }

    // MARK: - Observation builders

    private static func buildVitalObservation(id: String, vital: VitalReading, patientId: String) -> [String: Any] {
        [
            "resourceType": "Observation",
            "id": id,
            "meta": ["profile": [vitalSignsProfile]],
            "text": emptyNarrative(),
            "status": "final",
            "category": [["coding": [
                ["system": "http://terminology.hl7.org/CodeSystem/observation-category", "code": "vital-signs", "display": "Vital Signs"]
            ]]],
            "code": loincCoding(vital.type.loinc, display: vital.type.loincDisplay),
            "subject": ["reference": "urn:uuid:\(patientId)"],
            "effectiveDateTime": isoDate(vital.date),
            "valueQuantity": [
                "value": vital.value,
                "unit": vital.type.ucumDisplay,
                "system": "http://unitsofmeasure.org",
                "code": vital.type.ucumCode,
            ],
        ]
    }

    private static func buildBloodPressureObservation(id: String, systolic: VitalReading?, diastolic: VitalReading?, patientId: String) -> [String: Any] {
        var components: [[String: Any]] = []
        if let s = systolic {
            components.append([
                "code": loincCoding(s.type.loinc, display: s.type.loincDisplay),
                "valueQuantity": [
                    "value": s.value,
                    "unit": s.type.ucumDisplay,
                    "system": "http://unitsofmeasure.org",
                    "code": s.type.ucumCode,
                ],
            ])
        }
        if let d = diastolic {
            components.append([
                "code": loincCoding(d.type.loinc, display: d.type.loincDisplay),
                "valueQuantity": [
                    "value": d.value,
                    "unit": d.type.ucumDisplay,
                    "system": "http://unitsofmeasure.org",
                    "code": d.type.ucumCode,
                ],
            ])
        }

        let effectiveDate = systolic?.date ?? diastolic?.date ?? Date()

        return [
            "resourceType": "Observation",
            "id": id,
            "meta": ["profile": [vitalSignsProfile]],
            "text": emptyNarrative(),
            "status": "final",
            "category": [["coding": [
                ["system": "http://terminology.hl7.org/CodeSystem/observation-category", "code": "vital-signs", "display": "Vital Signs"]
            ]]],
            "code": loincCoding("85354-9", display: "Blutdruck"),
            "subject": ["reference": "urn:uuid:\(patientId)"],
            "effectiveDateTime": isoDate(effectiveDate),
            "component": components,
        ]
    }

    // MARK: - Clinical Resource Builders

    private static func buildClinicalResource(id: String, record: ClinicalRecord, patientId: String) -> [String: Any] {
        // If we have a raw FHIR resource from HealthKit, reuse it with updated references
        if var fhir = record.fhirResource {
            fhir["id"] = id
            // Normalize patient reference (AllergyIntolerance uses "patient", Condition uses "subject")
            let refDict: [String: Any] = ["reference": "urn:uuid:\(patientId)"]
            if fhir["resourceType"] as? String == "AllergyIntolerance" {
                fhir["patient"] = refDict
            } else {
                fhir["subject"] = refDict
            }
            // Transform MedicationRequest → MedicationStatement for APS compliance
            if fhir["resourceType"] as? String == "MedicationRequest" {
                fhir["resourceType"] = "MedicationStatement"
            }
            return fhir
        }

        // Fallback: construct from extracted fields
        let codingEntry: [String: Any] = [
            "system": record.codingSystem ?? "http://snomed.info/sct",
            "code": record.codingCode ?? "",
            "display": record.codingDisplay ?? record.displayName,
        ]

        switch record.type {
        case .allergy:
            return [
                "resourceType": "AllergyIntolerance",
                "id": id,
                "clinicalStatus": statusCoding(system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical", code: record.clinicalStatus ?? "active"),
                "code": ["coding": [codingEntry]],
                "patient": ["reference": "urn:uuid:\(patientId)"],
            ]
        case .medication:
            return [
                "resourceType": "MedicationStatement",
                "id": id,
                "status": record.clinicalStatus ?? "active",
                "medicationCodeableConcept": ["coding": [codingEntry]],
                "subject": ["reference": "urn:uuid:\(patientId)"],
            ]
        case .condition:
            return [
                "resourceType": "Condition",
                "id": id,
                "clinicalStatus": statusCoding(system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: record.clinicalStatus ?? "active"),
                "code": ["coding": [codingEntry]],
                "subject": ["reference": "urn:uuid:\(patientId)"],
            ]
        }
    }

    private static func statusCoding(system: String, code: String) -> [String: Any] {
        ["coding": [["system": system, "code": code]]]
    }

    // MARK: - Helpers

    private static func loincCoding(_ code: String, display: String) -> [String: Any] {
        ["coding": [["system": "http://loinc.org", "code": code, "display": display]]]
    }

    private static func emptySection(title: String, loinc: String, display: String) -> [String: Any] {
        [
            "title": title,
            "code": loincCoding(loinc, display: display),
            "text": emptyNarrative(),
            "emptyReason": ["coding": [
                ["system": "http://terminology.hl7.org/CodeSystem/list-empty-reason", "code": "nilknown"]
            ]],
        ]
    }

    private static func emptyNarrative() -> [String: Any] {
        [
            "status": "empty",
            "div": "<div xmlns=\"http://www.w3.org/1999/xhtml\"><p>-</p></div>",
        ]
    }

    private static func isoDate(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter.string(from: date)
    }
}
