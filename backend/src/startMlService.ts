/**
 * In development, if nothing is listening on the ML port, spawn `ml_service/app.py`.
 * Set AUTO_START_ML=0 to disable. Production: only starts if AUTO_START_ML=1.
 */

import { spawn } from 'child_process'
import path from 'path'

const ML_PORT = Number(process.env.ML_SERVICE_PORT || 5050)
const ML_HEALTH_URL = `http://127.0.0.1:${ML_PORT}/health`

function projectRootFromHere(): string {
  return path.resolve(__dirname, '..', '..')
}

async function mlServiceResponds(): Promise<boolean> {
  try {
    const ac = new AbortController()
    const t = setTimeout(() => ac.abort(), 800)
    const r = await fetch(ML_HEALTH_URL, { signal: ac.signal })
    clearTimeout(t)
    return r.ok
  } catch {
    return false
  }
}

async function waitForMl(maxMs: number): Promise<boolean> {
  const deadline = Date.now() + maxMs
  while (Date.now() < deadline) {
    if (await mlServiceResponds()) return true
    await new Promise((r) => setTimeout(r, 350))
  }
  return false
}

function shouldAutoStart(): boolean {
  const v = process.env.AUTO_START_ML
  if (v === '0' || v === 'false') return false
  if (v === '1' || v === 'true') return true
  return process.env.NODE_ENV !== 'production'
}

export async function maybeStartMlService(): Promise<void> {
  if (!shouldAutoStart()) return

  if (await mlServiceResponds()) {
    // eslint-disable-next-line no-console
    console.log(`[ml] service already up (${ML_HEALTH_URL})`)
    return
  }

  const root = projectRootFromHere()
  const script = path.join(root, 'ml_service', 'app.py')
  const pyBin = process.env.PYTHON_EXE?.trim() || (process.platform === 'win32' ? 'py' : 'python')
  const pyArgs = process.platform === 'win32' && pyBin === 'py' ? ['-3', script] : [script]

  // eslint-disable-next-line no-console
  console.log(`[ml] starting Python ML service (${pyBin} ${pyArgs.join(' ')}) …`)

  const child = spawn(pyBin, pyArgs, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PORT: String(ML_PORT) },
    shell: process.platform === 'win32',
  })

  child.on('error', (err) => {
    // eslint-disable-next-line no-console
    console.error('[ml] spawn failed:', err.message)
    // eslint-disable-next-line no-console
    console.error(
      '[ml] Install Python 3, then: cd ml_service && pip install -r requirements.txt',
    )
    // eslint-disable-next-line no-console
    console.error('[ml] Or set PYTHON_EXE to your python.exe path if "py" / "python" is not on PATH.')
  })

  const ok = await waitForMl(20000)
  if (ok) {
    // eslint-disable-next-line no-console
    console.log(`[ml] fertilizer ML API ready on port ${ML_PORT}`)
  } else {
    // eslint-disable-next-line no-console
    console.warn(
      `[ml] did not become ready in time. Run manually: cd ml_service && ${pyBin === 'py' ? 'py -3' : pyBin} app.py`,
    )
  }
}
