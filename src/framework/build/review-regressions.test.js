import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { buildPathname } from './pipeline/buildPathName.js';
import { generateRoute } from './pipeline/generateRoute.js';
import { routeOutputPath } from './pipeline/outputPath.js';
import { safeBuildRoute } from './pipeline/ssg.js';
import { copyColocatedAssets } from './pipeline/colocatedAssets.js';
import { copyComponentBehaviors } from './pipeline/copyComponentBehaviors.js';
import { compose, clearCompositionCache } from '../core/compose.js';
import { tabs } from '../../components/molecules/tabs/tabs.js';
import { image } from '../../components/atoms/image/image.js';
import { box } from '../../components/atoms/box/box.js';
import { resolveAssetPath } from '../server/handlers/resolveAssetPath.js';

const fixture = t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'b0nes-review-regression-'));
    t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
    return dir;
};

test('dynamic parameters reject traversal and substitute exact names without replacement tokens', () => {
    for (const slug of ['../escape', '../../escape', '..', '.', '', 'a/b', 'a\\b', '%2e%2e', '%2fescape', 'bad\0']) {
        assert.throws(() => buildPathname('/posts/:slug', {slug}), /Unsafe/);
    }
    assert.equal(buildPathname('/:id/:id2/:id', {id:'$&', id2:'café & tea'}), '/%24%26/caf%C3%A9%20%26%20tea/%24%26');
    assert.throws(() => buildPathname('/:slug', Object.create({slug:'inherited'})), /Missing/);
});

test('route writes reject escaping paths and symlink destinations', async t => {
    const dir = fixture(t), out = path.join(dir,'public');
    const route = {pattern:{pathname:'/posts/:slug'},components:[],meta:{interactive:false}};
    await assert.rejects(generateRoute(route,out,[{slug:'../../escaped'}]), /Unsafe/);
    assert.equal(fs.existsSync(path.join(dir,'escaped')),false);
    assert.throws(() => routeOutputPath(out,'/../escaped'), /Unsafe/);
    const outside = path.join(dir,'outside'); fs.mkdirSync(out); fs.mkdirSync(outside);
    fs.symlinkSync(outside,path.join(out,'linked'),'dir');
    await assert.rejects(generateRoute({...route,pattern:{pathname:'/linked'}},out), /Symlink/);
    assert.equal(fs.existsSync(path.join(outside,'index.html')),false);
    await generateRoute(route,out,[{slug:'hello world'}]);
    assert.ok(fs.existsSync(path.join(out,'posts/hello%20world/index.html')));
});

test('failed colocated assets fail route generation', async t => {
    const dir = fixture(t), out = path.join(dir,'public');
    const filePath = path.join(dir,'src/pages/about/index.js');
    fs.mkdirSync(path.dirname(filePath),{recursive:true}); fs.writeFileSync(filePath,'');
    fs.writeFileSync(path.join(path.dirname(filePath),'style.css'),'body{}');
    fs.mkdirSync(path.join(out,'about/style.css'),{recursive:true});
    const route = {pattern:{pathname:'/about'},filePath,load:async()=>({components:[]})};
    const result = await safeBuildRoute(route,out,{continueOnError:true});
    assert.equal(result.success,false); assert.match(result.error,/Failed to copy route assets/);
    assert.equal(fs.existsSync(path.join(out,'about/index.html')),false);
    await assert.rejects(safeBuildRoute(route,out,{continueOnError:false}),/Failed to copy route assets/);
});

test('component and metadata asset URLs match directory and HTML routes', () => {
    clearCompositionCache();
    const tree = [{type:'atom',name:'box',props:{slot:{type:'atom',name:'image',props:{src:'./photo.png',alt:'Photo'}}}}];
    for (const pathname of ['/about','/about/','/about/index.html']) {
        const rendered = compose(tree,{strict:true,route:{pattern:{pathname}}});
        assert.match(rendered,/src="\/about\/photo.png"/);
        assert.equal(resolveAssetPath('./photo.png',pathname),'/about/photo.png');
    }
    assert.match(compose(tree,{strict:true,route:{pattern:{pathname:'/other'}}}),/src="\/other\/photo.png"/);
});

test('public assets exclude tests while preserving runtime modules', async t => {
    const dir = fixture(t), out = path.join(dir,'public');
    const filePath = path.join(dir,'src/pages/about/index.js'); fs.mkdirSync(path.dirname(filePath),{recursive:true});
    for (const name of ['index.js','index.test.js','foo.spec.js','[slug].js',':slug.js','script.js','style.css']) {
        fs.writeFileSync(path.join(path.dirname(filePath),name),'');
    }
    copyColocatedAssets(filePath,out);
    assert.deepEqual(fs.readdirSync(path.join(out,'about')).sort(),['script.js','style.css']);
    await copyComponentBehaviors(out);
    const base = path.join(out,'assets/js/behaviors');
    assert.ok(fs.existsSync(path.join(base,'molecules/tabs/client.js')));
    assert.ok(fs.existsSync(path.join(base,'utils/html.js')));
    assert.equal(fs.existsSync(path.join(base,'utils/generator')),false);
    const scan = dir => fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry => entry.isDirectory() ? scan(path.join(dir,entry.name)) : [entry.name]);
    assert.ok(scan(base).every(name => !/\.(test|spec)\.js$/.test(name)));
});

test('serialized component dependencies survive top-level, nested, and cached rendering', () => {
    clearCompositionCache();
    const serialized = JSON.parse(JSON.stringify(tabs({tabs:[{label:'A',content:'B'}]})));
    for (const tree of [[serialized],[{type:'atom',name:'box',props:{slot:serialized}}],[box({slot:serialized})]]) {
        for (let i=0;i<2;i++) {
            const dependencies = new Set();
            assert.match(compose(tree,{dependencies,strict:true}),/data-b0nes="molecules:tabs"/);
            assert.ok(dependencies.has('molecule:tabs'));
        }
    }
    assert.throws(() => compose([{html:'<p>x</p>',dependencies:['atom:../../bad']}],{strict:true}),/Invalid serialized/);
});

test('direct helper assets retain their snapshot and resolve through nested and serialized components', () => {
    const props = { src: './photo.png', alt: '<unsafe>' };
    const tree = [box({ slot: image(props) })];
    props.src = './edited.png';
    for (const input of [tree, JSON.parse(JSON.stringify(tree))]) {
        for (const assetBasePath of ['/posts/', '/catalog/%5Bcategory%5D/']) {
            const context = { assetBasePath, route: { pattern: { pathname: '/catalog/books/guide' } }, strict: true };
            for (let attempt = 0; attempt < 2; attempt++) {
                const output = compose(input, context);
                assert.ok(output.includes(`src="${assetBasePath}photo.png"`));
                assert.ok(output.includes('alt="&lt;unsafe&gt;"'));
                assert.ok(!output.includes('edited.png'));
            }
        }
    }
});

test('dynamic SSG does not leak externalData fields or assetBasePath into meta tags and supports meta(data)', async t => {
    const dir = fixture(t), out = path.join(dir, 'public');
    const route = {
        pattern: { pathname: '/posts/:slug' },
        filePath: path.join(dir, 'src/pages/posts/[slug].js'),
        meta: { title: 'Default', interactive: false },
        components: data => [{ type: 'atom', name: 'text', props: { is: 'h1', slot: data.title } }]
    };
    await generateRoute(route, out, [{
        slug: 'secret-post',
        title: 'Public Title',
        description: 'Public Summary',
        body: 'PRIVATE_BODY_TEXT',
        draft: true,
        internalId: 'usr_999'
    }], { pagesDir: path.join(dir, 'src/pages') });
    const html = fs.readFileSync(path.join(out, 'posts/secret-post/index.html'), 'utf8');
    assert.match(html, /<title>Public Title<\/title>/);
    assert.match(html, /<meta name="description" content="Public Summary">/);
    assert.equal(html.includes('PRIVATE_BODY_TEXT'), false);
    assert.equal(html.includes('name="body"'), false);
    assert.equal(html.includes('name="draft"'), false);
    assert.equal(html.includes('name="internalId"'), false);
    assert.equal(html.includes('name="assetBasePath"'), false);

    const fnRoute = {
        ...route,
        meta: data => ({ title: `Post: ${data.title}`, interactive: false })
    };
    await generateRoute(fnRoute, out, [{ slug: 'fn-post', title: 'Custom Meta', secret: 'HIDDEN' }], { pagesDir: path.join(dir, 'src/pages') });
    const fnHtml = fs.readFileSync(path.join(out, 'posts/fn-post/index.html'), 'utf8');
    assert.match(fnHtml, /<title>Post: Custom Meta<\/title>/);
    assert.equal(fnHtml.includes('HIDDEN'), false);
});

test('production bundles do not collide between /a-b and /a/b and build preserves unmanaged files by default', t => {
    const dir = fixture(t), out = path.join(dir, 'public');
    const write = (rel, content) => {
        const file = path.join(dir, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    };
    const rootSrc = fileURLToPath(new URL('../../', import.meta.url));
    fs.cpSync(rootSrc, path.join(dir, 'src'), { recursive: true, filter: file => !file.endsWith('.test.js') });
    write('package.json', '{"type":"module","version":"0.4.0"}');
    write('public/uploads/keep.txt', 'preserve me');
    write('src/pages/a-b/index.js', `export const components = [{ type: 'molecule', name: 'tabs', props: { tabs: [{ label: 'One', content: 'Dash' }] } }];`);
    write('src/pages/a/b/index.js', `export const components = [{ type: 'molecule', name: 'modal', props: { id: 'm', slot: 'Slash' } }];`);
    write('run-bundle-test.mjs', `
        import assert from 'node:assert/strict';
        import { build } from './src/framework/build/pipeline/ssg.js';
        const result = await build('public', { production: true });
        assert.equal(result.success, true);
    `);
    const run = spawnSync(process.execPath, ['run-bundle-test.mjs'], {
        cwd: dir, encoding: 'utf8', timeout: 30000,
        env: { ...process.env, NODE_ENV: 'production', npm_lifecycle_event: '' }
    });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.equal(fs.readFileSync(path.join(out, 'uploads/keep.txt'), 'utf8'), 'preserve me');
    const dashBundle = path.join(out, 'assets/js/bundles/a-b.bundle.js');
    const slashBundle = path.join(out, 'assets/js/bundles/a/b.bundle.js');
    assert.ok(fs.existsSync(dashBundle));
    assert.ok(fs.existsSync(slashBundle));
    assert.match(fs.readFileSync(dashBundle, 'utf8'), /molecules:tabs/);
    assert.match(fs.readFileSync(slashBundle, 'utf8'), /molecules:modal/);
    assert.match(fs.readFileSync(slashBundle, 'utf8'), /\.\.\/\.\.\/client\/b0nes\.js/);
    assert.equal(fs.readFileSync(path.join(out, 'a-b/index.html'), 'utf8').includes('0.1.11'), false);
});
