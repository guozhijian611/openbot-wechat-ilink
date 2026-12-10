import { spawn } from 'node:child_process';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

function psQuote(value) { return `'${value.replaceAll("'", "''")}'`; }

export function createDpapi({ exec = spawn, platform = process.platform, appData = process.env.APPDATA, directory, file = 'wechat-ilink.state.dpapi' } = {}) {
  if (platform !== 'win32') throw new Error('Encrypted persistence is currently supported on Windows only.');
  const dir = directory ?? path.join(appData ?? '', 'OpenBot', 'WeChatILink');
  const filePath = path.join(dir, file);
  const script = (method) => `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $s=[Console]::In.ReadToEnd(); $b=[Convert]::FromBase64String($s); $scope=[Security.Cryptography.DataProtectionScope]::CurrentUser; if('${method}' -eq 'protect') {$o=[Security.Cryptography.ProtectedData]::Protect($b,$null,$scope); [Console]::Out.Write([Convert]::ToBase64String($o))} else {$o=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,$scope); [Console]::Out.Write([Convert]::ToBase64String($o))}`;
  const transform = (method, input) => new Promise((resolve, reject) => {
    const child = exec('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script(method)], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => code === 0 ? resolve(Buffer.from(stdout.trim(), 'base64')) : reject(new Error(`DPAPI ${method} failed (${code}): ${stderr.trim()}`)));
    child.stdin.end(Buffer.from(input).toString('base64'), 'utf8');
  });
  return {
    filePath,
    async save(state) {
      await mkdir(dir, { recursive: true });
      const encrypted = await transform('protect', Buffer.from(JSON.stringify(state), 'utf8'));
      const temp = `${filePath}.${randomBytes(8).toString('hex')}.tmp`;
      try { await writeFile(temp, encrypted, { flag: 'wx' }); await rename(temp, filePath); }
      finally { await rm(temp, { force: true }); }
    },
    async load() {
      let encrypted;
      try { encrypted = await readFile(filePath); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
      const plain = await transform('unprotect', encrypted);
      return JSON.parse(plain.toString('utf8'));
    },
    async clear() { await rm(filePath, { force: true }); },
  };
}
