import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootPkgPath = resolve(process.cwd(), 'package.json');
const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf8')) as {
  version: string;
  dependencies?: Record<string, string>;
};

const runtimeDeps: Record<string, string> = {};
for (const [name, version] of Object.entries(rootPkg.dependencies ?? {})) {
  if (name.startsWith('@aws-sdk/')) {
    runtimeDeps[name] = version;
  }
}

const outDir = resolve(process.cwd(), 'dist-server');
mkdirSync(outDir, { recursive: true });
const lambdaPkg = {
  name: 'secret-santa-sorted-lambda',
  private: true,
  version: rootPkg.version,
  type: 'module',
  dependencies: runtimeDeps
};

writeFileSync(
  resolve(outDir, 'package.json'),
  `${JSON.stringify(lambdaPkg, null, 2)}\n`,
  'utf8'
);
