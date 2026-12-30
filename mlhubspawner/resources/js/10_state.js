// FormBuilder replaces the exact token below before serving the page.
// prettier-ignore
var formPayload = {formPayload};
var machines = formPayload.machines || [];
var nodeHealth = formPayload.nodeHealth || {};
var uiContext = formPayload.uiContext || {};
var nodeHealthHistory = formPayload.nodeHealthHistory || {};
var sshGatewayContext = uiContext.sshGateway || {};
var selectedMachineIndex = 0;
var selectedMachineInstanceId = null;
var selectedHistoryMetricByInstanceId = Object.create(null);
var preferredSharedAccessRequested = true;
var userCanRequestExclusive = !!uiContext.canRequestExclusive;
var launchStage = 0;

function escapeHtml(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function displayHostname(machineInstance) {
  if (!machineInstance) {
    return 'unknown';
  }
  return machineInstance.hostname || machineInstance.endpoint || machineInstance.instance_id;
}

function bytesToGiB(bytesValue) {
  if (bytesValue === null || bytesValue === undefined) {
    return 'n/a';
  }
  return (bytesValue / Math.pow(1024, 3)).toFixed(2) + ' GiB';
}

function bytesToGiBNumeric(bytesValue) {
  if (bytesValue === null || bytesValue === undefined) {
    return null;
  }
  return bytesValue / Math.pow(1024, 3);
}

function formatPercent(value) {
  if (value === null || value === undefined) {
    return 'n/a';
  }
  return Number(value).toFixed(1) + '%';
}

function isOfflineSnapshot(snapshot) {
  return (
    !snapshot ||
    snapshot.stale ||
    !snapshot.healthy ||
    snapshot.fitness_score === null ||
    snapshot.fitness_score === undefined
  );
}

function getMachineInstances(machine) {
  return Array.isArray(machine && machine.instances) ? machine.instances : [];
}

function getMachineGpuText(machine) {
  if (!Array.isArray(machine.gpu) || machine.gpu.length === 0) {
    return 'Unavailable';
  }
  return machine.gpu.join(', ').replace(/(\d)(Gi?B)\b/gi, '$1 $2');
}

function getMachineCpuText(machine) {
  if (!machine.cpu_cores) {
    return machine.cpu_model || 'Unavailable';
  }
  return machine.cpu_cores + ' cores';
}

function getMachineRamText(machine) {
  if (!machine.ram) {
    return 'Unavailable';
  }
  return machine.ram + ' GB';
}

function machineSupportsSharing(machine) {
  return !!(machine && machine.shared_access_enabled);
}

function isSharingForced(machine) {
  return machineSupportsSharing(machine) && !userCanRequestExclusive;
}

function getSharedAccessRequested(machine) {
  if (!machineSupportsSharing(machine)) {
    return false;
  }
  if (isSharingForced(machine)) {
    return true;
  }
  return preferredSharedAccessRequested;
}

function getCurrentMachine() {
  return machines[selectedMachineIndex] || null;
}

function getSelectedMachineInstance(machine) {
  if (!machine || !selectedMachineInstanceId) {
    return null;
  }

  return (
    getMachineInstances(machine).find(function (machineInstance) {
      return machineInstance.instance_id === selectedMachineInstanceId;
    }) || null
  );
}

function assignedCount(instance) {
  return Number(instance.assigned_user_count || instance.assigned_users?.length || 0);
}

function unavailableReason(machine, instance) {
  var snapshot = nodeHealth[instance.instance_id];
  if (isOfflineSnapshot(snapshot)) return snapshot?.stale ? 'Stale data' : 'Offline';
  if (!machineSupportsSharing(machine) && !userCanRequestExclusive) return 'Exclusive only';
  if (instance.has_exclusive_allocation) return 'Exclusive session';
  if (!getSharedAccessRequested(machine) && assignedCount(instance)) return 'In use';
  return '';
}

// Preserve profile order: machineSelect is an index into this user's server-side offers.
function rankedNodes(machine) {
  return getMachineInstances(machine)
    .slice()
    .sort(function (a, b) {
      var score = function (instance) {
        var snapshot = nodeHealth[instance.instance_id];
        return isOfflineSnapshot(snapshot) ? -1 : Number(snapshot.fitness_score);
      };
      return score(b) - score(a) || displayHostname(a).localeCompare(displayHostname(b));
    });
}

function gpuProfile(machine) {
  var raw = getMachineGpuText(machine);
  var match = machine.gpu?.length === 1 && raw.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*(Gi?B)$/i);
  if (!match) return { model: raw === 'Unavailable' ? machine.codename : raw, capacity: '' };
  return { model: match[1], capacity: match[2] + ' ' + match[3] };
}

function percentUsed(used, total) {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0 || used < 0 || used > total) {
    return null;
  }
  return (100 * used) / total;
}

// Use a single device for both VRAM and load, never pool multiple GPUs' memory.
function gpuReading(snapshot) {
  if (!Array.isArray(snapshot?.gpus)) return null;
  var best = null;
  snapshot.gpus.forEach(function (gpu) {
    var total = gpu.memory_total_bytes;
    var used = gpu.memory_used_bytes;
    var pct = percentUsed(used, total);
    if (pct === null || (best && total - used <= best.free)) return;
    best = {
      index: gpu.index,
      free: total - used,
      total: total,
      freePercent: 100 - pct,
      load: percentUsed(gpu.utilization_gpu_pct, 100)
    };
  });
  return best;
}

function getSelectedHistoryMetric(instanceId) {
  if (!selectedHistoryMetricByInstanceId[instanceId]) {
    selectedHistoryMetricByInstanceId[instanceId] = 'fitness';
  }
  return selectedHistoryMetricByInstanceId[instanceId];
}

function setSelectedHistoryMetric(instanceId, metricKey) {
  selectedHistoryMetricByInstanceId[instanceId] = metricKey;
}
