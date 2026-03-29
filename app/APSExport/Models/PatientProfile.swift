import Foundation

struct PatientProfile {
    var givenName: String = ""
    var familyName: String = ""
    var birthDate: Date?
    var gender: Gender = .unknown
    var bloodType: BloodType = .unknown
    var svnr: String = ""
    var street: String = ""
    var city: String = ""
    var postalCode: String = ""

    var fullName: String {
        [givenName, familyName].filter { !$0.isEmpty }.joined(separator: " ")
    }

    var hasName: Bool {
        !givenName.isEmpty || !familyName.isEmpty
    }

    enum Gender: String, CaseIterable, Identifiable {
        case male, female, other, unknown
        var id: String { rawValue }

        var displayName: String {
            switch self {
            case .male: "Männlich"
            case .female: "Weiblich"
            case .other: "Divers"
            case .unknown: "Unbekannt"
            }
        }

        var fhirCode: String { rawValue }
    }

    enum BloodType: String, CaseIterable, Identifiable {
        case aPositive, aNegative
        case bPositive, bNegative
        case abPositive, abNegative
        case oPositive, oNegative
        case unknown
        var id: String { rawValue }

        var displayName: String {
            switch self {
            case .aPositive: "A+"
            case .aNegative: "A-"
            case .bPositive: "B+"
            case .bNegative: "B-"
            case .abPositive: "AB+"
            case .abNegative: "AB-"
            case .oPositive: "0+"
            case .oNegative: "0-"
            case .unknown: "Unbekannt"
            }
        }
    }

    /// Sample profile for development
    static let sample = PatientProfile(
        givenName: "Maria",
        familyName: "Musterfrau",
        birthDate: {
            var c = DateComponents()
            c.year = 1958; c.month = 3; c.day = 15
            return Calendar.current.date(from: c)
        }(),
        gender: .female,
        bloodType: .aPositive,
        svnr: "1234150358",
        street: "Hauptstraße 42",
        city: "Wien",
        postalCode: "1010"
    )
}
