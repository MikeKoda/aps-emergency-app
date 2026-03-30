/**
 * APS/IPS FHIR Bundle Validator
 * Validates an APS Bundle against structural, compositional, and terminological rules.
 * Inspired by jwt.io — instant feedback on paste.
 */
const APSValidator = (() => {

  const APS_PROFILES = [
    'https://fhir.hl7.at/elga/aps/r4/StructureDefinition/at-aps-bundle',
    'http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips',
  ];

  const REQUIRED_SECTIONS = [
    { loinc: '48765-2', title: 'Allergien und Intoleranzen' },
    { loinc: '10160-0', title: 'Medikationsliste' },
    { loinc: '11450-4', title: 'Problemliste' },
  ];

  const KNOWN_CODE_SYSTEMS = [
    'http://snomed.info/sct',
    'http://loinc.org',
    'http://hl7.org/fhir/sid/icd-10',
    'http://fhir.de/CodeSystem/bfarm/icd-10-gm',
    'https://termgit.elga.gv.at/CodeSystem/asp-liste',
    'https://termgit.elga.gv.at/CodeSystem/eimpf-impfstoffe',
    'http://unitsofmeasure.org',
    'http://terminology.hl7.org/CodeSystem/v2-0203',
    'http://terminology.hl7.org/CodeSystem/v3-ActCode',
  ];

  const KNOWN_RESOURCE_TYPES = [
    'Bundle', 'Composition', 'Patient', 'Practitioner', 'Organization',
    'AllergyIntolerance', 'MedicationStatement', 'MedicationRequest',
    'Condition', 'Observation', 'Procedure', 'Immunization',
    'Device', 'DeviceUseStatement',
  ];

  /**
   * Validate a parsed JSON object as an APS FHIR Bundle.
   * @param {object} bundle - The parsed JSON
   * @returns {{ valid: boolean, checks: Array, score: number, summary: string }}
   */
  function validate(bundle) {
    const checks = [];

    // 1. Structure checks
    checkStructure(bundle, checks);

    // 2. Composition checks
    checkComposition(bundle, checks);

    // 3. Reference integrity
    checkReferences(bundle, checks);

    // 4. Resource content
    checkResources(bundle, checks);

    // 5. Per-resource field validation
    checkResourceFields(bundle, checks);

    // 6. Terminology
    checkTerminology(bundle, checks);

    const passed = checks.filter(c => c.status === 'pass').length;
    const failed = checks.filter(c => c.status === 'fail').length;
    const warned = checks.filter(c => c.status === 'warn').length;
    const total = checks.length;
    const score = total > 0 ? Math.round((passed / total) * 100) : 0;
    const valid = failed === 0;

    let summary;
    if (valid && warned === 0) {
      summary = `Alle ${total} Pr\u00fcfungen bestanden`;
    } else if (valid) {
      summary = `${passed}/${total} bestanden, ${warned} Warnung${warned > 1 ? 'en' : ''}`;
    } else {
      summary = `${failed} Fehler, ${warned} Warnung${warned > 1 ? 'en' : ''}, ${passed} bestanden`;
    }

    return { valid, checks, score, summary };
  }

  // === Structure ===

  function checkStructure(bundle, checks) {
    // resourceType
    if (!bundle || typeof bundle !== 'object') {
      checks.push(fail('JSON-Objekt', 'Kein g\u00fcltiges JSON-Objekt'));
      return;
    }

    checks.push(bundle.resourceType === 'Bundle'
      ? pass('resourceType', 'resourceType ist "Bundle"')
      : fail('resourceType', `resourceType ist "${bundle.resourceType || 'fehlt'}", erwartet "Bundle"`)
    );

    checks.push(bundle.type === 'document'
      ? pass('Bundle.type', 'type ist "document"')
      : fail('Bundle.type', `type ist "${bundle.type || 'fehlt'}", erwartet "document"`)
    );

    // Profile
    const profiles = bundle.meta?.profile || [];
    const hasApsProfile = profiles.some(p => APS_PROFILES.some(ap => p.includes(ap) || ap.includes(p)));
    checks.push(hasApsProfile
      ? pass('APS-Profil', 'meta.profile enth\u00e4lt APS/IPS-Profil')
      : warn('APS-Profil', 'Kein APS/IPS-Profil in meta.profile gefunden')
    );

    // Timestamp
    checks.push(bundle.timestamp
      ? pass('Zeitstempel', `Bundle.timestamp: ${bundle.timestamp}`)
      : warn('Zeitstempel', 'Kein Bundle.timestamp vorhanden')
    );

    // Entries exist
    const entries = bundle.entry || [];
    checks.push(entries.length > 0
      ? pass('Eintr\u00e4ge', `${entries.length} Eintr\u00e4ge im Bundle`)
      : fail('Eintr\u00e4ge', 'Bundle enth\u00e4lt keine Eintr\u00e4ge (entry)')
    );
  }

  // === Composition ===

  function checkComposition(bundle, checks) {
    const entries = bundle.entry || [];
    if (entries.length === 0) return;

    const firstResource = entries[0]?.resource;
    checks.push(firstResource?.resourceType === 'Composition'
      ? pass('Composition', 'Erster Eintrag ist eine Composition')
      : fail('Composition', `Erster Eintrag ist "${firstResource?.resourceType || 'leer'}", erwartet "Composition"`)
    );

    if (firstResource?.resourceType !== 'Composition') return;
    const comp = firstResource;

    // Status
    checks.push(comp.status === 'final'
      ? pass('Composition.status', 'Status ist "final"')
      : warn('Composition.status', `Status ist "${comp.status || 'fehlt'}", empfohlen "final"`)
    );

    // Subject
    checks.push(comp.subject?.reference
      ? pass('Composition.subject', `Verweis auf Patient: ${comp.subject.reference}`)
      : fail('Composition.subject', 'Kein Patientenverweis (subject) in Composition')
    );

    // Type (LOINC 60591-5)
    const typeCoding = comp.type?.coding?.[0];
    checks.push(typeCoding?.code === '60591-5'
      ? pass('Composition.type', 'Type ist "Patient summary Document" (60591-5)')
      : warn('Composition.type', `Type-Code ist "${typeCoding?.code || 'fehlt'}", erwartet "60591-5"`)
    );

    // Required sections
    const sections = comp.section || [];
    const sectionCodes = sections.map(s => s.code?.coding?.[0]?.code).filter(Boolean);

    for (const req of REQUIRED_SECTIONS) {
      const found = sectionCodes.includes(req.loinc);
      const section = sections.find(s => s.code?.coding?.[0]?.code === req.loinc);
      const isEmpty = section?.emptyReason != null;
      const hasEntries = (section?.entry || []).length > 0;

      if (!found) {
        checks.push(warn(`Sektion: ${req.title}`, `Pflichtsektion "${req.title}" (${req.loinc}) fehlt`));
      } else if (isEmpty) {
        checks.push(pass(`Sektion: ${req.title}`, `Vorhanden mit emptyReason (keine Daten bekannt)`));
      } else if (hasEntries) {
        checks.push(pass(`Sektion: ${req.title}`, `Vorhanden mit ${section.entry.length} Eintr\u00e4gen`));
      } else {
        checks.push(warn(`Sektion: ${req.title}`, `Vorhanden, aber weder Eintr\u00e4ge noch emptyReason`));
      }
    }

    // Additional sections count
    const extraSections = sections.length - REQUIRED_SECTIONS.length;
    if (extraSections > 0) {
      checks.push(info('Weitere Sektionen', `${extraSections} weitere Sektion${extraSections > 1 ? 'en' : ''} vorhanden`));
    }
  }

  // === Reference Integrity ===

  function checkReferences(bundle, checks) {
    const entries = bundle.entry || [];
    if (entries.length === 0) return;

    const fullUrls = new Set(entries.map(e => e.fullUrl).filter(Boolean));
    const comp = entries[0]?.resource;
    if (comp?.resourceType !== 'Composition') return;

    // Check subject resolves
    if (comp.subject?.reference) {
      const resolved = fullUrls.has(comp.subject.reference);
      checks.push(resolved
        ? pass('Patient-Referenz', 'Composition.subject verweist auf vorhandene Ressource')
        : fail('Patient-Referenz', `Composition.subject "${comp.subject.reference}" nicht im Bundle gefunden`)
      );
    }

    // Check all section entry references resolve
    let unresolvedCount = 0;
    let totalRefs = 0;
    for (const section of (comp.section || [])) {
      for (const entry of (section.entry || [])) {
        totalRefs++;
        if (entry.reference && !fullUrls.has(entry.reference)) {
          unresolvedCount++;
        }
      }
    }

    if (totalRefs > 0) {
      checks.push(unresolvedCount === 0
        ? pass('Referenz-Integrit\u00e4t', `Alle ${totalRefs} Sektions-Referenzen aufgel\u00f6st`)
        : fail('Referenz-Integrit\u00e4t', `${unresolvedCount} von ${totalRefs} Referenzen nicht aufl\u00f6sbar`)
      );
    }

    // Check Patient resource exists
    const hasPatient = entries.some(e => e.resource?.resourceType === 'Patient');
    checks.push(hasPatient
      ? pass('Patient-Ressource', 'Patient-Ressource im Bundle vorhanden')
      : fail('Patient-Ressource', 'Keine Patient-Ressource im Bundle')
    );
  }

  // === Resource Content ===

  function checkResources(bundle, checks) {
    const entries = bundle.entry || [];
    if (entries.length === 0) return;

    const resourceTypes = entries.map(e => e.resource?.resourceType).filter(Boolean);
    const typeCounts = {};
    for (const t of resourceTypes) {
      typeCounts[t] = (typeCounts[t] || 0) + 1;
    }

    // Known resource types
    const unknownTypes = Object.keys(typeCounts).filter(t => !KNOWN_RESOURCE_TYPES.includes(t));
    if (unknownTypes.length > 0) {
      checks.push(info('Ressourcentypen', `Unbekannte Typen: ${unknownTypes.join(', ')}`));
    } else {
      checks.push(pass('Ressourcentypen', `Alle ${Object.keys(typeCounts).length} Typen sind g\u00fcltige FHIR-Ressourcen`));
    }

    // All entries have fullUrl
    const missingFullUrl = entries.filter(e => !e.fullUrl).length;
    checks.push(missingFullUrl === 0
      ? pass('fullUrl', 'Alle Eintr\u00e4ge haben eine fullUrl')
      : warn('fullUrl', `${missingFullUrl} Eintr\u00e4ge ohne fullUrl`)
    );

    // All entries have resource
    const missingResource = entries.filter(e => !e.resource).length;
    checks.push(missingResource === 0
      ? pass('Ressourcen', 'Alle Eintr\u00e4ge enthalten eine Ressource')
      : fail('Ressourcen', `${missingResource} Eintr\u00e4ge ohne Ressource`)
    );

    // Resource summary
    const summary = Object.entries(typeCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([t, c]) => `${t}: ${c}`)
      .join(', ');
    checks.push(info('Zusammenfassung', summary));
  }

  // === Per-Resource Field Validation ===

  const RESOURCE_RULES = {
    AllergyIntolerance: [
      { field: 'patient', label: 'patient' },
      { field: 'code', label: 'code (Allergen)' },
    ],
    Condition: [
      { field: 'subject', label: 'subject' },
      { field: 'code', label: 'code (Diagnose)' },
    ],
    MedicationStatement: [
      { field: 'subject', label: 'subject' },
      { field: 'status', label: 'status' },
      { fields: ['medicationCodeableConcept', 'medicationReference'], label: 'medication[x]' },
    ],
    Observation: [
      { field: 'subject', label: 'subject' },
      { field: 'code', label: 'code' },
      { field: 'status', label: 'status' },
    ],
    Patient: [
      { fields: ['name', 'identifier'], label: 'name oder identifier' },
    ],
    Immunization: [
      { field: 'vaccineCode', label: 'vaccineCode' },
      { field: 'status', label: 'status' },
    ],
    Procedure: [
      { field: 'code', label: 'code' },
      { field: 'status', label: 'status' },
    ],
  };

  const FHIR_DATE_RE = /^\d{4}(-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?)?)?$/;

  function checkResourceFields(bundle, checks) {
    const entries = bundle.entry || [];
    if (entries.length === 0) return;

    let missingFields = 0;
    let checkedResources = 0;
    const details = [];

    for (const entry of entries) {
      const res = entry.resource;
      if (!res) continue;
      const rules = RESOURCE_RULES[res.resourceType];
      if (!rules) continue;
      checkedResources++;

      for (const rule of rules) {
        let hasField;
        if (rule.fields) {
          hasField = rule.fields.some(f => res[f] != null);
        } else {
          hasField = res[rule.field] != null;
        }
        if (!hasField) {
          missingFields++;
          details.push(`${res.resourceType}/${res.id || '?'}: ${rule.label}`);
        }
      }
    }

    if (checkedResources > 0) {
      if (missingFields === 0) {
        checks.push(pass('Pflichtfelder', `Alle Pflichtfelder in ${checkedResources} Ressourcen vorhanden`));
      } else {
        const shown = details.slice(0, 5).join('; ');
        const more = details.length > 5 ? ` (+${details.length - 5} weitere)` : '';
        checks.push(warn('Pflichtfelder', `${missingFields} fehlende Felder: ${shown}${more}`));
      }
    }

    // Duplicate resource IDs
    const idMap = {};
    for (const entry of entries) {
      const res = entry.resource;
      if (!res?.id) continue;
      const key = `${res.resourceType}/${res.id}`;
      idMap[key] = (idMap[key] || 0) + 1;
    }
    const dupes = Object.entries(idMap).filter(([, c]) => c > 1);
    if (dupes.length > 0) {
      const list = dupes.map(([k, c]) => `${k} (${c}x)`).join(', ');
      checks.push(warn('Duplikate', `Doppelte Ressourcen-IDs: ${list}`));
    } else if (Object.keys(idMap).length > 0) {
      checks.push(pass('Duplikate', 'Keine doppelten Ressourcen-IDs'));
    }

    // Date format validation
    let badDates = 0;
    const dateFields = ['effectiveDateTime', 'onsetDateTime', 'performedDateTime', 'occurrenceDateTime', 'date', 'birthDate'];
    for (const entry of entries) {
      const res = entry.resource;
      if (!res) continue;
      for (const field of dateFields) {
        const val = res[field];
        if (val && typeof val === 'string' && !FHIR_DATE_RE.test(val)) {
          badDates++;
        }
      }
    }
    if (badDates > 0) {
      checks.push(warn('Datumsformat', `${badDates} Datum${badDates > 1 ? 'swerte' : ''} nicht im FHIR-Format`));
    } else {
      checks.push(pass('Datumsformat', 'Alle Datumswerte im g\u00fcltigen FHIR-Format'));
    }
  }

  // === Terminology ===

  function checkTerminology(bundle, checks) {
    const entries = bundle.entry || [];
    if (entries.length === 0) return;

    const allSystems = new Set();
    const unknownSystems = new Set();

    for (const entry of entries) {
      collectCodeSystems(entry.resource, allSystems);
    }

    for (const sys of allSystems) {
      if (!KNOWN_CODE_SYSTEMS.includes(sys) && !sys.startsWith('http://terminology.hl7.org/CodeSystem/')) {
        unknownSystems.add(sys);
      }
    }

    if (allSystems.size > 0) {
      checks.push(pass('Terminologien', `${allSystems.size} Codesystem${allSystems.size > 1 ? 'e' : ''} verwendet`));
    }

    if (unknownSystems.size > 0) {
      const list = [...unknownSystems].map(s => s.split('/').pop()).join(', ');
      checks.push(info('Externe Codesysteme', `${unknownSystems.size} nicht-standardm\u00e4\u00dfige Systeme: ${list}`));
    }
  }

  function collectCodeSystems(obj, systems) {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      obj.forEach(item => collectCodeSystems(item, systems));
      return;
    }
    if (obj.system && typeof obj.system === 'string' && obj.code) {
      systems.add(obj.system);
    }
    for (const val of Object.values(obj)) {
      collectCodeSystems(val, systems);
    }
  }

  // === Check helpers ===

  function pass(name, message) { return { name, status: 'pass', message, severity: 'info' }; }
  function fail(name, message) { return { name, status: 'fail', message, severity: 'error' }; }
  function warn(name, message) { return { name, status: 'warn', message, severity: 'warning' }; }
  function info(name, message) { return { name, status: 'info', message, severity: 'info' }; }

  // === Render validation results to HTML ===

  function renderResults(result) {
    const statusClass = result.valid ? 'valid' : 'invalid';
    const statusIcon = result.valid ? '\u2705' : '\u274c';
    const scoreClass = result.score >= 80 ? 'score-good' : result.score >= 50 ? 'score-ok' : 'score-bad';

    let html = `
      <div class="val-status val-status-${statusClass}">
        <span class="val-status-icon">${statusIcon}</span>
        <span class="val-status-text">${result.summary}</span>
        <span class="val-score ${scoreClass}">${result.score}%</span>
      </div>
      <div class="val-checks">
    `;

    for (const check of result.checks) {
      const icon = check.status === 'pass' ? '\u2705'
        : check.status === 'fail' ? '\u274c'
        : check.status === 'warn' ? '\u26a0\ufe0f'
        : '\u2139\ufe0f';
      html += `
        <div class="val-check val-check-${check.status}">
          <span class="val-check-icon">${icon}</span>
          <span class="val-check-name">${check.name}</span>
          <span class="val-check-msg">${check.message}</span>
        </div>
      `;
    }

    html += '</div>';
    return html;
  }

  return { validate, renderResults };
})();
