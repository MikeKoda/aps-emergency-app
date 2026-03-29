import Foundation
import HealthKit

@Observable
final class HealthKitManager {

    var vitals: [VitalReading] = []
    var patient: PatientProfile = PatientProfile()
    var isLoading = false
    var error: String?
    var isAuthorized = false

    private let store = HKHealthStore()

    private let typeMap: [(VitalType, HKQuantityTypeIdentifier, HKUnit)] = [
        (.weight, .bodyMass, .gramUnit(with: .kilo)),
        (.height, .height, .meterUnit(with: .centi)),
        (.heartRate, .heartRate, HKUnit.count().unitDivided(by: .minute())),
        (.bloodPressureSystolic, .bloodPressureSystolic, .millimeterOfMercury()),
        (.bloodPressureDiastolic, .bloodPressureDiastolic, .millimeterOfMercury()),
        (.bloodGlucose, .bloodGlucose, HKUnit.gramUnit(with: .milli).unitDivided(by: .literUnit(with: .deci))),
        (.bodyTemperature, .bodyTemperature, .degreeCelsius()),
    ]

    var isAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
    }

    func requestAuthorization() async {
        guard isAvailable else {
            error = "HealthKit ist auf diesem Gerät nicht verfügbar."
            return
        }

        var readTypes = Set<HKObjectType>(typeMap.compactMap { HKQuantityType.quantityType(forIdentifier: $0.1) })
        // Characteristic types (birth date, sex, blood type)
        if let dobType = HKObjectType.characteristicType(forIdentifier: .dateOfBirth) { readTypes.insert(dobType) }
        if let sexType = HKObjectType.characteristicType(forIdentifier: .biologicalSex) { readTypes.insert(sexType) }
        if let btType = HKObjectType.characteristicType(forIdentifier: .bloodType) { readTypes.insert(btType) }

        do {
            try await store.requestAuthorization(toShare: [], read: readTypes)
            isAuthorized = true
        } catch {
            self.error = "HealthKit-Berechtigung fehlgeschlagen: \(error.localizedDescription)"
        }
    }

    /// Read characteristics (birth date, sex, blood type) from HealthKit
    func fetchCharacteristics() {
        // Date of birth
        if let dob = try? store.dateOfBirthComponents().date {
            patient.birthDate = dob
        }

        // Biological sex
        if let sex = try? store.biologicalSex().biologicalSex {
            switch sex {
            case .female: patient.gender = .female
            case .male: patient.gender = .male
            case .other: patient.gender = .other
            default: break
            }
        }

        // Blood type
        if let bt = try? store.bloodType().bloodType {
            switch bt {
            case .aPositive: patient.bloodType = .aPositive
            case .aNegative: patient.bloodType = .aNegative
            case .bPositive: patient.bloodType = .bPositive
            case .bNegative: patient.bloodType = .bNegative
            case .abPositive: patient.bloodType = .abPositive
            case .abNegative: patient.bloodType = .abNegative
            case .oPositive: patient.bloodType = .oPositive
            case .oNegative: patient.bloodType = .oNegative
            default: break
            }
        }
    }

    func fetchLatestVitals() async {
        isLoading = true
        error = nil
        var readings: [VitalReading] = []

        for (vitalType, identifier, unit) in typeMap {
            guard let quantityType = HKQuantityType.quantityType(forIdentifier: identifier) else { continue }

            do {
                if let sample = try await fetchMostRecent(type: quantityType) {
                    let value = sample.quantity.doubleValue(for: unit)
                    readings.append(VitalReading(
                        id: sample.uuid,
                        type: vitalType,
                        value: value,
                        date: sample.startDate
                    ))
                }
            } catch {
                // Skip types with no data or no permission
            }
        }

        vitals = readings
        isLoading = false

        if readings.isEmpty {
            error = "Keine Vitalwerte in Apple Health gefunden."
        }
    }

    private func fetchMostRecent(type: HKQuantityType) async throws -> HKQuantitySample? {
        try await withCheckedThrowingContinuation { continuation in
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)
            let query = HKSampleQuery(
                sampleType: type,
                predicate: nil,
                limit: 1,
                sortDescriptors: [sort]
            ) { _, samples, error in
                if let error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: samples?.first as? HKQuantitySample)
                }
            }
            store.execute(query)
        }
    }

    /// Generate sample data for development/simulator
    func loadSampleData() {
        patient = .sample
        let now = Date()
        vitals = [
            VitalReading(id: UUID(), type: .weight, value: 78.5, date: now.addingTimeInterval(-3600)),
            VitalReading(id: UUID(), type: .height, value: 178, date: now.addingTimeInterval(-86400 * 30)),
            VitalReading(id: UUID(), type: .heartRate, value: 72, date: now.addingTimeInterval(-1800)),
            VitalReading(id: UUID(), type: .bloodPressureSystolic, value: 128, date: now.addingTimeInterval(-1800)),
            VitalReading(id: UUID(), type: .bloodPressureDiastolic, value: 82, date: now.addingTimeInterval(-1800)),
            VitalReading(id: UUID(), type: .bloodGlucose, value: 105, date: now.addingTimeInterval(-7200)),
            VitalReading(id: UUID(), type: .bodyTemperature, value: 36.7, date: now.addingTimeInterval(-43200)),
        ]
    }
}
