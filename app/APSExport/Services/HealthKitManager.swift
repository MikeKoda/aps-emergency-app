import Foundation
import HealthKit

@Observable
final class HealthKitManager {

    var vitals: [VitalReading] = []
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

        let types = Set(typeMap.compactMap { HKQuantityType.quantityType(forIdentifier: $0.1) })

        do {
            try await store.requestAuthorization(toShare: [], read: types)
            isAuthorized = true
        } catch {
            self.error = "HealthKit-Berechtigung fehlgeschlagen: \(error.localizedDescription)"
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
