import Foundation

enum VitalType: String, CaseIterable {
    case weight
    case height
    case heartRate
    case bloodPressureSystolic
    case bloodPressureDiastolic
    case bloodGlucose
    case bodyTemperature

    var displayName: String {
        switch self {
        case .weight: "Körpergewicht"
        case .height: "Körpergröße"
        case .heartRate: "Herzfrequenz"
        case .bloodPressureSystolic: "Blutdruck (systolisch)"
        case .bloodPressureDiastolic: "Blutdruck (diastolisch)"
        case .bloodGlucose: "Blutzucker"
        case .bodyTemperature: "Körpertemperatur"
        }
    }

    var sfSymbol: String {
        switch self {
        case .weight: "scalemass"
        case .height: "ruler"
        case .heartRate: "heart.fill"
        case .bloodPressureSystolic, .bloodPressureDiastolic: "waveform.path.ecg"
        case .bloodGlucose: "drop.fill"
        case .bodyTemperature: "thermometer.medium"
        }
    }

    var loinc: String {
        switch self {
        case .weight: "29463-7"
        case .height: "8302-2"
        case .heartRate: "8867-4"
        case .bloodPressureSystolic: "8480-6"
        case .bloodPressureDiastolic: "8462-4"
        case .bloodGlucose: "2339-0"
        case .bodyTemperature: "8310-5"
        }
    }

    var loincDisplay: String {
        switch self {
        case .weight: "Körpergewicht"
        case .height: "Körpergröße"
        case .heartRate: "Herzfrequenz"
        case .bloodPressureSystolic: "Systolisch"
        case .bloodPressureDiastolic: "Diastolisch"
        case .bloodGlucose: "Blutzucker"
        case .bodyTemperature: "Körpertemperatur"
        }
    }

    var ucumCode: String {
        switch self {
        case .weight: "kg"
        case .height: "cm"
        case .heartRate: "/min"
        case .bloodPressureSystolic, .bloodPressureDiastolic: "mm[Hg]"
        case .bloodGlucose: "mg/dL"
        case .bodyTemperature: "Cel"
        }
    }

    var ucumDisplay: String {
        switch self {
        case .weight: "kg"
        case .height: "cm"
        case .heartRate: "/min"
        case .bloodPressureSystolic, .bloodPressureDiastolic: "mmHg"
        case .bloodGlucose: "mg/dL"
        case .bodyTemperature: "°C"
        }
    }
}

struct VitalReading: Identifiable {
    let id: UUID
    let type: VitalType
    let value: Double
    let date: Date

    var formattedValue: String {
        if type == .weight || type == .bodyTemperature {
            return String(format: "%.1f %@", value, type.ucumDisplay)
        }
        return String(format: "%.0f %@", value, type.ucumDisplay)
    }

    var formattedDate: String {
        let formatter = DateFormatter()
        formatter.dateFormat = "dd.MM.yyyy HH:mm"
        formatter.locale = Locale(identifier: "de_AT")
        return formatter.string(from: date)
    }
}
