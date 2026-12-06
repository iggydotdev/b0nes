import test from 'node:test';
import assert from 'node:assert';
import path from 'node:path';
import { validateAndSanitizePath } from './sanitizePaths.js';

test('sanitizePaths - allows safe relative file in baseDir', () => {
    const baseDir = path.resolve('/var/app/pages');
    const result = validateAndSanitizePath('about/index.html', baseDir);
    assert.strictEqual(result.safe, true);
    assert.strictEqual(result.sanitized, path.resolve(baseDir, 'about/index.html'));
});

test('sanitizePaths - blocks directory traversal ..', () => {
    const baseDir = path.resolve('/var/app/pages');
    const result = validateAndSanitizePath('../../../etc/passwd', baseDir);
    assert.strictEqual(result.safe, false);
    assert.strictEqual(result.error, 'Path traversal detected');
});

test('sanitizePaths - blocks sibling prefix bypass attack', () => {
    // /var/app/pages-secret starts with /var/app/pages if not checking boundary
    const baseDir = path.resolve('/var/app/pages');
    const result = validateAndSanitizePath('../pages-secret/passwords.txt', baseDir);
    assert.strictEqual(result.safe, false);
});

test('sanitizePaths - blocks forbidden files (.env, .git, etc.) without false positives', () => {
    const baseDir = path.resolve('/var/app/pages');
    for (const blocked of ['.env', '.env.local', '.env.js', '.git/config', 'node_modules/pkg/index.js', '.certs/key.pem', 'package.json']) {
        const result = validateAndSanitizePath(blocked, baseDir);
        assert.strictEqual(result.safe, false, blocked);
        assert.ok(result.error.includes('forbidden'), blocked);
    }
    for (const allowed of ['.environment.css', '.github/badge.png', 'assets/my-package.json.bak']) {
        const result = validateAndSanitizePath(allowed, baseDir);
        assert.strictEqual(result.safe, true, allowed);
    }
});

test('sanitizePaths - blocks null byte injection', () => {
    const baseDir = path.resolve('/var/app/pages');
    const result = validateAndSanitizePath('test.png\0.js', baseDir);
    assert.strictEqual(result.safe, false);
});
