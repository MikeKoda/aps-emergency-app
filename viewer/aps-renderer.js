/**
 * APS Renderer
 * Renders parsed APS data into the emergency card, detail, and JSON views.
 * Features: clickable code links, privacy toggle, color-coded status indicator.
 */
const APSRenderer = (() => {

  const TOP_SECTIONS = ['allergies', 'medications', 'conditions', 'devices'];

  let _privacyMode = false;

  function renderCard(summary) {
    renderStatusIndicator(summary);
    renderPatientBanner(summary);
    renderTopSections(summary);
    renderCollapsibleSections(summary);
    renderFooter(summary);
    applyPrivacy();
  }

  // === Status Indicator ===
  function renderStatusIndicator(summary) {
    const s = summary.statusSummary;
    const el = document.getElementById('status-indicator');
    if (!el) return;

    const items = [];
    if (s.highCritAllergies > 0) items.push(`<span class="si-item si-red">${s.highCritAllergies} schwere Allergie${s.highCritAllergies > 1 ? 'n' : ''}</span>`);
    else if (s.activeAllergies > 0) items.push(`<span class="si-item si-yellow">${s.activeAllergies} Allergie${s.activeAllergies > 1 ? 'n' : ''}</span>`);
    else items.push(`<span class="si-item si-green">Keine Allergien</span>`);

    if (s.activeConditions > 0) items.push(`<span class="si-item ${s.activeConditions >= 3 ? 'si-red' : 'si-yellow'}">${s.activeConditions} aktive Diagnose${s.activeConditions > 1 ? 'n' : ''}</span>`);
    else items.push(`<span class="si-item si-green">Keine Diagnosen</span>`);

    if (s.highRiskMeds > 0) items.push(`<span class="si-item si-red">${s.highRiskMeds} Hochrisiko-Med.</span>`);
    if (s.activeMeds > 0) items.push(`<span class="si-item ${s.activeMeds >= 5 ? 'si-red' : 'si-yellow'}">${s.activeMeds} Medikament${s.activeMeds > 1 ? 'e' : ''}</span>`);
    else items.push(`<span class="si-item si-green">Keine Medikamente</span>`);

    if (s.activeDevices > 0) items.push(`<span class="si-item si-red">${s.activeDevices} Implantat${s.activeDevices > 1 ? 'e' : ''}</span>`);

    const barClass = s.severity === 'red' ? 'si-bar-red' : s.severity === 'yellow' ? 'si-bar-yellow' : 'si-bar-green';

    el.innerHTML = `
      <div class="si-bar ${barClass}"></div>
      <div class="si-items">${items.join('')}</div>
    `;
  }

  // === Patient Banner ===
  function renderPatientBanner(summary) {
    const p = summary.patient;
    const el = document.getElementById('patient-banner');
    const parts = [];
    if (p.birthDate) {
      const formatted = new Date(p.birthDate).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
      parts.push(`geb. ${formatted}`);
    }
    if (p.age !== null) parts.push(`(${p.age} J.)`);
    if (p.gender) parts.push(`\u00B7 ${p.gender}`);

    el.innerHTML = `
      <div class="patient-name"><span class="sensitive">${esc(p.name)}</span></div>
      <div class="patient-details">${esc(parts.join(' '))}${p.svnr ? ` \u00B7 SVNr: <span class="sensitive">${esc(formatSVNR(p.svnr))}</span>` : ''}</div>
      ${p.address ? `<div class="patient-details"><span class="sensitive">${esc(p.address)}</span></div>` : ''}
    `;
  }

  // === Top Sections ===
  function renderTopSections(summary) {
    const sectionMap = { allergies: 'section-allergies', medications: 'section-medications', conditions: 'section-conditions', devices: 'section-devices' };

    for (const [key, elId] of Object.entries(sectionMap)) {
      const section = summary.sections.find(s => s.key === key);
      const el = document.getElementById(elId);
      if (!section) { el.innerHTML = ''; continue; }
      el.innerHTML = renderSectionContent(section);
    }
  }

  // === Collapsible Sections ===
  function renderCollapsibleSections(summary) {
    const container = document.getElementById('sections-collapsible');
    const otherSections = summary.sections.filter(s => !TOP_SECTIONS.includes(s.key));

    if (otherSections.length === 0) { container.innerHTML = ''; return; }

    container.innerHTML = otherSections.map(section => {
      const count = section.isEmpty ? 0 : section.resources.length;
      const id = `collapse-${section.key}`;
      return `
        <div class="collapsible">
          <div class="collapsible-header" data-target="${id}">
            <div>
              <span class="section-title">${section.icon} ${esc(section.title)}</span>
              ${count > 0 ? `<span class="collapsible-count">${count}</span>` : ''}
            </div>
            <span class="collapsible-arrow">\u25B6</span>
          </div>
          <div class="collapsible-body" id="${id}">
            <div class="collapsible-body-inner">
              ${renderSectionItems(section)}
            </div>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.collapsible-header').forEach(header => {
      header.addEventListener('click', () => {
        const target = document.getElementById(header.dataset.target);
        header.classList.toggle('open');
        target.classList.toggle('open');
      });
    });
  }

  function renderSectionContent(section) {
    return `
      <div class="section-title">${section.icon} ${esc(section.title)}</div>
      ${renderSectionItems(section)}
    `;
  }

  function renderSectionItems(section) {
    if (section.isEmpty) {
      // For allergies, use the standard EMS abbreviation
      if (section.key === 'allergies') {
        return '<div class="section-empty nkda">NKDA \u2014 Keine bekannten Allergien</div>';
      }
      return '<div class="section-empty">Keine bekannt</div>';
    }
    if (section.resources.length === 0) {
      return '<div class="section-empty">Keine Eintr\u00E4ge</div>';
    }
    return section.resources.map(res => renderResourceItem(res, section.key)).join('');
  }

  function renderResourceItem(res, sectionKey) {
    const displayHtml = renderDisplayWithCodes(res);
    let detail = '';
    let itemClass = '';

    switch (sectionKey) {
      case 'allergies':
        if (res.severity === 'Hoch') {
          detail = `<span class="severity-badge severity-high">Anaphylaxie-Risiko</span>`;
          itemClass = 'item-critical';
        } else {
          detail = statusBadge(res.status, res.statusDisplay);
        }
        break;
      case 'medications': {
        const parts = [];
        if (res.dosage) parts.push(esc(res.dosage));
        parts.push(statusBadge(res.status, res.statusDisplay));
        // Show alerts from parser (anticoagulants, opioids, insulin, etc.)
        if (res.alerts && res.alerts.length > 0) {
          const highestSeverity = res.alerts.some(a => a.severity === 'high') ? 'high' : 'warning';
          itemClass = highestSeverity === 'high' ? 'item-critical' : 'item-warning';
          for (const alert of res.alerts) {
            const cls = alert.severity === 'high' ? 'severity-high' : 'severity-warning';
            parts.unshift(`<span class="severity-badge ${cls}" title="${esc(alert.info)}">${esc(alert.label)}</span>`);
          }
        }
        detail = parts.join(' ');
        break;
      }
      case 'conditions':
        detail = `${res.onset ? esc(res.onset) : ''} ${statusBadge(res.status, res.statusDisplay)}`;
        break;
      case 'devices':
        detail = res.detail ? esc(res.detail) : '';
        // All active devices are MRI-relevant
        if (res.status === 'active') {
          detail = `<span class="severity-badge severity-warning">MRI beachten</span> ${detail}`;
          itemClass = 'item-warning';
        }
        break;
      case 'vital_signs':
      case 'results':
        detail = `<strong>${esc(res.value || '')}</strong>${res.effectiveDate ? ` <span class="resource-detail">${esc(res.effectiveDate)}</span>` : ''}`;
        break;
      case 'immunizations':
        detail = res.date ? esc(res.date) : '';
        break;
      case 'procedures':
        detail = res.performed ? esc(res.performed) : '';
        break;
      default:
        detail = esc(res.detail || '');
    }

    return `
      <div class="resource-item ${itemClass}">
        <span class="resource-name">${displayHtml}</span>
        <span class="resource-detail">${detail}</span>
      </div>
    `;
  }

  /**
   * Renders display name with linked code badges.
   * If no human-readable display exists (codeOnly), renders the code as a prominent linked badge.
   */
  function renderDisplayWithCodes(res) {
    const { display, codings, codeOnly } = res;
    if (!codings || codings.length === 0) return esc(display || '');

    if (codeOnly) {
      // No human-readable text — render code(s) as primary clickable element(s)
      return codings.map(c => {
        if (!c.code) return '';
        const label = c.display || c.code;
        const systemTag = `<span class="code-system-tag">${esc(c.systemLabel || '')}</span>`;
        if (c.url) {
          return `${systemTag} <a href="${esc(c.url)}" target="_blank" rel="noopener" class="code-link code-link-primary" title="${esc(c.system || '')}: ${esc(c.code)}">${esc(label)}</a>`;
        }
        return `${systemTag} <span class="code-badge code-badge-primary">${esc(label)}</span>`;
      }).filter(Boolean).join(' ');
    }

    // Has human-readable display — show display text with small code badges
    const codeBadges = codings.map(c => {
      if (!c.code) return '';
      const label = `${c.systemLabel || ''} ${c.code}`.trim();
      const tooltip = `${c.system || ''}: ${c.code}${c.display ? ' \u2014 ' + c.display : ''}`;
      if (c.url) {
        return `<a href="${esc(c.url)}" target="_blank" rel="noopener" class="code-link" title="${esc(tooltip)}">${esc(label)}</a>`;
      }
      return `<span class="code-badge" title="${esc(tooltip)}">${esc(label)}</span>`;
    }).filter(Boolean).join(' ');

    return `${esc(display)} ${codeBadges}`;
  }

  function statusBadge(status, display) {
    if (!status) return '';
    const cls = status === 'active' ? 'status-active'
      : (status === 'resolved' || status === 'inactive' || status === 'completed') ? 'status-resolved'
      : status === 'on-hold' ? 'status-on-hold'
      : 'status-default';
    return `<span class="status-badge ${cls}">${esc(display || status)}</span>`;
  }

  function renderFooter(summary) {
    const el = document.getElementById('card-footer');
    const parts = [];
    if (summary.date) parts.push(`Erstellt: ${formatDateLong(summary.date)}`);
    if (summary.author) parts.push(`Autor: ${esc(summary.author.display)}`);
    if (summary.custodian) parts.push(`Quelle: ${esc(summary.custodian.name)}`);
    el.innerHTML = parts.join(' \u00B7 ');
  }

  // === Detail View ===
  function renderDetail(summary) {
    const el = document.getElementById('detail-content');
    el.innerHTML = `
      ${renderDetailPatient(summary)}
      ${summary.sections.map(s => renderDetailSection(s)).join('')}
    `;
  }

  function renderDetailPatient(summary) {
    const p = summary.patient;
    return `
      <div class="detail-section">
        <h3>Patient</h3>
        <table class="detail-table">
          <tr><td><strong>Name</strong></td><td><span class="sensitive">${esc(p.name)}</span></td></tr>
          ${p.birthDate ? `<tr><td><strong>Geburtsdatum</strong></td><td>${formatDateLong(p.birthDate)}${p.age !== null ? ` (${p.age} Jahre)` : ''}</td></tr>` : ''}
          ${p.gender ? `<tr><td><strong>Geschlecht</strong></td><td>${esc(p.gender)}</td></tr>` : ''}
          ${p.svnr ? `<tr><td><strong>SVNr</strong></td><td><span class="sensitive">${esc(formatSVNR(p.svnr))}</span></td></tr>` : ''}
          ${p.address ? `<tr><td><strong>Adresse</strong></td><td><span class="sensitive">${esc(p.address)}</span></td></tr>` : ''}
        </table>
      </div>
    `;
  }

  function renderDetailSection(section) {
    if (section.isEmpty) {
      return `
        <div class="detail-section">
          <h3>${esc(section.title)}</h3>
          <p class="section-empty">Keine bekannt</p>
        </div>
      `;
    }
    if (section.resources.length === 0) return '';

    const columns = getDetailColumns(section.key);
    return `
      <div class="detail-section">
        <h3>${section.icon} ${esc(section.title)}</h3>
        <table class="detail-table">
          <thead><tr>${columns.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>
          <tbody>
            ${section.resources.map(res => `
              <tr>${columns.map(c => `<td>${c.render(res)}</td>`).join('')}</tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function getDetailColumns(sectionKey) {
    const codesCol = { label: 'Codes', render: r => renderCodeBadges(r.codings) };

    switch (sectionKey) {
      case 'allergies':
        return [
          { label: 'Allergen', render: r => esc(r.display) }, codesCol,
          { label: 'Status', render: r => statusBadge(r.status, r.statusDisplay) },
          { label: 'Schweregrad', render: r => esc(r.severity || '\u2014') },
        ];
      case 'medications':
        return [
          { label: 'Medikament', render: r => esc(r.display) }, codesCol,
          { label: 'Dosierung', render: r => esc(r.dosage || '\u2014') },
          { label: 'Status', render: r => statusBadge(r.status, r.statusDisplay) },
          { label: 'Seit', render: r => esc(r.start || '\u2014') },
        ];
      case 'conditions':
        return [
          { label: 'Diagnose', render: r => esc(r.display) }, codesCol,
          { label: 'Status', render: r => statusBadge(r.status, r.statusDisplay) },
          { label: 'Beginn', render: r => esc(r.onset || '\u2014') },
        ];
      case 'vital_signs': case 'results':
        return [
          { label: 'Parameter', render: r => esc(r.display) }, codesCol,
          { label: 'Wert', render: r => `<strong>${esc(r.value || '\u2014')}</strong>` },
          { label: 'Datum', render: r => esc(r.effectiveDate || '\u2014') },
        ];
      case 'immunizations':
        return [
          { label: 'Impfstoff', render: r => esc(r.display) }, codesCol,
          { label: 'Datum', render: r => esc(r.date || '\u2014') },
        ];
      case 'procedures':
        return [
          { label: 'Eingriff', render: r => esc(r.display) }, codesCol,
          { label: 'Datum', render: r => esc(r.performed || '\u2014') },
        ];
      case 'devices':
        return [
          { label: 'Produkt', render: r => esc(r.display) }, codesCol,
          { label: 'Details', render: r => esc(r.detail || '\u2014') },
        ];
      default:
        return [
          { label: 'Bezeichnung', render: r => esc(r.display) }, codesCol,
          { label: 'Details', render: r => esc(r.detail || '\u2014') },
        ];
    }
  }

  function renderCodeBadges(codings) {
    if (!codings || codings.length === 0) return '<span class="text-muted">\u2014</span>';
    return codings.map(c => {
      if (!c.code) return '';
      const label = `${c.systemLabel || ''} ${c.code}`.trim();
      const tooltip = `${c.system || ''}: ${c.code}${c.display ? ' \u2014 ' + c.display : ''}`;
      if (c.url) {
        return `<a href="${esc(c.url)}" target="_blank" rel="noopener" class="code-link" title="${esc(tooltip)}">${esc(label)}</a>`;
      }
      return `<span class="code-badge" title="${esc(tooltip)}">${esc(label)}</span>`;
    }).filter(Boolean).join(' ');
  }

  // === JSON View ===
  function renderJSON(summary) {
    document.getElementById('json-content').textContent = JSON.stringify(summary.bundle, null, 2);
  }

  // === Privacy Toggle ===
  function togglePrivacy() {
    _privacyMode = !_privacyMode;
    applyPrivacy();
    return _privacyMode;
  }

  function applyPrivacy() {
    document.querySelectorAll('.sensitive').forEach(el => {
      if (_privacyMode) {
        el.classList.add('redacted');
      } else {
        el.classList.remove('redacted');
      }
    });
  }

  function isPrivacyMode() { return _privacyMode; }

  // === Helpers ===
  function esc(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  }

  function formatSVNR(svnr) {
    if (!svnr || svnr.length !== 10) return svnr;
    return `${svnr.slice(0, 4)} ${svnr.slice(4)}`;
  }

  function formatDateLong(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d)) return isoString;
    return d.toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  return { renderCard, renderDetail, renderJSON, togglePrivacy, isPrivacyMode };
})();
