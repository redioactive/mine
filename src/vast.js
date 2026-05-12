const DEFAULT_VAST_API_BASE = 'https://console.vast.ai/api/v0';
const DEFAULT_VAST_IMAGE = 'nvidia/cuda:12.4.1-devel-ubuntu22.04';
const DEFAULT_VAST_DISK_GB = 30;

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function envLine(name, value) {
  if (value == null || value === '') return '';
  return `export ${name}=${shellQuote(value)}`;
}

function flagLine(flag, value) {
  if (value == null || value === '') return '';
  return ` ${flag} ${shellQuote(value)}`;
}

export function buildVastOnstart(args) {
  const refLine = args.vastRef
    ? `git clone --depth 1 --branch "$HASH256_VAST_REF" "$HASH256_VAST_REPO_URL" hash256-cli`
    : `git clone --depth 1 "$HASH256_VAST_REPO_URL" hash256-cli`;
  const maxFee = args.maxFeeGwei == null ? '' : flagLine('--max-fee-gwei', args.maxFeeGwei);
  const noSubmit = args.noSubmit ? ' --no-submit' : '';
  const once = args.once ? ' --once' : '';

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '',
    envLine('HASH256_VAST_REPO_URL', args.vastRepo),
    envLine('HASH256_VAST_REF', args.vastRef),
    ': "${HASH256_PRIVATE_KEY:?set HASH256_PRIVATE_KEY in the Vast instance environment}"',
    ': "${HASH256_RPC_URL:=https://ethereum.publicnode.com}"',
    '',
    'export DEBIAN_FRONTEND=noninteractive',
    'apt-get update',
    'apt-get install -y --no-install-recommends ca-certificates curl git build-essential ocl-icd-libopencl1',
    'if ! command -v node >/dev/null 2>&1 || ! node -e "process.exit(Number(process.versions.node.split(\'.\')[0]) >= 20 ? 0 : 1)"; then',
    '  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -',
    '  apt-get install -y --no-install-recommends nodejs',
    'fi',
    '',
    'mkdir -p /workspace',
    'cd /workspace',
    'rm -rf hash256-cli',
    refLine,
    'cd hash256-cli',
    'npm ci || npm install',
    'gcc -O2 src/gpu_miner.c -ldl -o src/gpu_miner',
    'chmod +x src/gpu_miner',
    '',
    [
      'node src/cli.js --gpu --gpu-platform -1',
      flagLine('--gpu-batch-size', args.gpuBatchSize),
      flagLine('--progress-ms', args.progressMs),
      flagLine('--retarget-ms', args.retargetMs),
      flagLine('--gas-multiplier', args.gasMultiplier),
      flagLine('--min-gas', args.minGas?.toString?.() ?? args.minGas),
      flagLine('--max-gas', args.maxGas?.toString?.() ?? args.maxGas),
      flagLine('--priority-fee-gwei', args.priorityFeeGwei),
      maxFee,
      noSubmit,
      once,
    ].join(''),
  ].filter((line) => line !== '').join('\n');
}

export function applyVastEnvDefaults(args) {
  args.vastApiBase = process.env.HASH256_VAST_API_BASE || DEFAULT_VAST_API_BASE;
  args.vastApiKey = process.env.VAST_API_KEY || process.env.HASH256_VAST_API_KEY;
  args.vastOfferId = process.env.HASH256_VAST_OFFER_ID;
  args.vastInstanceId = process.env.HASH256_VAST_INSTANCE_ID;
  args.vastRepo = process.env.HASH256_VAST_REPO_URL;
  args.vastRef = process.env.HASH256_VAST_REF || '';
  args.vastImage = process.env.HASH256_VAST_IMAGE || DEFAULT_VAST_IMAGE;
  args.vastDisk = Number.parseFloat(process.env.HASH256_VAST_DISK_GB || String(DEFAULT_VAST_DISK_GB));
  args.vastLabel = process.env.HASH256_VAST_LABEL || 'hash256-cloud-gpu';
  args.vastPrice = process.env.HASH256_VAST_PRICE ? Number.parseFloat(process.env.HASH256_VAST_PRICE) : undefined;
  args.vastPrintOnstart = false;
  args.vastDryRun = false;
}

export function validateVastArgs(args) {
  if (!args.vastPrintOnstart && !args.privateKey) throw new Error('HASH256_PRIVATE_KEY is required so the Vast instance can submit mine(nonce) transactions');
  if (!args.vastRepo) throw new Error('HASH256_VAST_REPO_URL or --vast-repo is required because the cloud instance must clone this project');
  if (!Number.isFinite(args.vastDisk) || args.vastDisk < 10) throw new Error('--vast-disk must be at least 10 GB');
  if (args.vastPrice != null && (!Number.isFinite(args.vastPrice) || args.vastPrice <= 0)) throw new Error('--vast-price must be > 0');
  if (!args.vastPrintOnstart && !args.vastDryRun) {
    if (!args.vastApiKey) throw new Error('VAST_API_KEY or HASH256_VAST_API_KEY is required to create a Vast.ai instance');
    if (/your|你的|here|key_here|example/i.test(args.vastApiKey)) {
      throw new Error('VAST_API_KEY still looks like a placeholder. Create a real API key in the Vast.ai console Keys page.');
    }
    if (/^ssh-/i.test(args.vastApiKey) || /^ssh-(rsa|ed25519)\s/i.test(args.vastApiKey)) {
      throw new Error('VAST_API_KEY looks like an SSH key. Use a Vast.ai API key from the console Keys page, not your SSH public key.');
    }
    if (!args.vastOfferId && !args.vastInstanceId) {
      throw new Error('Set HASH256_VAST_OFFER_ID to create a new instance, or HASH256_VAST_INSTANCE_ID to reuse an existing Vast.ai instance.');
    }
  }
}

export function buildVastEnv(args) {
  const env = {
    HASH256_PRIVATE_KEY: args.privateKey,
    HASH256_RPC_URL: args.rpc,
    HASH256_PRIORITY_FEE_GWEI: String(args.priorityFeeGwei),
    HASH256_BASE_FEE_MULTIPLIER: String(args.feeMultiplier),
  };
  if (args.maxFeeGwei != null) env.HASH256_MAX_FEE_GWEI = String(args.maxFeeGwei);
  return env;
}

function buildHeaders(args) {
  return {
    Authorization: `Bearer ${args.vastApiKey}`,
    'Content-Type': 'application/json',
  };
}

async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { raw: text };
  }
}

export async function createVastInstance(args, onstart) {
  const body = {
    image: args.vastImage,
    label: args.vastLabel,
    disk: args.vastDisk,
    runtype: 'ssh_direct',
    target_state: 'running',
    cancel_unavail: true,
    lang_utf8: true,
    python_utf8: true,
    env: buildVastEnv(args),
    onstart,
  };
  if (args.vastPrice != null) body.price = args.vastPrice;

  const res = await fetch(`${args.vastApiBase}/asks/${encodeURIComponent(args.vastOfferId)}/`, {
    method: 'PUT',
    headers: buildHeaders(args),
    body: JSON.stringify(body),
  });
  const data = await readJson(res);
  if (!res.ok || data.success === false) {
    const detail = data.msg || data.error || data.raw || JSON.stringify(data);
    if (/no_such_ask|not available|Instance type by id/i.test(detail)) {
      throw new Error(
        `Vast.ai offer ${args.vastOfferId} is not available. ` +
        `You likely used an Instance ID from the Instances page, or an old offer that has already disappeared. ` +
        `Open https://cloud.vast.ai/create/, choose a currently available machine, and copy its offer/ask id into HASH256_VAST_OFFER_ID.`,
      );
    }
    throw new Error(`Vast.ai create instance failed (${res.status}): ${detail}`);
  }
  return data;
}

export async function showVastInstance(args, instanceId) {
  const res = await fetch(`${args.vastApiBase}/instances/${encodeURIComponent(instanceId)}/`, {
    method: 'GET',
    headers: buildHeaders(args),
  });
  const data = await readJson(res);
  if (!res.ok) {
    const detail = data.msg || data.error || data.raw || JSON.stringify(data);
    throw new Error(`Vast.ai show instance failed (${res.status}): ${detail}`);
  }
  return data.instances || data.instance || data;
}

export async function startVastInstance(args, instanceId) {
  const res = await fetch(`${args.vastApiBase}/instances/${encodeURIComponent(instanceId)}/`, {
    method: 'PUT',
    headers: buildHeaders(args),
    body: JSON.stringify({ state: 'running' }),
  });
  const data = await readJson(res);
  if (!res.ok || data.success === false) {
    const detail = data.msg || data.error || data.raw || JSON.stringify(data);
    throw new Error(`Vast.ai start instance failed (${res.status}): ${detail}`);
  }
  return data;
}

export async function updateVastInstance(args, instanceId, body) {
  const res = await fetch(`${args.vastApiBase}/instances/${encodeURIComponent(instanceId)}/`, {
    method: 'PUT',
    headers: buildHeaders(args),
    body: JSON.stringify(body),
  });
  const data = await readJson(res);
  if (!res.ok || data.success === false) {
    const detail = data.msg || data.error || data.raw || JSON.stringify(data);
    throw new Error(`Vast.ai update instance failed (${res.status}): ${detail}`);
  }
  return data;
}

export async function rebootVastInstance(args, instanceId) {
  const res = await fetch(`${args.vastApiBase}/instances/reboot/${encodeURIComponent(instanceId)}/`, {
    method: 'PUT',
    headers: buildHeaders(args),
  });
  const data = await readJson(res);
  if (!res.ok || data.success === false) {
    const detail = data.msg || data.error || data.raw || JSON.stringify(data);
    throw new Error(`Vast.ai reboot instance failed (${res.status}): ${detail}`);
  }
  return data;
}
