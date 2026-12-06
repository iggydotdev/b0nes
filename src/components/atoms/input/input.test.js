import test from 'node:test';
import assert from 'node:assert';
import input from './index.js';

test('input rendering', () => {
    const actual = input({type: 'text', attrs: 'placeholder="Enter text" id="text-input"', className: 'custom-input'});
    const expected = '<input type="text" class="input custom-input" placeholder="Enter text" id="text-input"/>';
    assert.strictEqual(String(actual), expected);
});

test('input falls back to text on unknown type', (t) => {
    t.mock.method(console, 'warn', () => {});
    const actual = input({ type: 'not-a-type' });
    assert.match(String(actual), /^<input type="text" /);
});
