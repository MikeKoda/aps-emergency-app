/**
 * APS/IPS FHIR Bundle Parser
 * Parses an AtApsBundle (FHIR R4 document Bundle) into a structured summary.
 */
const APSParser = (() => {

  // APS section definitions: LOINC code → German title + priority
  const SECTION_DEFS = {
    '48765-2': { key: 'allergies',      title: 'Allergien und Intoleranzen', priority: 1, icon: '\u26A0' },
    '10160-0': { key: 'medications',    title: 'Medikationsliste',           priority: 2, icon: '\uD83D\uDC8A' },
    '11450-4': { key: 'conditions',     title: 'Problemliste',               priority: 3, icon: '\uD83D\uDD34' },
    '46264-8': { key: 'devices',        title: 'Medizinprodukte',            priority: 4, icon: '\uD83D\uDD27' },
    '47519-4': { key: 'procedures',     title: 'Prozeduren und Ma\u00DFnahmen',  priority: 5, icon: '\uD83C\uDFE5' },
    '11369-6': { key: 'immunizations',  title: 'Impfungen',                  priority: 6, icon: '\uD83D\uDC89' },
    '30954-2': { key: 'results',        title: 'Diagnostische Ergebnisse',   priority: 7, icon: '\uD83E\uDDEA' },
    '8716-3':  { key: 'vital_signs',    title: 'Vitalparameter',             priority: 8, icon: '\u2764' },
    '11348-0': { key: 'past_illness',   title: 'Fr\u00FChere Erkrankungen',  priority: 9, icon: '\uD83D\uDCC4' },
    '42348-3': { key: 'advance_dir',    title: 'Willenserkl\u00E4rungen',    priority: 10, icon: '\uD83D\uDCDD' },
    '104605-1':{ key: 'alerts',         title: 'Warnungen',                  priority: 11, icon: '\uD83D\uDEA8' },
    '47420-5': { key: 'functional',     title: 'Funktionsstatus',            priority: 12, icon: '\uD83C\uDFC3' },
    '10162-6': { key: 'pregnancy',      title: 'Schwangerschaft',            priority: 13, icon: '\uD83E\uDD30' },
    '29762-2': { key: 'social_history', title: 'Sozialanamnese',             priority: 14, icon: '\uD83D\uDC65' },
    '18776-5': { key: 'plan_of_care',   title: 'Behandlungsplan',            priority: 15, icon: '\uD83D\uDCCB' },
    '81338-6': { key: 'patient_story',  title: 'Patientenbericht',           priority: 16, icon: '\uD83D\uDCAC' },
  };

  // Terminology browser URLs by code system
  const CODE_SYSTEM_URLS = {
    'http://snomed.info/sct':
      (code) => `https://browser.ihtsdotools.org/?perspective=full&conceptId1=${code}`,
    'http://loinc.org':
      (code) => `https://loinc.org/${code}/`,
    'https://termgit.elga.gv.at/CodeSystem/asp-liste':
      (code) => `https://termgit.elga.gv.at/CodeSystem/asp-liste/concept/${code}`,
    'https://termgit.elga.gv.at/CodeSystem/eimpf-impfstoffe':
      (code) => `https://termgit.elga.gv.at/CodeSystem/eimpf-impfstoffe/concept/${code}`,
    'https://termgit.elga.gv.at/CodeSystem/medikationartanwendung':
      (code) => `https://termgit.elga.gv.at/CodeSystem/medikationartanwendung/concept/${code}`,
    'http://terminology.hl7.org/CodeSystem/v3-ActCode':
      (code) => `https://terminology.hl7.org/CodeSystem/v3-ActCode#${code}`,
    'http://hl7.org/fhir/sid/icd-10':
      (code) => `https://www.icd-code.de/icd/code/${code}.html`,
    'http://fhir.de/CodeSystem/bfarm/icd-10-gm':
      (code) => `https://www.icd-code.de/icd/code/${code}.html`,
    'http://unitsofmeasure.org':
      (code) => `https://ucum.org/ucum#${code}`,
  };

  // Short labels for code systems
  const CODE_SYSTEM_LABELS = {
    'http://snomed.info/sct': 'SNOMED CT',
    'http://loinc.org': 'LOINC',
    'https://termgit.elga.gv.at/CodeSystem/asp-liste': 'ASP-Liste',
    'https://termgit.elga.gv.at/CodeSystem/eimpf-impfstoffe': 'eImpf',
    'https://termgit.elga.gv.at/CodeSystem/medikationartanwendung': 'Anwendungsart',
    'http://hl7.org/fhir/sid/icd-10': 'ICD-10',
    'http://fhir.de/CodeSystem/bfarm/icd-10-gm': 'ICD-10-GM',
    'http://unitsofmeasure.org': 'UCUM',
  };

  // === Emergency medication alert rules ===
  // Each rule: { patterns: [regex], label: German label, severity: 'high'|'warning', info: why it matters }
  // Patterns match against UPPERCASE display text. Both brand names (AT/EU) and INN (generic) names.
  const MED_ALERT_RULES = [
    {
      category: 'anticoagulant',
      label: 'Antikoagulanz',
      severity: 'high',
      info: 'Blutungsrisiko, Reversal-Strategie erforderlich',
      patterns: [
        // DOACs
        /\bAPIXABAN\b/, /\bELIQUIS\b/,
        /\bRIVAROXABAN\b/, /\bXARELTO\b/,
        /\bDABIGATRAN\b/, /\bPRADAXA\b/,
        /\bEDOXABAN\b/, /\bLIXIANA\b/,
        // VKAs
        /\bPHENPROCOUMON\b/, /\bMARCOUMAR\b/, /\bMARCUMAR\b/, /\bFALITHROM\b/,
        /\bACENOCOUMAROL\b/, /\bSINTROM\b/,
        /\bWARFARIN\b/, /\bCOUMADIN\b/,
        // Heparins
        /\bHEPARIN\b/, /\bLIQUEMIN\b/,
        /\bENOXAPARIN\b/, /\bLOVENOX\b/, /\bCLEXANE\b/,
        /\bDALTEPARIN\b/, /\bFRAGMIN\b/,
        /\bNADROPARIN\b/, /\bFRAXIPARIN\b/,
        /\bTINZAPARIN\b/, /\bINNOHEP\b/,
        /\bCERTOPARIN\b/, /\bMONO.?EMBOLEX\b/,
        /\bFONDAPARINUX\b/, /\bARIXTRA\b/,
      ],
    },
    {
      category: 'antiplatelet',
      label: 'Thrombozytenaggregationshemmer',
      severity: 'high',
      info: 'Blutungsrisiko, perioperatives Management',
      patterns: [
        /\bCLOPIDOGREL\b/, /\bPLAVIX\b/,
        /\bPRASUGREL\b/, /\bEFIENT\b/,
        /\bTICAGRELOR\b/, /\bBRILIQUE\b/, /\bBRILINTA\b/,
        /\bTHROMBO.?ASS\b/, /\bASPIRIN.?PROTECT\b/, /\bASPIRIN.?CARDIO\b/, /\bHERZ.?ASS\b/,
      ],
    },
    {
      category: 'insulin',
      label: 'Insulin',
      severity: 'warning',
      info: 'Hypoglyk\u00E4mie-Risiko bei Bewusstlosigkeit',
      patterns: [
        /\bINSULIN\b/, /\bNOVORAPID\b/, /\bFIASP\b/, /\bHUMALOG\b/, /\bLYUMJEV\b/,
        /\bAPIDRA\b/, /\bLANTUS\b/, /\bTOUJEO\b/, /\bABASAGLAR\b/,
        /\bLEVEMIR\b/, /\bTRESIBA\b/, /\bACTRAPID\b/, /\bHUMULIN\b/, /\bINSUMAN\b/,
        /\bNOVOMIX\b/, /\bRYZODEG\b/,
        // Sulfonylureas (also hypoglycemia risk)
        /\bGLIMEPIRID\b/, /\bAMARYL\b/, /\bGLICLAZID\b/, /\bDIAMICRON\b/, /\bGLIBENCLAMID\b/, /\bEUGLUCON\b/,
      ],
    },
    {
      category: 'opioid',
      label: 'Opioid',
      severity: 'warning',
      info: 'Atemdepression, Naloxon bereithalten',
      patterns: [
        /\bMORPHIN\b/, /\bVENDAL\b/, /\bMUNDIDOL\b/, /\bMORAPID\b/,
        /\bFENTANYL\b/, /\bDUROGESIC\b/, /\bACTIQ\b/, /\bABSTRAL\b/,
        /\bOXYCODON\b/, /\bOXYCONTIN\b/, /\bOXYGEROLAN\b/,
        /\bHYDROMORPHON\b/, /\bHYDAL\b/, /\bPALLADON\b/,
        /\bTRAMADOL\b/, /\bTRAMAL\b/,
        /\bBUPRENORPHIN\b/, /\bTEMGESIC\b/, /\bTRANSTEC\b/, /\bSUBUTEX\b/,
        /\bPIRITRAMID\b/, /\bDIPIDOLOR\b/,
        /\bMETHADON\b/, /\bHEPTADON\b/,
        /\bTAPENTADOL\b/, /\bPALEXIA\b/,
      ],
    },
    {
      category: 'corticosteroid',
      label: 'Kortikosteroid',
      severity: 'warning',
      info: 'Nebennierenkrise bei abruptem Absetzen, Stressdosis',
      patterns: [
        /\bPREDNISOLON\b/, /\bPREDNISON\b/, /\bAPREDNISLON\b/, /\bDECORTIN\b/,
        /\bMETHYLPREDNISOLON\b/, /\bURBASON\b/,
        /\bDEXAMETHASON\b/, /\bFORTECORTIN\b/,
        /\bHYDROCORTISON\b/, /\bHYDROCORTON\b/,
        /\bBETAMETHASON\b/, /\bDIPROPHOS\b/,
      ],
    },
    {
      category: 'antiepileptic',
      label: 'Antiepileptikum',
      severity: 'warning',
      info: 'Krampfanfall-Risiko bei Dosisausfall',
      patterns: [
        /\bVALPROINS\u00C4URE\b/, /\bVALPROAT\b/, /\bDEPAKINE\b/, /\bCONVULEX\b/,
        /\bCARBAMAZEPIN\b/, /\bTEGRETOL\b/, /\bNEUROTOP\b/,
        /\bPHENYTOIN\b/, /\bEPANUTIN\b/, /\bPHENHYDAN\b/,
        /\bPHENOBARBITAL\b/, /\bLUMINAL\b/,
        /\bLEVETIRACETAM\b/, /\bKEPPRA\b/,
        /\bLAMOTRIGIN\b/, /\bLAMICTAL\b/,
        /\bLACOSAMID\b/, /\bVIMPAT\b/,
      ],
    },
    {
      category: 'immunosuppressant',
      label: 'Immunsuppressivum',
      severity: 'warning',
      info: 'Infektionsrisiko, atypische Symptome',
      patterns: [
        /\bCICLOSPORIN\b/, /\bSANDIMMUN\b/,
        /\bTACROLIMUS\b/, /\bPROGRAF\b/, /\bADVAGRAF\b/,
        /\bMYCOPHENOLAT\b/, /\bCELLCEPT\b/, /\bMYFORTIC\b/,
        /\bAZATHIOPRIN\b/, /\bIMUREK\b/,
        /\bMETHOTREXAT\b/,
        /\bSIROLIMUS\b/, /\bRAPAMUNE\b/,
        /\bEVEROLIMUS\b/, /\bCERTICAN\b/,
      ],
    },
    {
      category: 'cardiac-highrisk',
      label: 'Kardial hochriskant',
      severity: 'warning',
      info: 'Enge therapeutische Breite, Rhythmusst\u00F6rungen',
      patterns: [
        /\bDIGOXIN\b/, /\bLANICOR\b/,
        /\bAMIODARON\b/, /\bSEDACORON\b/, /\bCORDAREX\b/,
        /\bLITHIUM\b/, /\bQUILONUM\b/,
      ],
    },
  ];

  /**
   * Check a medication name against alert rules.
   * Returns array of { category, label, severity, info } or empty array.
   */
  function checkMedAlerts(displayName) {
    if (!displayName) return [];
    const upper = displayName.toUpperCase();
    const alerts = [];
    for (const rule of MED_ALERT_RULES) {
      if (rule.patterns.some(p => p.test(upper))) {
        alerts.push({ category: rule.category, label: rule.label, severity: rule.severity, info: rule.info });
      }
    }
    return alerts;
  }

  // Timing codes to German display
  const TIMING_MAP = {
    'MORN': 'morgens', 'AFT': 'nachmittags', 'EVE': 'abends', 'NIGHT': 'nachts',
    'MORN.early': 'fr\u00FCh morgens', 'MORN.late': 'sp\u00E4t morgens',
    'AFT.early': 'fr\u00FCh nachmittags', 'AFT.late': 'sp\u00E4t nachmittags',
    'EVE.early': 'fr\u00FCh abends', 'EVE.late': 'sp\u00E4t abends',
  };

  // Resource index — set during parse(), used by parseResource helpers
  let _resourceIndex = null;

  function parse(bundle) {
    if (!bundle || bundle.resourceType !== 'Bundle' || bundle.type !== 'document') {
      throw new Error('Kein g\u00FCltiges FHIR Document Bundle.');
    }

    const entries = bundle.entry || [];
    if (entries.length === 0) throw new Error('Bundle enth\u00E4lt keine Eintr\u00E4ge.');

    _resourceIndex = new Map();
    for (const entry of entries) {
      if (entry.fullUrl) _resourceIndex.set(entry.fullUrl, entry.resource);
      if (entry.resource?.id) _resourceIndex.set(entry.resource.id, entry.resource);
    }

    const composition = entries[0]?.resource;
    if (!composition || composition.resourceType !== 'Composition') {
      throw new Error('Erste Bundle-Entry ist keine Composition.');
    }

    const patient = parsePatient(resolveRef(composition.subject?.reference));
    const author = parseAuthor(composition.author);
    const custodian = parseCustodian(resolveRef(composition.custodian?.reference));

    const sections = [];
    for (const section of (composition.section || [])) {
      const loinc = section.code?.coding?.[0]?.code;
      const def = SECTION_DEFS[loinc] || { key: loinc || 'unknown', title: section.title || 'Unbekannt', priority: 99, icon: '\uD83D\uDCC4' };

      const isEmpty = !!section.emptyReason;
      const resources = [];

      if (!isEmpty && section.entry) {
        for (const ref of section.entry) {
          const res = resolveRef(ref.reference);
          if (res) resources.push(parseResource(res));
        }
      }

      sections.push({
        key: def.key,
        title: section.title || def.title,
        icon: def.icon,
        priority: def.priority,
        loinc,
        isEmpty,
        emptyReason: section.emptyReason?.coding?.[0]?.code,
        resources,
      });
    }

    sections.sort((a, b) => a.priority - b.priority);

    // Compute overall status summary
    const statusSummary = computeStatusSummary(sections);

    return { patient, author, custodian, date: composition.date, title: composition.title, status: composition.status, sections, statusSummary, bundle };
  }

  /**
   * Compute an overall status summary for the color-coded indicator.
   */
  function computeStatusSummary(sections) {
    const allergies = sections.find(s => s.key === 'allergies');
    const conditions = sections.find(s => s.key === 'conditions');
    const medications = sections.find(s => s.key === 'medications');
    const devices = sections.find(s => s.key === 'devices');

    const activeAllergies = allergies ? allergies.resources.filter(r => r.status === 'active').length : 0;
    const highCritAllergies = allergies ? allergies.resources.filter(r => r.severity === 'Hoch').length : 0;
    const activeConditions = conditions ? conditions.resources.filter(r => r.status === 'active').length : 0;
    const activeMeds = medications ? medications.resources.filter(r => r.status === 'active').length : 0;
    const activeDevices = devices ? devices.resources.filter(r => r.status === 'active').length : 0;
    const totalResources = sections.reduce((sum, s) => sum + s.resources.length, 0);

    // Count high-risk medications by category
    const highRiskMeds = medications ? medications.resources.filter(r => r.alerts && r.alerts.some(a => a.severity === 'high')).length : 0;

    // Severity: red if high-crit allergies, high-risk meds, many active conditions, or implants
    let severity = 'green';
    if (highCritAllergies > 0 || highRiskMeds > 0 || activeConditions >= 3 || activeDevices > 0) severity = 'red';
    else if (activeAllergies > 0 || activeConditions > 0 || activeMeds >= 3) severity = 'yellow';

    return {
      severity,
      activeAllergies,
      highCritAllergies,
      activeConditions,
      activeMeds,
      activeDevices,
      highRiskMeds,
      totalResources,
    };
  }

  function resolveRef(ref) {
    if (!ref) return null;
    return _resourceIndex?.get(ref) || null;
  }

  function parsePatient(res) {
    if (!res) return { name: 'Unbekannt', birthDate: null, gender: null, svnr: null, address: null };
    const name = res.name?.[0];
    const fullName = name ? [
      ...(name.prefix || []),
      ...(name.given || []),
      name.family
    ].filter(Boolean).join(' ') : 'Unbekannt';

    const svnr = res.identifier?.find(id =>
      id.type?.coding?.some(c => c.code === 'SS') || id.system === 'urn:oid:1.2.40.0.10.1.4.3.1'
    )?.value;

    const addr = res.address?.[0];
    const address = addr ? [addr.line?.join(', '), addr.postalCode, addr.city].filter(Boolean).join(', ') : null;

    const genderMap = { male: 'm\u00E4nnlich', female: 'weiblich', other: 'divers', unknown: 'unbekannt' };

    return {
      name: fullName,
      birthDate: res.birthDate,
      gender: genderMap[res.gender] || res.gender,
      svnr,
      address,
      age: res.birthDate ? calcAge(res.birthDate) : null,
    };
  }

  function calcAge(birthDate) {
    const today = new Date();
    const birth = new Date(birthDate);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  }

  function parseAuthor(authors) {
    if (!authors?.length) return null;
    const ref = authors[0];
    const res = resolveRef(ref.reference);
    if (!res) return { display: ref.display || 'Unbekannt', type: 'unknown' };
    if (res.resourceType === 'Practitioner') {
      const name = res.name?.[0];
      const fullName = name ? [
        ...(name.prefix || []),
        ...(name.given || []),
        name.family
      ].filter(Boolean).join(' ') : ref.display || 'Unbekannt';
      return { display: fullName, type: 'Practitioner' };
    }
    if (res.resourceType === 'Device') {
      return { display: res.deviceName?.[0]?.name || ref.display || 'Automatisch generiert', type: 'Device' };
    }
    return { display: ref.display || res.name || 'Unbekannt', type: res.resourceType };
  }

  function parseCustodian(res) {
    if (!res) return null;
    return { name: res.name || 'Unbekannt' };
  }

  function parseResource(res) {
    const base = { resourceType: res.resourceType, id: res.id, raw: res };

    switch (res.resourceType) {
      case 'Condition':          return { ...base, ...parseCondition(res) };
      case 'AllergyIntolerance': return { ...base, ...parseAllergy(res) };
      case 'MedicationStatement':return { ...base, ...parseMedicationStatement(res) };
      case 'Observation':        return { ...base, ...parseObservation(res) };
      case 'Procedure':          return { ...base, ...parseProcedure(res) };
      case 'Immunization':       return { ...base, ...parseImmunization(res) };
      case 'DeviceUseStatement': return { ...base, ...parseDeviceUse(res) };
      default:
        const info = getCodeInfo(res.code);
        return { ...base, display: info.display || res.resourceType, codings: info.codings, codeOnly: !info.hasHumanDisplay, detail: '' };
    }
  }

  function parseCondition(res) {
    const status = res.clinicalStatus?.coding?.[0]?.code || 'unknown';
    const verification = res.verificationStatus?.coding?.[0]?.code;
    const onset = res.onsetDateTime ? formatDate(res.onsetDateTime) : null;
    const info = getCodeInfo(res.code);
    return {
      display: info.display || 'Unbekannte Diagnose',
      codings: info.codings,
      codeOnly: !info.hasHumanDisplay,
      status, statusDisplay: translateStatus(status),
      verification, onset,
      detail: onset ? `seit ${onset}` : '',
    };
  }

  function parseAllergy(res) {
    const status = res.clinicalStatus?.coding?.[0]?.code || 'unknown';
    const severity = res.criticality;
    const reactions = (res.reaction || []).map(r => ({
      manifestation: r.manifestation?.map(m => getCodeInfo(m).display).filter(Boolean).join(', '),
      severity: r.severity,
    }));
    const info = getCodeInfo(res.code);
    return {
      display: info.display || 'Unbekanntes Allergen',
      codings: info.codings,
      codeOnly: !info.hasHumanDisplay,
      status, statusDisplay: translateStatus(status),
      severity: severity === 'high' ? 'Hoch' : severity === 'low' ? 'Niedrig' : severity === 'unable-to-assess' ? 'Nicht beurteilbar' : null,
      reactions,
      detail: severity === 'high' ? 'Schwer' : '',
    };
  }

  function parseMedicationStatement(res) {
    const medCode = res.medicationCodeableConcept;
    const status = res.status || 'unknown';
    const dosage = res.dosage?.[0];
    let dosageText = '';
    if (dosage) {
      const dose = dosage.doseAndRate?.[0]?.doseQuantity;
      const timing = dosage.timing?.repeat?.when?.[0];
      const parts = [];
      if (dose) parts.push(`${dose.value} ${dose.unit || dose.code || ''}`);
      if (timing) parts.push(TIMING_MAP[timing] || timing);
      if (dosage.route) parts.push(getCodeInfo(dosage.route).display);
      dosageText = parts.join(', ');
    }
    const info = getCodeInfo(medCode);
    const display = info.display || 'Unbekanntes Medikament';
    const alerts = checkMedAlerts(display);
    return {
      display,
      codings: info.codings,
      codeOnly: !info.hasHumanDisplay,
      alerts,
      status, statusDisplay: translateMedStatus(status),
      dosage: dosageText,
      start: res.effectivePeriod?.start ? formatDate(res.effectivePeriod.start) : null,
      detail: dosageText,
    };
  }

  function parseObservation(res) {
    let value = '';
    if (res.valueQuantity) {
      value = `${formatNumber(res.valueQuantity.value)} ${res.valueQuantity.unit || res.valueQuantity.code || ''}`;
    } else if (res.valueCodeableConcept) {
      value = getCodeInfo(res.valueCodeableConcept).display;
    } else if (res.valueString) {
      value = res.valueString;
    } else if (res.component && res.component.length > 0) {
      // Panel observation (e.g. blood pressure with systolic/diastolic components)
      value = res.component.map(c => {
        const label = c.code?.coding?.[0]?.display || c.code?.coding?.[0]?.code || '';
        const val = c.valueQuantity ? `${formatNumber(c.valueQuantity.value)}` : '';
        const unit = c.valueQuantity?.unit || c.valueQuantity?.code || '';
        return `${val}`;
      }).join('/') + ' ' + (res.component[0]?.valueQuantity?.unit || res.component[0]?.valueQuantity?.code || '');
    }
    const info = getCodeInfo(res.code);
    return {
      display: info.display || 'Unbekannte Beobachtung',
      codings: info.codings,
      codeOnly: !info.hasHumanDisplay,
      value,
      effectiveDate: res.effectiveDateTime ? formatDate(res.effectiveDateTime) : null,
      detail: value,
    };
  }

  function parseProcedure(res) {
    const performed = res.performedDateTime ? formatDate(res.performedDateTime)
      : res.performedPeriod?.start ? formatDate(res.performedPeriod.start) : null;
    const info = getCodeInfo(res.code);
    return {
      display: info.display || 'Unbekannter Eingriff',
      codings: info.codings,
      codeOnly: !info.hasHumanDisplay,
      status: res.status,
      performed,
      detail: performed || '',
    };
  }

  function parseImmunization(res) {
    const info = getCodeInfo(res.vaccineCode);
    return {
      display: info.display || 'Unbekannte Impfung',
      codings: info.codings,
      codeOnly: !info.hasHumanDisplay,
      status: res.status,
      date: res.occurrenceDateTime ? formatDate(res.occurrenceDateTime) : null,
      detail: res.occurrenceDateTime ? formatDate(res.occurrenceDateTime) : '',
    };
  }

  function parseDeviceUse(res) {
    const deviceRes = resolveRef(res.device?.reference);
    let display = res.device?.display || 'Unbekanntes Ger\u00E4t';
    let codings = [];
    let codeOnly = false;

    if (deviceRes) {
      const typeInfo = getCodeInfo(deviceRes.type);
      const deviceName = deviceRes.deviceName?.[0]?.name;
      display = deviceName || typeInfo.display || display;
      codings = typeInfo.codings;
      codeOnly = !deviceName && !typeInfo.hasHumanDisplay;
      if (display.startsWith('Verwendetes Ger\u00E4t: ')) {
        display = display.replace('Verwendetes Ger\u00E4t: ', '');
      }
    }

    const timing = res.timingPeriod?.start ? formatDate(res.timingPeriod.start) : null;
    return { display, codings, codeOnly, status: res.status, detail: timing ? `seit ${timing}` : '' };
  }

  // === Code helpers ===

  /**
   * Extract display text and all codings from a CodeableConcept.
   * Returns { display, codings, hasHumanDisplay }
   *   hasHumanDisplay: true if there's a real text/display, false if display is derived from code only
   */
  function getCodeInfo(codeable) {
    if (!codeable) return { display: null, codings: [], hasHumanDisplay: false };

    const codings = (codeable.coding || []).map(c => {
      const urlFn = CODE_SYSTEM_URLS[c.system];
      return {
        system: c.system || null,
        code: c.code || null,
        display: c.display || null,
        url: (urlFn && c.code) ? urlFn(c.code) : null,
        systemLabel: CODE_SYSTEM_LABELS[c.system] || shortenSystem(c.system),
      };
    });

    // Check if we have a real human-readable display
    const hasHumanDisplay = !!(codeable.text || codings.some(c => c.display));

    const display = codeable.text
      || codings.find(c => c.display)?.display
      || (codings.length > 0 ? `${codings[0].systemLabel} ${codings[0].code}` : null);

    return { display, codings, hasHumanDisplay };
  }

  function shortenSystem(system) {
    if (!system) return '';
    const parts = system.replace(/\/$/, '').split('/');
    return parts[parts.length - 1] || system;
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d)) return isoString;
    return d.toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function formatNumber(n) {
    if (typeof n !== 'number') return n;
    return Number.isInteger(n) ? n.toString() : n.toFixed(1);
  }

  function translateStatus(status) {
    const map = {
      active: 'Aktiv', inactive: 'Inaktiv', resolved: 'Behoben',
      recurrence: 'Rezidiv', remission: 'Remission',
      confirmed: 'Best\u00E4tigt', unconfirmed: 'Unbest\u00E4tigt',
      provisional: 'Vorl\u00E4ufig', refuted: 'Widerlegt',
    };
    return map[status] || status;
  }

  function translateMedStatus(status) {
    const map = {
      active: 'Aktiv', completed: 'Abgeschlossen', 'on-hold': 'Pausiert',
      stopped: 'Abgesetzt', 'entered-in-error': 'Fehleingabe',
      intended: 'Geplant', 'not-taken': 'Nicht eingenommen', unknown: 'Unbekannt',
    };
    return map[status] || status;
  }

  return { parse, SECTION_DEFS, CODE_SYSTEM_URLS, CODE_SYSTEM_LABELS };
})();
