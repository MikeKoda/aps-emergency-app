import SwiftUI

struct MainView: View {
    @State private var healthKit = HealthKitManager()
    @State private var showViewer = false
    @State private var showPatientEditor = false
    @State private var bundleJSON: String?

    var body: some View {
        NavigationStack {
            List {
                // App header
                Section {
                    HStack(spacing: 12) {
                        Image(systemName: "heart.text.square.fill")
                            .font(.largeTitle)
                            .foregroundStyle(.red)
                        VStack(alignment: .leading) {
                            Text("APS Export")
                                .font(.headline)
                            Text("Apple Health \u{2192} Austrian Patient Summary")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 4)
                }

                // Patient info
                Section("Patient") {
                    if healthKit.patient.hasName {
                        LabeledContent("Name", value: healthKit.patient.fullName)
                    }
                    if let dob = healthKit.patient.birthDate {
                        LabeledContent("Geburtsdatum", value: formatDate(dob))
                    }
                    if healthKit.patient.gender != .unknown {
                        LabeledContent("Geschlecht", value: healthKit.patient.gender.displayName)
                    }
                    if healthKit.patient.bloodType != .unknown {
                        LabeledContent("Blutgruppe") {
                            Text(healthKit.patient.bloodType.displayName)
                                .fontWeight(.semibold)
                                .foregroundStyle(.red)
                        }
                    }
                    if !healthKit.patient.svnr.isEmpty {
                        LabeledContent("SVNr", value: formatSVNR(healthKit.patient.svnr))
                    }
                    if !healthKit.patient.street.isEmpty || !healthKit.patient.city.isEmpty {
                        LabeledContent("Adresse") {
                            VStack(alignment: .trailing) {
                                if !healthKit.patient.street.isEmpty {
                                    Text(healthKit.patient.street)
                                }
                                Text([healthKit.patient.postalCode, healthKit.patient.city]
                                    .filter { !$0.isEmpty }.joined(separator: " "))
                            }
                            .font(.subheadline)
                        }
                    }

                    Button {
                        showPatientEditor = true
                    } label: {
                        Label(healthKit.patient.hasName ? "Patientendaten bearbeiten" : "Patientendaten eingeben",
                              systemImage: "person.crop.circle.badge.plus")
                    }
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

                // Viewer + Share
                if !healthKit.vitals.isEmpty {
                    Section {
                        Button {
                            let bundle = APSBundleBuilder.build(patient: healthKit.patient, vitals: healthKit.vitals)
                            bundleJSON = APSBundleBuilder.toJSONString(bundle: bundle)
                            showViewer = true
                        } label: {
                            Label("Im APS Viewer anzeigen", systemImage: "safari")
                                .font(.headline)
                        }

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
            .sheet(isPresented: $showPatientEditor) {
                PatientEditorView(patient: $healthKit.patient)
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
            healthKit.fetchCharacteristics()
            await healthKit.fetchLatestVitals()
        }
    }

    private func buildJSON() -> String? {
        guard !healthKit.vitals.isEmpty else { return nil }
        let bundle = APSBundleBuilder.build(patient: healthKit.patient, vitals: healthKit.vitals)
        return APSBundleBuilder.toJSONString(bundle: bundle)
    }

    // MARK: - Formatters

    private func formatDate(_ date: Date) -> String {
        let f = DateFormatter()
        f.dateFormat = "dd.MM.yyyy"
        f.locale = Locale(identifier: "de_AT")
        return f.string(from: date)
    }

    private func formatSVNR(_ svnr: String) -> String {
        guard svnr.count == 10 else { return svnr }
        return "\(svnr.prefix(4)) \(svnr.dropFirst(4))"
    }
}

#Preview {
    MainView()
}
