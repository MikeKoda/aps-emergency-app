/**
 * APS Viewer — Main application logic
 * Handles file upload, drag & drop, paste, view switching, and PWA registration.
 */
(() => {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  let currentSummary = null;

  // === File Input ===
  const fileInput = $('#file-input');
  const dropZone = $('#drop-zone');
  const pasteBtn = $('#paste-btn');
  const pasteArea = $('#paste-area');
  const jsonInput = $('#json-input');
  const parseBtn = $('#parse-btn');
  const cancelPasteBtn = $('#cancel-paste-btn');
  const errorMsg = $('#error-msg');
  const uploadArea = $('#upload-area');
  const summaryEl = $('#summary');
  const backBtn = $('#back-btn');
  const loadSampleBtn = $('#load-sample-btn');

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) loadFile(e.target.files[0]);
  });

  // Drag & drop
  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length) loadFile(e.dataTransfer.files[0]);
  });

  // Paste
  pasteBtn.addEventListener('click', () => {
    pasteArea.classList.remove('hidden');
    jsonInput.focus();
  });
  cancelPasteBtn.addEventListener('click', () => {
    pasteArea.classList.add('hidden');
    jsonInput.value = '';
  });
  parseBtn.addEventListener('click', () => {
    const text = jsonInput.value.trim();
    if (!text) return showError('Bitte JSON eingeben.');
    parseAndRender(text);
  });

  // Back button
  backBtn.addEventListener('click', () => {
    summaryEl.classList.add('hidden');
    uploadArea.classList.remove('hidden');
    errorMsg.classList.add('hidden');
    currentSummary = null;
  });

  // Sample bundle
  loadSampleBtn.addEventListener('click', loadSample);

  // Open validator directly
  $('#open-validator-btn').addEventListener('click', () => {
    uploadArea.classList.add('hidden');
    summaryEl.classList.remove('hidden');
    switchView('validator');
  });

  // Print / PDF
  $('#print-btn').addEventListener('click', () => {
    // Switch to card view for printing
    const currentView = document.querySelector('.view-toggle .btn.active')?.dataset.view;
    if (currentView !== 'card') switchView('card');
    // Stamp current date on card header for the print
    const header = document.querySelector('.card-header');
    if (header) header.setAttribute('data-print-date', new Date().toLocaleDateString('de-AT'));
    window.print();
  });

  // Privacy toggle
  const privacyBtn = $('#privacy-btn');
  privacyBtn.addEventListener('click', () => {
    const isPrivate = APSRenderer.togglePrivacy();
    privacyBtn.innerHTML = isPrivate ? '&#128065;&#8205;&#128488; Verborgen' : '&#128065; Sichtbar';
    privacyBtn.classList.toggle('privacy-active', isPrivate);
  });

  // View toggle
  $$('.view-toggle .btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // === Load file ===
  function loadFile(file) {
    if (!file.name.endsWith('.json') && file.type !== 'application/json') {
      return showError('Bitte eine .json Datei ausw\u00E4hlen.');
    }
    const reader = new FileReader();
    reader.onload = () => parseAndRender(reader.result);
    reader.onerror = () => showError('Datei konnte nicht gelesen werden.');
    reader.readAsText(file);
  }

  // === Parse and render ===
  function parseAndRender(jsonText) {
    hideError();
    try {
      const bundle = JSON.parse(jsonText);
      currentSummary = APSParser.parse(bundle);
    } catch (e) {
      return showError(`Fehler: ${e.message}`);
    }

    uploadArea.classList.add('hidden');
    summaryEl.classList.remove('hidden');

    APSRenderer.renderCard(currentSummary);
    APSRenderer.renderDetail(currentSummary);
    APSRenderer.renderJSON(currentSummary);

    switchView('card');
  }

  // === Validator ===
  const validatorInput = $('#validator-input');
  const validatorResults = $('#validator-results');
  const editorHighlight = $('#editor-highlight-code');
  const editorGutter = $('#editor-gutter');
  const editorWrap = validatorInput.parentElement;
  const errorBar = $('#validator-error-bar');
  let validatorDebounce = null;
  let currentErrorLine = -1;

  // --- Syntax highlighting ---
  function highlightJSON(text) {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"(\\.|[^"\\])*"\s*:/g, m => `<span class="hl-key">${m}</span>`)
      .replace(/"(\\.|[^"\\])*"/g, m => `<span class="hl-string">${m}</span>`)
      .replace(/\b(-?\d+\.?\d*([eE][+-]?\d+)?)\b/g, '<span class="hl-number">$1</span>')
      .replace(/\b(true|false)\b/g, '<span class="hl-bool">$1</span>')
      .replace(/\bnull\b/g, '<span class="hl-null">null</span>')
      .replace(/[{}[\]]/g, m => `<span class="hl-brace">${m}</span>`);
  }

  function updateHighlight() {
    const text = validatorInput.value;
    let html = highlightJSON(text);
    // Mark error line if present
    if (currentErrorLine > 0) {
      const lines = html.split('\n');
      if (lines[currentErrorLine - 1] !== undefined) {
        lines[currentErrorLine - 1] = `<span class="hl-error-line">${lines[currentErrorLine - 1]}</span>`;
      }
      html = lines.join('\n');
    }
    editorHighlight.innerHTML = html + '\n';
    updateGutter(text);
  }

  function updateGutter(text) {
    const lineCount = (text || '').split('\n').length;
    let html = '';
    for (let i = 1; i <= lineCount; i++) {
      const cls = i === currentErrorLine ? 'gutter-line gutter-line-error' : 'gutter-line';
      html += `<span class="${cls}">${i}</span>`;
    }
    editorGutter.innerHTML = html;
  }

  // Sync scroll between textarea and highlight/gutter
  validatorInput.addEventListener('scroll', () => {
    $('#editor-highlight').scrollTop = validatorInput.scrollTop;
    $('#editor-highlight').scrollLeft = validatorInput.scrollLeft;
    editorGutter.scrollTop = validatorInput.scrollTop;
  });

  // Listen for edits
  ['input', 'paste', 'change', 'keyup'].forEach(evt => {
    validatorInput.addEventListener(evt, () => {
      updateHighlight();
      clearTimeout(validatorDebounce);
      validatorDebounce = setTimeout(runValidation, 500);
    });
  });

  // --- Error line detection ---
  function getErrorLine(text, errorMsg) {
    // Try "position N" from error message
    const posMatch = errorMsg.match(/position\s+(\d+)/i);
    if (posMatch) {
      const pos = parseInt(posMatch[1], 10);
      const before = text.substring(0, pos);
      return before.split('\n').length;
    }
    // Try "line N column M"
    const lineMatch = errorMsg.match(/line\s+(\d+)/i);
    if (lineMatch) return parseInt(lineMatch[1], 10);
    return -1;
  }

  // --- Format button ---
  $('#format-btn').addEventListener('click', () => {
    const text = validatorInput.value.trim();
    if (!text) return;
    try {
      const obj = JSON.parse(text);
      validatorInput.value = JSON.stringify(obj, null, 2);
      currentErrorLine = -1;
      errorBar.classList.add('hidden');
      updateHighlight();
      runValidation();
    } catch (e) {
      // Can't format invalid JSON — just run validation to show the error
      runValidation();
    }
  });

  // --- Share button ---
  $('#share-btn').addEventListener('click', () => {
    const text = validatorInput.value.trim();
    if (!text) return;
    if (text.length > 50000) {
      showToast('Bundle zu gro\u00df zum Teilen (>50KB)');
      return;
    }
    try {
      const compressed = btoa(unescape(encodeURIComponent(text)));
      const url = `${location.origin}${location.pathname}#v=${compressed}`;
      navigator.clipboard.writeText(url).then(() => showToast('Link kopiert!'));
    } catch (e) {
      showToast('Fehler beim Erstellen des Links');
    }
  });

  function showToast(msg) {
    let toast = document.querySelector('.share-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'share-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2000);
  }

  // --- Load from URL fragment ---
  function loadFromHash() {
    const hash = location.hash;
    if (!hash.startsWith('#v=')) return;
    try {
      const encoded = hash.substring(3);
      const text = decodeURIComponent(escape(atob(encoded)));
      validatorInput.value = text;
      uploadArea.classList.add('hidden');
      summaryEl.classList.remove('hidden');
      switchView('validator');
      updateHighlight();
      runValidation();
    } catch (e) { /* ignore bad hash */ }
  }

  // --- Validation ---
  function runValidation() {
    const text = validatorInput.value.trim();
    currentErrorLine = -1;
    errorBar.classList.add('hidden');

    if (!text) {
      validatorResults.innerHTML = '<div class="val-placeholder">JSON eingeben oder einf\u00fcgen, um die Validierung zu starten.</div>';
      updateHighlight();
      return;
    }

    let bundle;
    try {
      bundle = JSON.parse(text);
    } catch (e) {
      currentErrorLine = getErrorLine(text, e.message);
      errorBar.textContent = `Zeile ${currentErrorLine > 0 ? currentErrorLine : '?'}: ${e.message}`;
      errorBar.classList.remove('hidden');
      updateHighlight();
      validatorResults.innerHTML = `
        <div class="val-status val-status-invalid">
          <span class="val-status-icon">\u274c</span>
          <span class="val-status-text">JSON-Syntaxfehler</span>
        </div>
        <div class="val-checks">
          <div class="val-check val-check-fail">
            <span class="val-check-icon">\u274c</span>
            <span class="val-check-name">JSON-Syntax</span>
            <span class="val-check-msg">${e.message}</span>
          </div>
        </div>`;
      return;
    }

    updateHighlight();
    const result = APSValidator.validate(bundle);
    validatorResults.innerHTML = APSValidator.renderResults(result);

    // Update URL hash silently
    if (text.length <= 50000) {
      try {
        const compressed = btoa(unescape(encodeURIComponent(text)));
        history.replaceState(null, '', `#v=${compressed}`);
      } catch (e) { /* ignore */ }
    }
  }

  // Load from hash on startup (deferred)
  setTimeout(loadFromHash, 100);

  // === View switching ===
  function switchView(view) {
    $$('.view-toggle .btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $('#card-view').classList.toggle('hidden', view !== 'card');
    $('#detail-view').classList.toggle('hidden', view !== 'detail');
    $('#json-view').classList.toggle('hidden', view !== 'json');
    $('#validator-view').classList.toggle('hidden', view !== 'validator');

    // Pre-fill validator with current bundle JSON
    if (view === 'validator' && currentSummary && !validatorInput.value.trim()) {
      validatorInput.value = JSON.stringify(currentSummary.bundle, null, 2);
      runValidation();
    }
  }

  // === Sample data ===
  function loadSample() {
    const sample = generateSampleBundle();
    parseAndRender(JSON.stringify(sample));
  }

  function generateSampleBundle() {
    const pid = 'p1', oid = 'o1', aid = 'a1';
    const sec = (title, code, entries, emptyReason) => {
      const s = { title, code: { coding: [{ system: 'http://loinc.org', code }] }, text: { status: 'empty', div: '<div xmlns="http://www.w3.org/1999/xhtml"></div>' } };
      if (emptyReason) s.emptyReason = { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/list-empty-reason', code: 'nilknown' }] };
      else s.entry = entries.map(id => ({ reference: `urn:uuid:${id}` }));
      return s;
    };
    return {
      resourceType: 'Bundle', id: 'sample-emergency',
      meta: { profile: ['https://fhir.hl7.at/elga/aps/r4/StructureDefinition/at-aps-bundle'] },
      type: 'document', timestamp: new Date().toISOString(),
      entry: [
        // === Composition ===
        { fullUrl: 'urn:uuid:comp1', resource: {
          resourceType: 'Composition', id: 'comp1', status: 'final',
          type: { coding: [{ system: 'http://loinc.org', code: '60591-5', display: 'Patient summary Document' }] },
          subject: { reference: `urn:uuid:${pid}`, display: 'Maria Musterfrau' },
          date: '2026-03-26T10:00:00+01:00',
          author: [{ reference: `urn:uuid:${aid}`, display: 'Dr. Hans Huber' }],
          title: 'International Patient Summary - Austrian Patient Summary',
          custodian: { reference: `urn:uuid:${oid}`, display: 'AKH Wien, Innere Medizin' },
          section: [
            sec('Allergien und Intoleranzen', '48765-2', ['allergy1', 'allergy2', 'allergy3']),
            sec('Medikationsliste', '10160-0', ['med1', 'med2', 'med3', 'med4', 'med5', 'med6', 'med7']),
            sec('Problemliste', '11450-4', ['cond1', 'cond2', 'cond3', 'cond4']),
            sec('Medizinprodukte', '46264-8', ['devuse1', 'devuse2']),
            sec('Prozeduren und Ma\u00DFnahmen', '47519-4', ['proc1', 'proc2']),
            sec('Vitalparameter', '8716-3', ['vs1', 'vs2', 'vs3', 'vs4']),
            sec('Impfungen', '11369-6', ['imm1', 'imm2', 'imm3']),
          ]
        }},

        // === Patient ===
        { fullUrl: `urn:uuid:${pid}`, resource: {
          resourceType: 'Patient', id: pid,
          name: [{ family: 'Musterfrau', given: ['Maria', 'Elisabeth'] }],
          gender: 'female', birthDate: '1958-03-15',
          identifier: [{ type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'SS' }] }, system: 'urn:oid:1.2.40.0.10.1.4.3.1', value: '1234150358' }],
          address: [{ line: ['Hauptstra\u00DFe 42/3'], city: 'Wien', postalCode: '1010', country: 'AUT' }],
        }},
        { fullUrl: `urn:uuid:${oid}`, resource: { resourceType: 'Organization', id: oid, name: 'AKH Wien, Innere Medizin' }},
        { fullUrl: `urn:uuid:${aid}`, resource: { resourceType: 'Practitioner', id: aid, name: [{ prefix: ['Prim. Dr.'], given: ['Hans'], family: 'Huber' }] }},

        // === Allergies (with severity) ===
        { fullUrl: 'urn:uuid:allergy1', resource: {
          resourceType: 'AllergyIntolerance', id: 'allergy1',
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: 'active' }] },
          verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-verification', code: 'confirmed' }] },
          code: { coding: [{ system: 'http://snomed.info/sct', code: '764146007', display: 'Penicillin' }] },
          criticality: 'high',
          patient: { reference: `urn:uuid:${pid}` },
          reaction: [{ manifestation: [{ coding: [{ system: 'http://snomed.info/sct', code: '39579001', display: 'Anaphylaxie' }] }], severity: 'severe' }],
        }},
        { fullUrl: 'urn:uuid:allergy2', resource: {
          resourceType: 'AllergyIntolerance', id: 'allergy2',
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: 'active' }] },
          verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-verification', code: 'confirmed' }] },
          code: { coding: [{ system: 'http://snomed.info/sct', code: '111088007', display: 'Latex' }] },
          criticality: 'high',
          patient: { reference: `urn:uuid:${pid}` },
          reaction: [{ manifestation: [{ coding: [{ system: 'http://snomed.info/sct', code: '271807003', display: 'Hautausschlag' }] }], severity: 'moderate' }],
        }},
        { fullUrl: 'urn:uuid:allergy3', resource: {
          resourceType: 'AllergyIntolerance', id: 'allergy3',
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: 'active' }] },
          code: { coding: [{ system: 'http://snomed.info/sct', code: '387207008', display: 'Ibuprofen' }] },
          criticality: 'low',
          patient: { reference: `urn:uuid:${pid}` },
        }},

        // === Medications (including anticoagulant) ===
        { fullUrl: 'urn:uuid:med1', resource: {
          resourceType: 'MedicationStatement', id: 'med1', status: 'active',
          medicationCodeableConcept: { coding: [{ system: 'https://termgit.elga.gv.at/CodeSystem/asp-liste', code: '4464978', display: 'ELIQUIS FTBL 5MG' }] },
          subject: { reference: `urn:uuid:${pid}` },
          effectivePeriod: { start: '2024-02-10' },
          dosage: [{ doseAndRate: [{ doseQuantity: { value: 1, unit: 'Tablet', code: '{TAB}' } }], timing: { repeat: { when: ['MORN', 'EVE'] } } }],
        }},
        { fullUrl: 'urn:uuid:med2', resource: {
          resourceType: 'MedicationStatement', id: 'med2', status: 'active',
          medicationCodeableConcept: { coding: [{ system: 'https://termgit.elga.gv.at/CodeSystem/asp-liste', code: '1350159', display: 'METFORMIN HEXAL TBL 850MG' }] },
          subject: { reference: `urn:uuid:${pid}` },
          effectivePeriod: { start: '2023-01-15' },
          dosage: [{ doseAndRate: [{ doseQuantity: { value: 1, unit: 'Tablet' } }], timing: { repeat: { when: ['MORN', 'EVE'] } } }],
        }},
        { fullUrl: 'urn:uuid:med3', resource: {
          resourceType: 'MedicationStatement', id: 'med3', status: 'active',
          medicationCodeableConcept: { coding: [{ system: 'https://termgit.elga.gv.at/CodeSystem/asp-liste', code: '1325490', display: 'RAMIPRIL 1A TBL 5MG' }] },
          subject: { reference: `urn:uuid:${pid}` },
          effectivePeriod: { start: '2022-06-01' },
          dosage: [{ doseAndRate: [{ doseQuantity: { value: 1, unit: 'Tablet' } }], timing: { repeat: { when: ['MORN'] } } }],
        }},
        { fullUrl: 'urn:uuid:med4', resource: {
          resourceType: 'MedicationStatement', id: 'med4', status: 'active',
          medicationCodeableConcept: { coding: [{ system: 'https://termgit.elga.gv.at/CodeSystem/asp-liste', code: '1396537', display: 'BISOPROLOL 1A FTBL 5MG' }] },
          subject: { reference: `urn:uuid:${pid}` },
          effectivePeriod: { start: '2024-01-20' },
          dosage: [{ doseAndRate: [{ doseQuantity: { value: 1, unit: 'Tablet' } }], timing: { repeat: { when: ['MORN'] } } }],
        }},
        { fullUrl: 'urn:uuid:med5', resource: {
          resourceType: 'MedicationStatement', id: 'med5', status: 'completed',
          medicationCodeableConcept: { coding: [{ display: 'AMOXICILLIN KPS 500MG' }] },
          subject: { reference: `urn:uuid:${pid}` },
          effectivePeriod: { start: '2026-02-01' },
          dosage: [{ doseAndRate: [{ doseQuantity: { value: 1, unit: 'Kapsel' } }], timing: { repeat: { when: ['MORN', 'AFT', 'EVE'] } } }],
        }},
        { fullUrl: 'urn:uuid:med6', resource: {
          resourceType: 'MedicationStatement', id: 'med6', status: 'active',
          medicationCodeableConcept: { coding: [{ display: 'HYDAL RETARD KPS 4MG' }] },
          subject: { reference: `urn:uuid:${pid}` },
          effectivePeriod: { start: '2025-12-01' },
          dosage: [{ doseAndRate: [{ doseQuantity: { value: 1, unit: 'Kapsel' } }], timing: { repeat: { when: ['MORN', 'EVE'] } } }],
        }},
        { fullUrl: 'urn:uuid:med7', resource: {
          resourceType: 'MedicationStatement', id: 'med7', status: 'active',
          medicationCodeableConcept: { coding: [{ display: 'APREDNISLON TBL 5MG' }] },
          subject: { reference: `urn:uuid:${pid}` },
          effectivePeriod: { start: '2025-06-15' },
          dosage: [{ doseAndRate: [{ doseQuantity: { value: 2, unit: 'Tablet' } }], timing: { repeat: { when: ['MORN'] } } }],
        }},

        // === Conditions ===
        { fullUrl: 'urn:uuid:cond1', resource: {
          resourceType: 'Condition', id: 'cond1',
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
          verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'confirmed' }] },
          code: { coding: [{ system: 'http://snomed.info/sct', code: '49436004', display: 'Vorhofflimmern' }] },
          subject: { reference: `urn:uuid:${pid}` }, onsetDateTime: '2024-01-05',
        }},
        { fullUrl: 'urn:uuid:cond2', resource: {
          resourceType: 'Condition', id: 'cond2',
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
          verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'confirmed' }] },
          code: { coding: [{ system: 'http://snomed.info/sct', code: '73211009', display: 'Diabetes mellitus Typ 2' }] },
          subject: { reference: `urn:uuid:${pid}` }, onsetDateTime: '2020-03-10',
        }},
        { fullUrl: 'urn:uuid:cond3', resource: {
          resourceType: 'Condition', id: 'cond3',
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
          code: { coding: [{ system: 'http://snomed.info/sct', code: '38341003', display: 'Arterielle Hypertonie' }] },
          subject: { reference: `urn:uuid:${pid}` }, onsetDateTime: '2018-11-20',
        }},
        { fullUrl: 'urn:uuid:cond4', resource: {
          resourceType: 'Condition', id: 'cond4',
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'resolved' }] },
          code: { coding: [{ system: 'http://snomed.info/sct', code: '22298006', display: 'Myokardinfarkt' }] },
          subject: { reference: `urn:uuid:${pid}` }, onsetDateTime: '2023-11-15',
        }},

        // === Devices (with referenced Device resources) ===
        { fullUrl: 'urn:uuid:device1', resource: {
          resourceType: 'Device', id: 'device1',
          type: { coding: [{ system: 'http://snomed.info/sct', code: '14106009', display: 'Herzschrittmacher' }] },
          deviceName: [{ name: 'Medtronic Micra AV', type: 'user-friendly-name' }],
          patient: { reference: `urn:uuid:${pid}` },
        }},
        { fullUrl: 'urn:uuid:devuse1', resource: {
          resourceType: 'DeviceUseStatement', id: 'devuse1', status: 'active',
          subject: { reference: `urn:uuid:${pid}` },
          device: { reference: 'urn:uuid:device1', display: 'Medtronic Micra AV' },
          timingPeriod: { start: '2024-02-15' },
        }},
        { fullUrl: 'urn:uuid:device2', resource: {
          resourceType: 'Device', id: 'device2',
          type: { coding: [{ system: 'http://snomed.info/sct', code: '303476002', display: 'Koronarstent' }] },
          deviceName: [{ name: 'DES Xience Sierra', type: 'user-friendly-name' }],
          patient: { reference: `urn:uuid:${pid}` },
        }},
        { fullUrl: 'urn:uuid:devuse2', resource: {
          resourceType: 'DeviceUseStatement', id: 'devuse2', status: 'active',
          subject: { reference: `urn:uuid:${pid}` },
          device: { reference: 'urn:uuid:device2', display: 'DES Xience Sierra' },
          timingPeriod: { start: '2023-12-01' },
        }},

        // === Procedures (with display text) ===
        { fullUrl: 'urn:uuid:proc1', resource: {
          resourceType: 'Procedure', id: 'proc1', status: 'completed',
          code: { coding: [{ system: 'http://snomed.info/sct', code: '232717009', display: 'Koronararterien-Bypass' }] },
          subject: { reference: `urn:uuid:${pid}` },
          performedDateTime: '2023-12-01',
        }},
        { fullUrl: 'urn:uuid:proc2', resource: {
          resourceType: 'Procedure', id: 'proc2', status: 'completed',
          code: { coding: [{ system: 'http://snomed.info/sct', code: '18286008', display: 'Herzkatheteruntersuchung' }] },
          subject: { reference: `urn:uuid:${pid}` },
          performedDateTime: '2023-11-16',
        }},

        // === Vital Signs ===
        { fullUrl: 'urn:uuid:vs1', resource: {
          resourceType: 'Observation', id: 'vs1', status: 'final',
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
          code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blutdruck' }] },
          subject: { reference: `urn:uuid:${pid}` }, effectiveDateTime: '2026-03-20',
          component: [
            { code: { coding: [{ system: 'http://loinc.org', code: '8480-6', display: 'Systolisch' }] }, valueQuantity: { value: 145, unit: 'mmHg' } },
            { code: { coding: [{ system: 'http://loinc.org', code: '8462-4', display: 'Diastolisch' }] }, valueQuantity: { value: 88, unit: 'mmHg' } },
          ],
        }},
        { fullUrl: 'urn:uuid:vs2', resource: {
          resourceType: 'Observation', id: 'vs2', status: 'final',
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
          code: { coding: [{ system: 'http://loinc.org', code: '8867-4', display: 'Herzfrequenz' }] },
          subject: { reference: `urn:uuid:${pid}` }, effectiveDateTime: '2026-03-20',
          valueQuantity: { value: 82, unit: '/min', code: '/min' },
        }},
        { fullUrl: 'urn:uuid:vs3', resource: {
          resourceType: 'Observation', id: 'vs3', status: 'final',
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
          code: { coding: [{ system: 'http://loinc.org', code: '29463-7', display: 'K\u00F6rpergewicht' }] },
          subject: { reference: `urn:uuid:${pid}` }, effectiveDateTime: '2026-03-20',
          valueQuantity: { value: 72.5, unit: 'kg', code: 'kg' },
        }},
        { fullUrl: 'urn:uuid:vs4', resource: {
          resourceType: 'Observation', id: 'vs4', status: 'final',
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
          code: { coding: [{ system: 'http://loinc.org', code: '2339-0', display: 'Blutzucker' }] },
          subject: { reference: `urn:uuid:${pid}` }, effectiveDateTime: '2026-03-20',
          valueQuantity: { value: 142, unit: 'mg/dL', code: 'mg/dL' },
        }},

        // === Immunizations ===
        { fullUrl: 'urn:uuid:imm1', resource: {
          resourceType: 'Immunization', id: 'imm1', status: 'completed',
          vaccineCode: { coding: [{ system: 'https://termgit.elga.gv.at/CodeSystem/eimpf-impfstoffe', code: '4241530', display: 'COMIRNATY 30MCG/DOS KONZ' }] },
          patient: { reference: `urn:uuid:${pid}` }, occurrenceDateTime: '2025-10-15',
        }},
        { fullUrl: 'urn:uuid:imm2', resource: {
          resourceType: 'Immunization', id: 'imm2', status: 'completed',
          vaccineCode: { coding: [{ system: 'https://termgit.elga.gv.at/CodeSystem/eimpf-impfstoffe', code: '2457324', display: 'BOOSTRIX POLIO FSPR 0,5ML' }] },
          patient: { reference: `urn:uuid:${pid}` }, occurrenceDateTime: '2024-05-20',
        }},
        { fullUrl: 'urn:uuid:imm3', resource: {
          resourceType: 'Immunization', id: 'imm3', status: 'completed',
          vaccineCode: { coding: [{ system: 'https://termgit.elga.gv.at/CodeSystem/eimpf-impfstoffe', code: '2465848', display: 'FSME IMMUN ERW FSPR 0,5ML' }] },
          patient: { reference: `urn:uuid:${pid}` }, occurrenceDateTime: '2025-03-01',
        }},
      ]
    };
  }

  // === Errors ===
  function showError(msg) { errorMsg.textContent = msg; errorMsg.classList.remove('hidden'); }
  function hideError() { errorMsg.classList.add('hidden'); }

  // === Register Service Worker (PWA) ===
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
