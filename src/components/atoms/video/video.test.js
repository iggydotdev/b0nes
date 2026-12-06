import test from 'node:test';
import assert from 'node:assert';
import video from './index.js';
import source from '../source/index.js';

test('video rendering', () => {
    const actual = video({ attrs: { controls: true, id: 'video-player' }, className: 'custom-video', slot: [source({ type: 'video', src: 'video.mp4', attrs: { controls: true, id: 'video-source' }, className: 'custom-video' })] });
    const expected = '<video class="video custom-video" controls id="video-player"><source src="video.mp4" class="video-src custom-video" controls id="video-source"/></video>';
    assert.strictEqual(String(actual), expected);
});
