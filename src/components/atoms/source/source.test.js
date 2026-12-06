import test from 'node:test';
import assert from 'node:assert/strict';
import source from './index.js';

test('video source renders HTML src attribute', () => {
    const actual = source({ type: 'video', src: 'video.mp4', attrs: { controls: true, id: 'video-source' }, className: 'custom-video' });
    const expected = '<source src="video.mp4" class="video-src custom-video" controls id="video-source"/>';
    assert.strictEqual(String(actual), expected);
});

test('image source renders HTML srcset attribute and rejects unsafe URLs', () => {
    const actual = source({ type: 'image', srcset: 'image.jpg 1x, image@2x.jpg 2x', attrs: { id: 'image-source' }, className: 'custom-image' });
    const expected = '<source srcset="image.jpg 1x, image@2x.jpg 2x" class="img-src custom-image" id="image-source"/>';
    assert.strictEqual(String(actual), expected);
    assert.throws(() => source({ type: 'image', srcset: 'javascript:alert(1)' }), /Unsupported URL protocol/);
    assert.throws(() => source({ type: 'video', src: 'javascript:alert(1)' }), /Unsupported URL protocol/);
});