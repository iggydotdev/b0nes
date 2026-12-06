import { defineComponent, html } from '../../utils/html.js';
import { processSlot } from '../../utils/processSlot.js';
import { normalizeClasses } from '../../utils/normalizeClasses.js';
import { validateProps, validatePropTypes } from '../../utils/componentError.js';
import { attrsToString } from '../../utils/attrsToString.js';
import { box } from '../../atoms/index.js';

/**
 * Hero component - A prominent banner/hero section for page intros
 * 
 * Renders a hero section using the box atom.
 *
 * @param {Object} props - Component properties
 * @param {string | Array} props.slot - Hero content (text/components or html())
 * @param {string | Object} [props.attrs={}] - Additional HTML attributes
 * @param {string} [props.className=''] - Additional CSS classes to apply
 *
 * @returns {string} Rendered HTML hero section
 *
 * @example
 * hero({
 *   slot: [
 *     text({ is: 'h1', slot: 'Welcome to Our Site' }),
 *     text({ is: 'p', slot: 'Build amazing things with zero dependencies' }),
 *     link({ url: '/get-started', slot: 'Get Started', className: 'btn' })
 *   ]
 * })
 */
export const hero = defineComponent(({
    slot,
    attrs = '',
    className = ''
}) => {
    // Validate required props
    validateProps(
        { slot },
        ['slot'],
        { componentName: 'hero', componentType: 'organism' }
    );
    
    // Validate prop types
    validatePropTypes(
        { className },
        { 
            className: 'string'
        },
        { componentName: 'hero', componentType: 'organism' }
    );
    
    // Validate slot is not empty
    if ((typeof slot === 'string' && slot.trim().length === 0) || 
        (Array.isArray(slot) && slot.length === 0)) {
        console.warn(
            `[b0nes Warning] Hero has empty content. ` +
            `Hero sections should contain headlines, descriptions, or calls-to-action.`
        );
    }
    
    // Process slot content
    const slotContent = processSlot(slot);

    // Suggest including h1 for SEO and accessibility
    if (!slotContent.includes('<h1')) {
        console.info(
            `[b0nes Info] Hero section should typically include an <h1> heading ` +
            `for SEO and accessibility best practices.`
        );
    }

    // Normalize classes - hero class plus any custom classes
    const classes = normalizeClasses(['hero', className]);

    // Use box component as the base
    return box({
        is: 'div',
        className: classes,
        attrs,
        slot: html(slotContent)
    });
}, 'organism:hero');
