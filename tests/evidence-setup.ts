import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

export default async function resetEvidenceOutput(): Promise<void> {
  const outputRoot = process.env.CONTRACTOR_SITE_E2E_ROOT;
  if (!outputRoot) throw new Error('Site evidence output directory missing');
  await Promise.all([
    rm(join(outputRoot, 'screenshots'), { recursive: true, force: true }),
    rm(join(outputRoot, 'videos'), { recursive: true, force: true }),
    rm(join(outputRoot, 'results'), { recursive: true, force: true }),
  ]);
  await Promise.all([
    mkdir(join(outputRoot, 'screenshots'), { recursive: true }),
    mkdir(join(outputRoot, 'videos'), { recursive: true }),
  ]);
}
