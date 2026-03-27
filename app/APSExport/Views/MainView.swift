import SwiftUI

struct MainView: View {
    @State private var healthKit = HealthKitManager()
    @State private var showViewer = false
    @State private var bundleJSON: String?

    var body: some View {
        NavigationStack {
            List {
                // Patient header
                Section {
                    HStack(spacing: 12) {
                        Image(systemName: "heart.text.square.fill")
                            .font(.largeTitle)
                            .foregroundStyle(.red)
                        VStack(alignment: .leading) {
                            Text("APS Export")
                                .font(.headline)
                            Text("Apple Health → Austrian Patient Summary")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 4)
                }

                // Vitals list
                Section("Vitalwerte") {
                    if healthKit.isLoading {
                        HStack {
                            ProgressView()
                            Text("Lade Daten aus Apple Health...")
                                .foregroundStyle(.secondary)
                        }
                    } else if healthKit.vitals.isEmpty {
                        ContentUnavailableView(
                            "Keine Vitalwerte",
                            systemImage: "heart.slash",
                            description: Text("Laden Sie Daten aus Apple Health oder verwenden Sie Beispieldaten.")
                        )
                    } else {
                        bloodPressureRow
                        ForEach(nonBpVitals) { vital in
                            vitalRow(vital)
                        }
                    }
                }

                // Error
                if let error = healthKit.error {
                    Section {
                        Label(error, systemImage: "exclamationmark.triangle")
                            .foregroundStyle(.orange)
                            .font(.footnote)
                    }
                }

                // Actions
                Section {
                    Button {
                        Task { await loadHealthKit() }
                    } label: {
                        Label("Aus Apple Health laden", systemImage: "heart.fill")
                    }
                    .disabled(healthKit.isLoading)

                    Button {
                        healthKit.loadSampleData()
                    } label: {
                        Label("Beispieldaten verwenden", systemImage: "doc.text")
                    }
                }

                // Viewer button
                if !healthKit.vitals.isEmpty {
                    Section {
                        Button {
                            let bundle = APSBundleBuilder.build(vitals: healthKit.vitals)
                            bundleJSON = APSBundleBuilder.toJSONString(bundle: bundle)
                            showViewer = true
                        } label: {
                            Label("Im APS Viewer anzeigen", systemImage: "safari")
                                .font(.headline)
                        }

                        // Share JSON
                        if let json = buildJSON() {
                            ShareLink(
                                item: json,
                                subject: Text("APS Bundle"),
                                message: Text("Austrian Patient Summary aus Apple Health")
                            ) {
                                Label("APS Bundle teilen", systemImage: "square.and.arrow.up")
                            }
                        }
                    }
                }
            }
            .navigationTitle("APS Export")
            .sheet(isPresented: $showViewer) {
                if let json = bundleJSON {
                    NavigationStack {
                        APSViewerView(jsonString: json)
                            .navigationTitle("APS Viewer")
                            .navigationBarTitleDisplayMode(.inline)
                            .toolbar {
                                ToolbarItem(placement: .topBarTrailing) {
                                    Button("Fertig") { showViewer = false }
                                }
                            }
                    }
                }
            }
        }
    }

    // MARK: - Vital rows

    private var nonBpVitals: [VitalReading] {
        healthKit.vitals.filter {
            $0.type != .bloodPressureSystolic && $0.type != .bloodPressureDiastolic
        }
    }

    @ViewBuilder
    private var bloodPressureRow: some View {
        let sys = healthKit.vitals.first { $0.type == .bloodPressureSystolic }
        let dia = healthKit.vitals.first { $0.type == .bloodPressureDiastolic }
        if sys != nil || dia != nil {
            HStack {
                Image(systemName: "waveform.path.ecg")
                    .foregroundStyle(.red)
                    .frame(width: 28)
                VStack(alignment: .leading) {
                    Text("Blutdruck")
                        .font(.subheadline.weight(.medium))
                    Text(sys?.formattedDate ?? dia?.formattedDate ?? "")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Text("\(Int(sys?.value ?? 0))/\(Int(dia?.value ?? 0)) mmHg")
                    .font(.subheadline.monospacedDigit())
                    .foregroundStyle(.primary)
            }
        }
    }

    private func vitalRow(_ vital: VitalReading) -> some View {
        HStack {
            Image(systemName: vital.type.sfSymbol)
                .foregroundStyle(.red)
                .frame(width: 28)
            VStack(alignment: .leading) {
                Text(vital.type.displayName)
                    .font(.subheadline.weight(.medium))
                Text(vital.formattedDate)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            Text(vital.formattedValue)
                .font(.subheadline.monospacedDigit())
                .foregroundStyle(.primary)
        }
    }

    // MARK: - Actions

    private func loadHealthKit() async {
        await healthKit.requestAuthorization()
        if healthKit.isAuthorized {
            await healthKit.fetchLatestVitals()
        }
    }

    private func buildJSON() -> String? {
        guard !healthKit.vitals.isEmpty else { return nil }
        let bundle = APSBundleBuilder.build(vitals: healthKit.vitals)
        return APSBundleBuilder.toJSONString(bundle: bundle)
    }
}

#Preview {
    MainView()
}
