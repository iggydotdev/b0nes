import fs from 'node:fs';
import path from 'node:path';
import { writeOutputFile } from './outputPath.js';

/** Generate a native ESM registration entry without rewriting component source. */
export async function createPageBundle(pageName, dependencies, outputDir, { verbose = false } = {}) {
    const segments = String(pageName || 'index').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
    if (!segments.length || segments.some(segment => segment === '.' || segment === '..')) {
        throw new Error(`Unsafe bundle page name: ${pageName}`);
    }
    const bundleRelative = path.posix.join('assets', 'js', 'bundles', ...segments.slice(0, -1), `${segments.at(-1)}.bundle.js`);
    const bundleDir = path.posix.dirname(bundleRelative);
    const imports = [];
    const registrations = [];
    for (const dep of [...(dependencies || [])].sort()) {
        const [type, name] = dep.split(':');
        const typeDir = `${type}s`;
        const source = path.resolve('src/components', typeDir, name, 'client.js');
        if (!fs.existsSync(source)) continue;
        const symbol = `behavior${imports.length}`;
        const url = path.posix.relative(bundleDir, path.posix.join('assets', 'js', 'behaviors', typeDir, name, 'client.js'));
        imports.push(`import { client as ${symbol} } from ${JSON.stringify(url)};`);
        registrations.push(`window.b0nes.register(${JSON.stringify(`${typeDir}:${name}`)}, ${symbol});`);
    }
    if (!imports.length) return null;
    const runtimeUrl = path.posix.relative(bundleDir, path.posix.join('assets', 'js', 'client', 'b0nes.js'));
    // Explicit dependency guarantees the runtime exists before registration.
    const source = [
        `import ${JSON.stringify(runtimeUrl)};`, ...imports, '', ...registrations, ''
    ].join('\n');
    writeOutputFile(outputDir, path.join(outputDir, bundleRelative), source);
    if (verbose) console.log(`   Created ESM entry: ${bundleRelative} (${imports.length} behaviors)`);
    return '/' + bundleRelative;
}
