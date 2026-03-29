import SwiftUI

struct PatientEditorView: View {
    @Binding var patient: PatientProfile
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Name") {
                    TextField("Vorname", text: $patient.givenName)
                        .textContentType(.givenName)
                    TextField("Nachname", text: $patient.familyName)
                        .textContentType(.familyName)
                }

                Section("Persönliche Daten") {
                    DatePicker(
                        "Geburtsdatum",
                        selection: Binding(
                            get: { patient.birthDate ?? Date() },
                            set: { patient.birthDate = $0 }
                        ),
                        displayedComponents: .date
                    )
                    .environment(\.locale, Locale(identifier: "de_AT"))

                    Picker("Geschlecht", selection: $patient.gender) {
                        ForEach(PatientProfile.Gender.allCases) { gender in
                            Text(gender.displayName).tag(gender)
                        }
                    }

                    Picker("Blutgruppe", selection: $patient.bloodType) {
                        ForEach(PatientProfile.BloodType.allCases) { bt in
                            Text(bt.displayName).tag(bt)
                        }
                    }
                }

                Section("Sozialversicherung") {
                    TextField("SVNr (10-stellig)", text: $patient.svnr)
                        .keyboardType(.numberPad)
                }

                Section("Adresse") {
                    TextField("Straße", text: $patient.street)
                        .textContentType(.streetAddressLine1)
                    HStack {
                        TextField("PLZ", text: $patient.postalCode)
                            .textContentType(.postalCode)
                            .keyboardType(.numberPad)
                            .frame(width: 80)
                        TextField("Ort", text: $patient.city)
                            .textContentType(.addressCity)
                    }
                }
            }
            .navigationTitle("Patientendaten")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Fertig") { dismiss() }
                        .fontWeight(.semibold)
                }
            }
        }
    }
}
