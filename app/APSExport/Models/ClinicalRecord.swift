import Foundation

enum ClinicalRecordType: String, CaseIterable {
    case allergy
    case medication
    case condition

    var displayName: String {
        switch self {
        case .allergy: "Allergie"
        case .medication: "Medikament"
        case .condition: "Erkrankung"
        }
    }

    var sfSymbol: String {
        switch self {
        case .allergy: "exclamationmark.triangle.fill"
        case .medication: "pills.fill"
        case .condition: "stethoscope"
        }
    }

    var sectionTitle: String {
        switch self {
        case .allergy: "Allergien und Intoleranzen"
        case .medication: "Medikationsliste"
        case .condition: "Problemliste"
        }
    }
}

struct ClinicalRecord: Identifiable {
    let id: UUID
    let type: ClinicalRecordType
    let displayName: String
    let clinicalStatus: String?
    let date: Date?
    let codingSystem: String?
    let codingCode: String?
    let codingDisplay: String?
    let fhirResource: [String: Any]?

    var formattedDate: String {
        guard let date else { return "Unbekannt" }
        let formatter = DateFormatter()
        formatter.dateFormat = "dd.MM.yyyy"
        formatter.locale = Locale(identifier: "de_AT")
        return formatter.string(from: date)
    }

    var statusDisplayName: String {
        switch clinicalStatus {
        case "active": "Aktiv"
        case "resolved": "Abgeklungen"
        case "inactive": "Inaktiv"
        case "recurrence": "Rezidiv"
        default: "Unbekannt"
        }
    }
}

// MARK: - Sample Data

extension ClinicalRecord {

    static let sampleAllergies: [ClinicalRecord] = [
        ClinicalRecord(
            id: UUID(),
            type: .allergy,
            displayName: "Penicillin",
            clinicalStatus: "active",
            date: Date().addingTimeInterval(-86400 * 365),
            codingSystem: "http://snomed.info/sct",
            codingCode: "91936005",
            codingDisplay: "Allergy to penicillin",
            fhirResource: buildSampleAllergyIntolerance(
                code: "91936005", display: "Allergy to penicillin", status: "active"
            )
        ),
        ClinicalRecord(
            id: UUID(),
            type: .allergy,
            displayName: "Bienengift",
            clinicalStatus: "active",
            date: Date().addingTimeInterval(-86400 * 730),
            codingSystem: "http://snomed.info/sct",
            codingCode: "232350006",
            codingDisplay: "Allergy to bee venom",
            fhirResource: buildSampleAllergyIntolerance(
                code: "232350006", display: "Allergy to bee venom", status: "active"
            )
        ),
    ]

    static let sampleMedications: [ClinicalRecord] = [
        ClinicalRecord(
            id: UUID(),
            type: .medication,
            displayName: "Ramipril 5mg",
            clinicalStatus: "active",
            date: Date().addingTimeInterval(-86400 * 90),
            codingSystem: "http://www.nlm.nih.gov/research/umls/rxnorm",
            codingCode: "153165",
            codingDisplay: "ramipril 5 MG Oral Tablet",
            fhirResource: buildSampleMedicationStatement(
                code: "153165", display: "ramipril 5 MG Oral Tablet", status: "active"
            )
        ),
        ClinicalRecord(
            id: UUID(),
            type: .medication,
            displayName: "Metformin 850mg",
            clinicalStatus: "active",
            date: Date().addingTimeInterval(-86400 * 180),
            codingSystem: "http://www.nlm.nih.gov/research/umls/rxnorm",
            codingCode: "861004",
            codingDisplay: "metformin hydrochloride 850 MG Oral Tablet",
            fhirResource: buildSampleMedicationStatement(
                code: "861004", display: "metformin hydrochloride 850 MG Oral Tablet", status: "active"
            )
        ),
    ]

    static let sampleConditions: [ClinicalRecord] = [
        ClinicalRecord(
            id: UUID(),
            type: .condition,
            displayName: "Diabetes mellitus Typ 2",
            clinicalStatus: "active",
            date: Date().addingTimeInterval(-86400 * 1825),
            codingSystem: "http://snomed.info/sct",
            codingCode: "44054006",
            codingDisplay: "Diabetes mellitus type 2",
            fhirResource: buildSampleCondition(
                code: "44054006", display: "Diabetes mellitus type 2", status: "active"
            )
        ),
        ClinicalRecord(
            id: UUID(),
            type: .condition,
            displayName: "Essentielle Hypertonie",
            clinicalStatus: "active",
            date: Date().addingTimeInterval(-86400 * 2555),
            codingSystem: "http://snomed.info/sct",
            codingCode: "59621000",
            codingDisplay: "Essential hypertension",
            fhirResource: buildSampleCondition(
                code: "59621000", display: "Essential hypertension", status: "active"
            )
        ),
    ]

    // MARK: - FHIR Resource Builders for Sample Data

    private static func buildSampleAllergyIntolerance(code: String, display: String, status: String) -> [String: Any] {
        [
            "resourceType": "AllergyIntolerance",
            "id": UUID().uuidString,
            "clinicalStatus": [
                "coding": [["system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical", "code": status]],
            ],
            "verificationStatus": [
                "coding": [["system": "http://terminology.hl7.org/CodeSystem/allergyintolerance-verification", "code": "confirmed"]],
            ],
            "code": [
                "coding": [["system": "http://snomed.info/sct", "code": code, "display": display]],
            ],
        ]
    }

    private static func buildSampleMedicationStatement(code: String, display: String, status: String) -> [String: Any] {
        [
            "resourceType": "MedicationStatement",
            "id": UUID().uuidString,
            "status": status,
            "medicationCodeableConcept": [
                "coding": [["system": "http://www.nlm.nih.gov/research/umls/rxnorm", "code": code, "display": display]],
            ],
        ]
    }

    private static func buildSampleCondition(code: String, display: String, status: String) -> [String: Any] {
        [
            "resourceType": "Condition",
            "id": UUID().uuidString,
            "clinicalStatus": [
                "coding": [["system": "http://terminology.hl7.org/CodeSystem/condition-clinical", "code": status]],
            ],
            "code": [
                "coding": [["system": "http://snomed.info/sct", "code": code, "display": display]],
            ],
        ]
    }
}
