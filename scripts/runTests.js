const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..');
const testDir = path.join(repoRoot, 'test');

const testFiles = fs
    .readdirSync(testDir)
    .filter(f => f.endsWith('.test.js'))
    .sort();

if (!testFiles.length) {
    console.error('No test files found in', testDir);
    process.exit(1);
}

let passed = 0;
for (const file of testFiles) {
    const absPath = path.join(testDir, file);
    const res = spawnSync(process.execPath, [absPath], {
        cwd: repoRoot,
        stdio: 'inherit',
    });
    if (res.status !== 0) {
        console.error(`FAILED: ${file} (exit ${res.status})`);
        process.exit(res.status || 1);
    }
    passed += 1;
}

console.log(`ALL ${passed} TEST SUITES PASSED!`);
