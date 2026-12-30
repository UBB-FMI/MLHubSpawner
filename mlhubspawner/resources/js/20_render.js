function getAssignedUsers(machineInstance) {
  if (!machineInstance || !Array.isArray(machineInstance.assigned_users)) {
    return [];
  }

  return machineInstance.assigned_users;
}

function formatAssignedDuration(durationSeconds) {
  var totalSeconds = Math.max(0, Math.floor(Number(durationSeconds) || 0));
  var days = Math.floor(totalSeconds / 86400);
  var hours = Math.floor((totalSeconds % 86400) / 3600);
  var minutes = Math.floor((totalSeconds % 3600) / 60);
  var seconds = totalSeconds % 60;

  if (days > 0) {
    return days + 'd ' + hours + 'h';
  }
  if (hours > 0) {
    return hours + 'h ' + minutes + 'm';
  }
  if (minutes > 0) {
    return minutes + 'm ' + seconds + 's';
  }
  return seconds + 's';
}

function buildNodeHistoryMetricOptions(machineInstance) {
  var selectedMetric = getSelectedHistoryMetric(machineInstance.instance_id);
  var metricOptions = [
    { value: 'fitness', label: 'Fitness history' },
    { value: 'cpu', label: 'CPU usage history' },
    { value: 'vram', label: 'VRAM usage history' },
    { value: 'assigned', label: 'People assigned history' }
  ];

  return metricOptions
    .map(function (metricOption) {
      return (
        '<option value="' +
        escapeHtml(metricOption.value) +
        '"' +
        (selectedMetric === metricOption.value ? ' selected' : '') +
        '>' +
        escapeHtml(metricOption.label) +
        '</option>'
      );
    })
    .join('');
}

function buildNodeHistoryMarkup(machineInstance) {
  return (
    '' +
    '<div class="node-history-panel" data-instance-id="' +
    escapeHtml(machineInstance.instance_id) +
    '">' +
    '<div class="node-history-toolbar">' +
    '<div>' +
    '<div class="node-history-title">History</div>' +
    '</div>' +
    '<label class="node-history-control">' +
    '<span class="node-history-control-label">Metric</span>' +
    '<select class="node-history-select">' +
    buildNodeHistoryMetricOptions(machineInstance) +
    '</select>' +
    '</label>' +
    '</div>' +
    '<div class="node-history-summary"></div>' +
    '<div class="node-history-plot"></div>' +
    '</div>'
  );
}

function buildNodeDetails(machine, snapshot, machineInstance) {
  var historyMarkup = buildNodeHistoryMarkup(machineInstance);
  var assignmentsMarkup = contactList(machineInstance, true);
  if (isOfflineSnapshot(snapshot)) {
    return (
      '' +
      '<div class="health-empty">This node is offline or has not reported telemetry yet.</div>' +
      historyMarkup +
      assignmentsMarkup
    );
  }

  var cpuText =
    snapshot.cpu_usage_pct !== null && snapshot.cpu_usage_pct !== undefined
      ? formatPercent(snapshot.cpu_usage_pct)
      : 'n/a';
  var ramText =
    snapshot.ram_used_bytes !== null && snapshot.ram_total_bytes !== null
      ? bytesToGiB(snapshot.ram_used_bytes) + ' / ' + bytesToGiB(snapshot.ram_total_bytes)
      : 'n/a';
  var fitnessText =
    snapshot.fitness_score !== null && snapshot.fitness_score !== undefined
      ? Number(snapshot.fitness_score).toFixed(1)
      : 'n/a';
  var gpuInfo =
    Array.isArray(snapshot.gpus) && snapshot.gpus.length > 0
      ? snapshot.gpus
          .map(function (gpu) {
            return (
              '' +
              '<div class="health-gpu-item">' +
              '<div class="health-gpu-title">GPU ' +
              escapeHtml(gpu.index) +
              '</div>' +
              '<div class="health-gpu-copy">' +
              'VRAM: ' +
              escapeHtml(bytesToGiB(gpu.memory_used_bytes)) +
              ' / ' +
              escapeHtml(bytesToGiB(gpu.memory_total_bytes)) +
              '<br>' +
              'Utilization: ' +
              escapeHtml(formatPercent(gpu.utilization_gpu_pct)) +
              '</div>' +
              '</div>'
            );
          })
          .join('')
      : '<div class="health-empty">GPU metrics unavailable.</div>';

  var errorMarkup = snapshot.last_error
    ? '<div class="health-error"><strong>Last error:</strong> ' + escapeHtml(snapshot.last_error) + '</div>'
    : '';

  return (
    '' +
    '<div class="health-detail-grid">' +
    '<div class="health-detail-card"><span class="health-detail-label">Fitness</span><span class="health-detail-value">' +
    escapeHtml(fitnessText) +
    '</span></div>' +
    '<div class="health-detail-card"><span class="health-detail-label">RAM used</span><span class="health-detail-value">' +
    escapeHtml(ramText) +
    '</span></div>' +
    '<div class="health-detail-card"><span class="health-detail-label">CPU usage</span><span class="health-detail-value">' +
    escapeHtml(cpuText) +
    '</span></div>' +
    '</div>' +
    '<div class="health-gpu-list">' +
    gpuInfo +
    '</div>' +
    historyMarkup +
    assignmentsMarkup +
    errorMarkup
  );
}

function renderAllowanceReading(row) {
  var container = document.getElementById(row.key + 'Allowance');
  var reading = row.reading;
  var statuses = {
    stale: 'Scan out of date',
    failed: 'Scan failed',
    missing: 'No scan available',
    no_record: 'No usage record'
  };
  function append(tag, text, className) {
    var child = document.createElement(tag);
    child.textContent = text;
    child.className = className;
    container.appendChild(child);
    return child;
  }
  container.replaceChildren();
  if (row.key !== 'home') {
    append('span', row.label, 'allowance-label');
  }
  if (reading.status !== 'ok' || !Number.isSafeInteger(reading.usedBytes)) {
    append('span', row.limit + ' GiB', 'allowance-amount');
    append('small', statuses[reading.status] || 'Usage unavailable', 'allowance-status');
    return;
  }
  var used = reading.usedBytes / 1073741824;
  var percent = (100 * used) / row.limit;
  var amount = used > 0 && used < 0.1 ? '<0.1' : String(Number(used.toFixed(1)));
  var rounded = Math.round(percent);
  var percentLabel = percent > 100 && rounded === 100 ? '>100' : String(rounded);
  var state = percent > 100 ? 'over' : percent >= 80 ? 'near' : 'within';
  var value = append('span', '', 'allowance-amount');
  var number = document.createElement('strong');
  number.textContent = amount;
  value.append(number, ' / ' + row.limit + ' GiB');
  append('span', percentLabel + '%', 'allowance-percent ' + state);
  var bar = append('progress', '', state);
  bar.max = 100;
  bar.value = Math.min(100, percent);
  bar.setAttribute('aria-label', row.label);
  bar.setAttribute('aria-valuetext', percentLabel + '% used');
}

function renderDataAllowance() {
  var fallback = uiContext.dataAllowanceGiB || {};
  var readings = uiContext.dataUsage || {};
  var aliases = uiContext.storageAliases || {};
  var card = document.getElementById('dataAllowanceCard');
  function row(key, label, defaultLimit) {
    var reading = readings[key] || {};
    return { key: key, label: label, reading: reading, limit: reading.limitGiB || defaultLimit };
  }
  var rows = [
    row('home', 'Main home', fallback.home),
    row('auxiliary1', aliases.auxiliary1 || 'Auxiliary 1', fallback.nonHome),
    row('auxiliary2', aliases.auxiliary2 || 'Auxiliary 2', fallback.nonHome)
  ];
  if (
    !card ||
    !rows.every(function (item) {
      return Number.isSafeInteger(item.limit) && item.limit > 0;
    })
  ) {
    return;
  }
  rows.forEach(renderAllowanceReading);

  var times = document.getElementById('allowanceScanTimes');
  var first = rows[0].reading.measured;
  if (
    first &&
    rows.every(function (item) {
      return item.reading.measured === first;
    })
  ) {
    times.textContent = 'Measured ' + first;
  } else {
    times.replaceChildren();
    rows.forEach(function (item) {
      if (item.reading.measured) {
        var line = document.createElement('div');
        line.textContent = item.label + ': ' + item.reading.measured;
        times.appendChild(line);
      }
    });
  }
  card.hidden = false;
}

function icon(name) {
  return `<svg class="l" aria-hidden="true"><use href="#ml-${name}"/></svg>`;
}

function button(action, content, css, attrs = '') {
  return `<button type="button" class="${css}" data-action="${action}" ${attrs}>${content}</button>`;
}

function tone(score) {
  return score >= 80 ? 'fine' : score >= 50 ? 'warm' : 'bad';
}

function capacity(bytes) {
  return Number(bytesToGiBNumeric(bytes).toFixed(1)) + ' GiB';
}

function assignmentLabel(node) {
  const count = assignedCount(node);
  return count ? count + (count === 1 ? ' user assigned' : ' users assigned') : 'No users assigned';
}

function contactList(node, withDuration = false) {
  const users = getAssignedUsers(node);
  if (!users.length) return '';
  const holders = users.map((user) => {
    const duration = withDuration
      ? '<small>' +
        (user.shared_access_enabled ? 'Shared' : 'Exclusive') +
        ' for ' +
        formatAssignedDuration(user.assigned_duration_seconds) +
        '</small>'
      : '';
    const email = String(user.username || '').trim();
    if (!/^[\w.+-]+@(?:[\w-]+\.)+[\w-]+$/.test(email)) {
      return `<div class="holder">${escapeHtml(email || 'Unknown')}${duration}</div>`;
    }
    const subject = encodeURIComponent('MLHub node ' + displayHostname(node));
    const teams =
      'https://teams.microsoft.com/l/chat/0/0?tenantId=5a4863ed-40c8-4fd5-8298-fbfdb7f13095&users=' +
      encodeURIComponent(email);
    return `<div class="holder">
      <a href="mailto:${escapeHtml(email)}?subject=${subject}">${icon('mail')}<span>${escapeHtml(email).replace('@', '<wbr>@')}</span></a>
      <a class="chat-link" target="_blank" rel="noopener noreferrer" href="${escapeHtml(teams)}"
         aria-label="Message on Teams: ${escapeHtml(email)}">${icon('message-circle')}Message on Teams</a>${duration}
    </div>`;
  });
  return `<div class="contacts"><span class="caption" title="Users with a server assigned to this node">Active users</span><div>${holders.join('')}</div></div>`;
}

function renderProfiles() {
  if (!machines.length) return '<p>No machine profiles are available for your account.</p>';
  const profiles = machines.map((machine, index) => {
    const gpu = gpuProfile(machine);
    const count = getMachineInstances(machine).filter((node) => !unavailableReason(machine, node)).length;
    return button(
      'profile',
      `
      <span class="profile-icon">${icon('microchip')}</span>
      <span class="gpu-model">${escapeHtml(gpu.model)}</span>
      <span class="gpu-vram">${gpu.capacity ? escapeHtml(gpu.capacity) + ' <small>VRAM</small>' : ''}</span>
      <span class="profile-spec"><span>${machine.cpu_cores ? escapeHtml(machine.cpu_cores) + ' CPU cores' : escapeHtml(getMachineCpuText(machine))}</span><span>${escapeHtml(getMachineRamText(machine))} RAM</span></span>
      <span class="profile-count">${count} ${count === 1 ? 'node' : 'nodes'}</span>${icon('chevron-right')}`,
      'profile-choice',
      `data-index="${index}" title="${escapeHtml(machine.codename)}"`
    );
  });
  return `<h2>Choose a GPU</h2><div class="choices">${profiles.join('')}</div>`;
}

function fitness(snapshot) {
  if (isOfflineSnapshot(snapshot)) return 'Unavailable';
  const score = Math.round(snapshot.fitness_score);
  return `<span class="${tone(score)}"><b>${score}</b> / 100</span>`;
}

function memoryLabel(snapshot, gpu) {
  return snapshot?.gpus?.length > 1 && gpu
    ? `Free VRAM on GPU ${escapeHtml(gpu.index)}`
    : 'Free GPU memory (VRAM)';
}

function nodeRow(machine, node, index) {
  const snapshot = nodeHealth[node.instance_id];
  const reason = unavailableReason(machine, node);
  const selected = node.instance_id === selectedMachineInstanceId;
  const gpu = !isOfflineSnapshot(snapshot) && gpuReading(snapshot);
  const name = escapeHtml(displayHostname(node));
  const usage = gpu
    ? `<span><b>${capacity(gpu.free)}</b> of ${capacity(gpu.total)}</span>
    <span class="metric teal"><i style="width:${gpu.freePercent}%"></i></span>`
    : '<span>Unavailable</span>';
  const choice = button(
    'node',
    `
    <span class="node-host"><span class="radio ${selected ? 'is' : ''}"></span>
      <span><b>${name}</b><small>${reason || assignmentLabel(node)}</small></span></span>
    <span class="node-memory"><small>${memoryLabel(snapshot, gpu)}</small>${usage}</span>
    <span class="node-fit"><small>Fitness</small>${fitness(snapshot)}</span>`,
    'node-choice',
    `data-index="${index}" aria-pressed="${selected}" ${reason ? 'disabled' : ''}`
  );
  const details = button(
    'details',
    icon('activity'),
    'icon',
    `data-index="${index}" title="${name} resource details" aria-label="${name} resource details"`
  );
  return `<div class="node-unit ${selected ? 'chosen' : ''}">
    <div class="node-entry">${choice}${details}</div>${contactList(node)}</div>`;
}

function renderNodes(machine, selected) {
  const rows = rankedNodes(machine).map((node, i) => nodeRow(machine, node, i));
  const next = selected ? 'Review ' + escapeHtml(displayHostname(selected)) : 'No available node';
  return `<div class="spread"><h2>Choose a node</h2>
      <span class="compact dim">${icon('microchip')}${escapeHtml(getMachineGpuText(machine))}</span></div>
    <div class="choices">${rows.join('') || '<p>No nodes in this profile.</p>'}</div>
    <div class="spread node-next"><div class="specs">
      <span>${icon('cpu')}${escapeHtml(getMachineCpuText(machine))}</span>
      <span>${icon('server')}${escapeHtml(getMachineRamText(machine))} system RAM</span></div>
      ${button('review', next + icon('arrow-right'), 'soft', selected ? '' : 'disabled')}</div>`;
}

function dial(label, percent, value, shade) {
  const valueArc =
    percent > 0
      ? `<path d="M7 63 A55 55 0 0 1 117 63" pathLength="100"
    stroke-dasharray="${percent} 100" stroke="currentColor"/>`
      : '';
  return `<div class="dial ${percent === null ? 'dim' : shade}"><div>
    <svg viewBox="0 0 124 72" aria-hidden="true">
      <path d="M7 63 A55 55 0 0 1 117 63" stroke="var(--track)"/>${valueArc}
    </svg><b>${percent === null ? 'n/a' : value}</b></div><small>${label}</small></div>`;
}

function renderReview(machine, node) {
  const snapshot = nodeHealth[node.instance_id];
  const gpu = gpuReading(snapshot);
  const ram = percentUsed(snapshot.ram_used_bytes, snapshot.ram_total_bytes);
  const load = gpu?.load ?? null;
  const device = gpu && snapshot.gpus.length > 1 ? 'GPU ' + escapeHtml(gpu.index) : 'GPU';
  return `<div class="spread">
    <div class="node-id"><span class="node-tile">${icon('server')}${escapeHtml(displayHostname(node))}</span>
      <div><h2>${escapeHtml(getMachineGpuText(machine))}</h2><div class="caption compact">${icon('users')}${assignmentLabel(node)}</div></div>
    </div>
    <div class="score-chip"><span class="compact dim">${icon('activity')}Fitness ${fitness(snapshot)}</span></div>
  </div>
  <div class="dials">
    ${dial(device === 'GPU' ? 'Free VRAM' : memoryLabel(snapshot, gpu), gpu?.freePercent ?? null, gpu ? capacity(gpu.free) : '', 'teal')}
    ${dial(device + ' load', load, Math.round(load) + '%', tone(100 - load))}
    ${dial('RAM used', ram, Math.round(ram) + '%', 'violet')}
  </div>
  ${contactList(node)}
  <div class="spread review-actions">
    ${button('nodeStep', icon('arrow-left') + 'Change node', 'action')}
    ${button('details', icon('activity') + 'Node details', 'action')}
  </div>`;
}
function showDialog(title, html) {
  const dialog = document.getElementById('launchDialog');
  document.getElementById('dialogTitle').textContent = title;
  document.getElementById('dialogContent').innerHTML = html;
  dialog.showModal();
}

function showNodeDetails(machine, node) {
  showDialog('Node ' + displayHostname(node), buildNodeDetails(machine, nodeHealth[node.instance_id], node));
  const history = document.querySelector('#dialogContent .node-history-panel');
  history.querySelector('select').addEventListener('change', function () {
    setSelectedHistoryMetric(node.instance_id, this.value);
    renderNodeHistoryPanel(history);
  });
  renderNodeHistoryPanel(history);
}

function showGateway() {
  const { host, port, username, password } = sshGatewayContext;
  if (!host || !port || !username || !password) {
    showDialog('SSH gateway', '<p>SSH gateway details are unavailable.</p>');
    return;
  }
  showDialog(
    'SSH gateway',
    `
    <div class="spread">Gateway <code>${escapeHtml(host)}:${escapeHtml(port)}</code></div>
    <div class="spread">Username <code>${escapeHtml(username)}</code></div>
    <div class="spread"><label for="gatewayPassword">Password</label>
      <span class="compact"><input type="password" id="gatewayPassword" readonly autocomplete="off">
      <button type="button" class="icon" id="togglePassword" aria-label="Show password" title="Show password">${icon('eye')}</button></span>
    </div>
    <p class="dim">These credentials apply to this launch. Reloading generates a new password.</p>
    <a href="https://www.cs.ubbcluj.ro/internal/itmanual/wireguard/wireguard.html" target="_blank" rel="noopener noreferrer">WireGuard setup guide</a>`
  );
  const field = document.getElementById('gatewayPassword');
  field.value = password;
  document.getElementById('togglePassword').onclick = function () {
    const reveal = field.type === 'password';
    field.type = reveal ? 'text' : 'password';
    this.title = reveal ? 'Hide password' : 'Show password';
    this.setAttribute('aria-label', this.title);
    this.innerHTML = icon(reveal ? 'eye-off' : 'eye');
  };
}

function renderSharing(machine) {
  const canChoose =
    (launchStage === 0 ? machines.some(machineSupportsSharing) : machineSupportsSharing(machine)) &&
    userCanRequestExclusive;
  const shared = launchStage === 0 ? preferredSharedAccessRequested : getSharedAccessRequested(machine);
  const control = document.getElementById('sessionSharing');
  if (!machines.length) return;
  if (!canChoose) {
    control.innerHTML = `<span class="compact dim">${icon('users')}${shared ? 'Shared session' : 'Exclusive session'}</span>`;
    return;
  }
  control.innerHTML = `<label class="compact"><input type="checkbox" id="sharedAccess" ${shared ? 'checked' : ''}>Allow session sharing</label>`;
  document.getElementById('sharedAccess').onchange = function () {
    preferredSharedAccessRequested = this.checked;
    renderWizard();
    document.getElementById('sharedAccess').focus({ preventScroll: true });
  };
}

function canLaunch() {
  const machine = getCurrentMachine();
  const node = getSelectedMachineInstance(machine);
  return launchStage === 2 && !!node && !unavailableReason(machine, node);
}

function renderWizard() {
  const machine = getCurrentMachine();
  let selected = getSelectedMachineInstance(machine);
  if (launchStage && (!selected || unavailableReason(machine, selected))) {
    // Changing to exclusive access can invalidate the reviewed node. Require review again.
    selected = rankedNodes(machine).find((node) => !unavailableReason(machine, node));
    selectedMachineInstanceId = selected?.instance_id || null;
    launchStage = 1;
  }
  document.getElementById('launchSteps').innerHTML = ['Profile', 'Node', 'Review']
    .map((label, i) => {
      const done = i < launchStage;
      return button(
        'step',
        `<span>${done ? icon('check') : i + 1}</span>${label}`,
        'step ' + (done ? 'done' : i === launchStage ? 'here' : ''),
        `data-index="${i}" ${i > launchStage ? 'disabled' : i === launchStage ? 'aria-current="step"' : ''}`
      );
    })
    .join('');
  document.getElementById('launchStep').innerHTML =
    launchStage === 0
      ? renderProfiles()
      : launchStage === 1
        ? renderNodes(machine, selected)
        : renderReview(machine, selected);
  renderSharing(machine);
  document.getElementById('machineSelect').value = String(selectedMachineIndex);
  document.getElementById('sharedAccessValue').value = String(getSharedAccessRequested(machine));
  document.getElementById('machineInstanceId').value = canLaunch() ? selectedMachineInstanceId : '';
  const form = document.getElementById('machineSelect').form;
  if (form)
    form.querySelectorAll('button[type="submit"],input[type="submit"]').forEach((submit) => {
      submit.classList.add('mlhub-submit-button');
      submit.disabled = !canLaunch();
    });
}

function handleWizardClick(event) {
  const control = event.target.closest('button[data-action]');
  if (!control || control.disabled) return;
  const machine = getCurrentMachine();
  const index = Number(control.dataset.index);
  switch (control.dataset.action) {
    case 'step':
      if (index >= launchStage) return;
      launchStage = index;
      break;
    case 'profile':
      selectedMachineIndex = index;
      selectedMachineInstanceId = null;
      launchStage = 1;
      break;
    case 'node':
      selectedMachineInstanceId = rankedNodes(machine)[index].instance_id;
      renderWizard();
      document.querySelector('#launchStep [aria-pressed="true"]')?.focus({ preventScroll: true });
      return;
    case 'nodeStep':
      launchStage = 1;
      break;
    case 'review':
      launchStage = 2;
      break;
    case 'details':
      showNodeDetails(
        machine,
        launchStage === 2 ? getSelectedMachineInstance(machine) : rankedNodes(machine)[index]
      );
      return;
    default:
      return;
  }
  renderWizard();
  const active = document.querySelector('#launchSteps [aria-current]');
  active.focus({ preventScroll: true });
  active.scrollIntoView({ block: 'nearest' });
}

function initializeMachineForm() {
  const wizard = document.getElementById('launchWizard');
  const dialog = document.getElementById('launchDialog');
  const form = document.getElementById('machineSelect').form;
  wizard.addEventListener('click', handleWizardClick);
  document.getElementById('openGateway').onclick = showGateway;
  document.getElementById('closeDialog').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    destroyNodeHistoryPlots();
    document.getElementById('dialogContent').replaceChildren();
  });
  // JupyterHub appends the submit button and installs its own feedback handler.
  if (form)
    form.addEventListener(
      'submit',
      (event) => {
        if (!canLaunch() || dialog.open) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true
    );
  renderWizard();
  renderDataAllowance();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeMachineForm, { once: true });
} else {
  initializeMachineForm();
}
