import { randomUUID } from 'node:crypto';
import { lstat, mkdtemp, readdir, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';

// A private local root belongs to one PID namespace. The nonce distinguishes
// a previous process that ran under this same PID (e.g. a container restart).
const generation = randomUUID();
const directory =
  /^whistle-report-v1-([1-9]\d{0,8})-([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})-[A-Za-z0-9]{6}$/;

function abandoned(name: string) {
  const match = directory.exec(name);
  if (!match) return false;
  const pid = Number(match[1]);
  if (pid === process.pid) return match[2] !== generation;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    // Unknown ownership or permission failure is never proof of a dead process.
    return (error as NodeJS.ErrnoException).code === 'ESRCH';
  }
}

export class WorkbookStaging {
  private recovered = false;
  constructor(private readonly root = process.env.REPORT_STAGING_ROOT ?? tmpdir()) {}

  async onModuleInit() {
    try {
      await this.recover();
    } catch {
      // Do not block unrelated requests if the mount is offline. create() must
      // complete recovery before admitting an export, or the caller returns 503.
      this.recovered = false;
    }
  }

  private async recover() {
    if (!isAbsolute(this.root)) throw new Error('Expected an absolute staging path.');
    for (const entry of await readdir(this.root, { withFileTypes: true })) {
      if (!entry.isDirectory() || !abandoned(entry.name)) continue;
      const dir = join(this.root, entry.name);
      try {
        const info = await lstat(dir);
        if (!info.isDirectory() || (process.getuid && info.uid !== process.getuid())) continue;
        const files = await readdir(dir);
        if (files.some((file) => file !== 'report.xlsx')) continue;
        if (files.length) {
          const file = join(dir, 'report.xlsx');
          if (!(await lstat(file)).isFile()) continue;
          await unlink(file);
        }
        await rmdir(dir);
      } catch (error) {
        // Another instance may already have reclaimed this directory.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    this.recovered = true;
  }

  async create() {
    if (!this.recovered) await this.recover();
    return mkdtemp(join(this.root, `whistle-report-v1-${process.pid}-${generation}-`));
  }
}
