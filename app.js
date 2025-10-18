(function(){
  const $ = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));

  const storageKey = 'mro-shift-logs-v2';
  let logs = load();

  const rowTpl = $('#row-template');

  // Populate table initially
  render();

  // Install PWA button handling
  let deferredPrompt;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = $('#btn-install');
    btn.style.display = 'inline-block';
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      btn.style.display = 'none';
    }, { once: true });
  });

  // New Entry
  $('#btn-new').addEventListener('click', () => openDialog());

  // Export
  $('#btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], {type:'application/json'});
    download(blob, `mro_shift_logs_${dateStamp()}.json`);
  });

  $('#btn-export-csv').addEventListener('click', () => {
    const csv = toCSV(logs);
    const blob = new Blob([csv], {type:'text/csv'});
    download(blob, `mro_shift_logs_${dateStamp()}.csv`);
  });

  // Import
  $('#btn-import-json').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if(!Array.isArray(imported)) throw new Error('Invalid JSON format');
        logs = imported;
        save();
        render();
        alert('Import successful.');
      } catch(err) {
        alert('Failed to import JSON: ' + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // Filters
  $('#filter-date').addEventListener('change', render);
  $('#filter-location').addEventListener('change', render);
  $('#filter-aircraft').addEventListener('input', render);
  $('#btn-clear-filters').addEventListener('click', () => {
    $('#filter-date').value = '';
    $('#filter-location').value = '';
    $('#filter-aircraft').value = '';
    render();
  });

  // Dialog form
  const dlg = $('#entry-dialog');
  const form = $('#entry-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const entry = getFormEntry();
    if(!entry) return;
    if(entry.id){
      const idx = logs.findIndex(l => l.id === entry.id);
      if(idx >= 0) logs[idx] = entry;
    } else {
      entry.id = crypto.randomUUID();
      logs.unshift(entry);
    }
    save();
    render();
    dlg.close();
  });

  $('#btn-cancel').addEventListener('click', () => dlg.close());

  // Summary PDF (printable) of current filters
  $('#btn-summary-pdf').addEventListener('click', () => {
    const filters = currentFilters();
    const dataset = applyFilters(logs, filters);
    const w = window.open('', '_blank');
    const rowsHtml = dataset.map(e => `
      <tr>
        <td>${e.date}</td>
        <td>${e.shift}</td>
        <td>${e.location}</td>
        <td>${e.staffCount} ${e.staffNames ? ' — '+escapeHtml(e.staffNames) : ''}</td>
        <td>${escapeHtml(e.aircraft)}</td>
        <td>${escapeHtml(e.jobCard || '')}</td>
        <td>${escapeHtml(e.ata || '')}</td>
        <td><pre>${escapeHtml(e.workCompleted || '')}</pre></td>
        <td><pre>${escapeHtml(e.workOutstanding || '')}</pre></td>
        <td><pre>${escapeHtml(e.safetyIssues || '')}${e.attachments ? '\nLink: '+escapeHtml(e.attachments) : ''}</pre></td>
        <td>${badgeHtml(e.severity)}</td>
      </tr>
    `).join('');

    w.document.write(`
      <html><head><title>Shift Summary - ${filters.date || 'All'}</title>
      <style>
        body{font-family:system-ui,Segoe UI,Arial,sans-serif;padding:24px}
        h1{font-size:20px;margin-bottom:8px}
        h2{font-size:14px;color:#444;margin-top:0}
        table{width:100%;border-collapse:collapse}
        th,td{border:1px solid #ddd;padding:6px;vertical-align:top}
        pre{white-space:pre-wrap;margin:0}
        .badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;border:1px solid rgba(0,0,0,.08)}
        .badge-none{background:#eef2f7}
        .badge-low{background:#e3fcec}
        .badge-medium{background:#fff6e5}
        .badge-high{background:#ffe9e6}
        .badge-critical{background:#ffd6d6}
      </style>
      </head><body>
      <h1>MRO Shift Summary</h1>
      <h2>Filters — Date: ${filters.date || 'All'} | Location: ${filters.location || 'All'} | Aircraft filter: ${escapeHtml(filters.aircraft || '—')}</h2>
      <table>
        <thead>
          <tr>
            <th>Date</th><th>Shift</th><th>Location</th><th>Staff</th><th>Aircraft</th><th>Job Card #</th><th>ATA</th><th>Work Completed</th><th>Work Outstanding</th><th>Safety Issues</th><th>Severity</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="11">No entries for the selected filters.</td></tr>'}</tbody>
      </table>
      <script>window.onload=()=>window.print()</script>
      </body></html>
    `);
    w.document.close();
  });

  function openDialog(entry){
    $('#dialog-title').textContent = entry ? 'Edit Entry' : 'New Entry';
    // Defaults
    $('#entryId').value = entry?.id || '';
    $('#date').value = entry?.date || new Date().toISOString().slice(0,10);
    $('#shift').value = entry?.shift || '';
    $('#location').value = entry?.location || '';
    $('#staffCount').value = entry?.staffCount ?? '';
    $('#staffNames').value = entry?.staffNames || '';
    $('#aircraft').value = entry?.aircraft || '';
    $('#jobCard').value = entry?.jobCard || '';
    $('#ata').value = entry?.ata || '';
    $('#workCompleted').value = entry?.workCompleted || '';
    $('#workOutstanding').value = entry?.workOutstanding || '';
    $('#safetyIssues').value = entry?.safetyIssues || '';
    $('#severity').value = entry?.severity || '';
    $('#attachments').value = entry?.attachments || '';

    dlg.showModal();
  }

  function getFormEntry(){
    const id = $('#entryId').value || null;
    const date = $('#date').value;
    const shift = $('#shift').value;
    const location = $('#location').value;
    const staffCount = parseInt($('#staffCount').value, 10);
    const staffNames = $('#staffNames').value.trim();
    const aircraft = $('#aircraft').value.trim();
    const jobCard = $('#jobCard').value.trim();
    const ata = $('#ata').value.trim();
    const workCompleted = $('#workCompleted').value.trim();
    const workOutstanding = $('#workOutstanding').value.trim();
    const safetyIssues = $('#safetyIssues').value.trim();
    const severity = $('#severity').value;
    const attachments = $('#attachments').value.trim();

    if(!date || !shift || !location || !aircraft || !staffCount){
      alert('Please complete required fields.');
      return null;
    }
    return { id, date, shift, location, staffCount, staffNames, aircraft, jobCard, ata, workCompleted, workOutstanding, safetyIssues, severity, attachments };
  }

  function render(){
    const tbody = $('#log-rows');
    tbody.innerHTML = '';
    const filtered = applyFilters(logs, currentFilters());

    if(filtered.length === 0){
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 12;
      td.style.textAlign = 'center';
      td.style.color = '#6b7280';
      td.textContent = 'No entries found.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for(const entry of filtered){
      const tr = rowTpl.content.firstElementChild.cloneNode(true);
      $('.col-date', tr).textContent = entry.date;
      $('.col-shift', tr).textContent = entry.shift;
      $('.col-location', tr).textContent = entry.location;
      $('.col-staff', tr).textContent = `${entry.staffCount}${entry.staffNames ? ' — '+entry.staffNames : ''}`;
      $('.col-aircraft', tr).textContent = entry.aircraft;
      $('.col-jobcard', tr).textContent = entry.jobCard || '—';
      $('.col-ata', tr).textContent = entry.ata || '—';
      $('.col-completed', tr).textContent = entry.workCompleted;
      $('.col-outstanding', tr).textContent = entry.workOutstanding;
      $('.col-safety', tr).textContent = entry.safetyIssues + (entry.attachments ? `\nLink: ${entry.attachments}` : '');

      // Severity badge
      const sevCell = $('.col-severity', tr);
      sevCell.innerHTML = badgeHtml(entry.severity);

      $('.edit', tr).addEventListener('click', () => openDialog(entry));
      $('.delete', tr).addEventListener('click', () => {
        if(confirm('Delete this entry?')){
          logs = logs.filter(l => l.id !== entry.id);
          save(); render();
        }
      });
      $('.print', tr).addEventListener('click', () => printEntry(entry));

      tbody.appendChild(tr);
    }
  }

  function badgeHtml(sev){
    const s = (sev || 'None').toLowerCase();
    const cls = s === 'low' ? 'badge-low' :
                s === 'medium' ? 'badge-medium' :
                s === 'high' ? 'badge-high' :
                s === 'critical' ? 'badge-critical' : 'badge-none';
    const label = sev || 'None';
    return `<span class="badge ${cls}">${label}</span>`;
  }

  function printEntry(e){
    const w = window.open('', '_blank');
    w.document.write(`
      <html><head><title>Shift Log - ${e.date}</title>
      <style>
        body{font-family:system-ui,Segoe UI,Arial,sans-serif;padding:24px}
        h1{font-size:18px;margin-bottom:12px}
        table{width:100%;border-collapse:collapse}
        td{vertical-align:top;border:1px solid #e5e7eb;padding:8px}
        th{text-align:left}
        .badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;border:1px solid rgba(0,0,0,.08)}
        .badge-none{background:#eef2f7}
        .badge-low{background:#e3fcec}
        .badge-medium{background:#fff6e5}
        .badge-high{background:#ffe9e6}
        .badge-critical{background:#ffd6d6}
      </style>
      </head><body>
      <h1>MRO Shift Log</h1>
      <table>
        <tr><th>Date</th><td>${e.date}</td></tr>
        <tr><th>Shift</th><td>${e.shift}</td></tr>
        <tr><th>Location</th><td>${e.location}</td></tr>
        <tr><th>Staff</th><td>${e.staffCount} ${e.staffNames ? ' — '+escapeHtml(e.staffNames) : ''}</td></tr>
        <tr><th>Aircraft</th><td>${escapeHtml(e.aircraft)}</td></tr>
        <tr><th>Job Card #</th><td>${escapeHtml(e.jobCard || '—')}</td></tr>
        <tr><th>ATA</th><td>${escapeHtml(e.ata || '—')}</td></tr>
        <tr><th>Work Completed</th><td><pre style="white-space:pre-wrap">${escapeHtml(e.workCompleted)}</pre></td></tr>
        <tr><th>Work Outstanding</th><td><pre style="white-space:pre-wrap">${escapeHtml(e.workOutstanding)}</pre></td></tr>
        <tr><th>Safety Issues</th><td><pre style="white-space:pre-wrap">${escapeHtml(e.safetyIssues)}</pre></td></tr>
        <tr><th>Severity</th><td>${badgeHtml(e.severity)}</td></tr>
        <tr><th>Attachment</th><td>${e.attachments ? `<a href="${e.attachments}">${e.attachments}</a>` : '—'}</td></tr>
      </table>
      <script>window.onload = () => window.print()</script>
      </body></html>
    `);
    w.document.close();
  }

  function escapeHtml(str=''){
    return String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  }

  function download(blob, filename){
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function toCSV(rows){
    const headers = ['date','shift','location','staffCount','staffNames','aircraft','jobCard','ata','workCompleted','workOutstanding','safetyIssues','severity','attachments','id'];
    const escape = v => '"' + String(v ?? '').replaceAll('"','""') + '"';
    const lines = [headers.join(',')];
    for(const r of rows){
      lines.push(headers.map(h => escape(r[h])).join(','));
    }
    return lines.join('\n');
  }

  function load(){
    try{
      const raw = localStorage.getItem(storageKey);
      if(!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    }catch{ return []; }
  }

  function save(){
    localStorage.setItem(storageKey, JSON.stringify(logs));
  }

  function dateStamp(){
    const d = new Date();
    const pad = n => String(n).padStart(2,'0');
    return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
  }

  function currentFilters(){
    return {
      date: $('#filter-date').value,
      location: $('#filter-location').value,
      aircraft: $('#filter-aircraft').value.toLowerCase().trim()
    };
  }

  function applyFilters(data, filters){
    return data.filter(l => {
      if(filters.date && l.date !== filters.date) return false;
      if(filters.location && l.location !== filters.location) return false;
      if(filters.aircraft && !`${l.aircraft}`.toLowerCase().includes(filters.aircraft)) return false;
      return true;
    });
  }

  // Seed with a sample if empty
  if(logs.length === 0){
    logs.push({
      id: crypto.randomUUID(),
      date: new Date().toISOString().slice(0,10),
      shift: 'Day',
      location: 'Hangar',
      staffCount: 4,
      staffNames: 'A. Weekes; S. Henry; K. Browne; T. James',
      aircraft: 'ATR 42-500 V2-LID',
      jobCard: 'JC-24-0157',
      ata: '32-20',
      workCompleted: 'Daily check completed; rectified snag #A-1042 (NAV light).',
      workOutstanding: 'Awaiting NLG drag brace inspection—awaiting tooling.',
      safetyIssues: 'FOD near bay 3 removed; minor hydraulic spill cleaned.',
      severity: 'Low',
      attachments: ''
    });
    save();
    render();
  }
})();