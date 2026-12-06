import { defineComponent, html } from '../../utils/html.js';
import { processSlot } from '../../utils/processSlot.js';
import { normalizeClasses } from '../../utils/normalizeClasses.js';
import { validateProps, validatePropTypes, createComponentError } from '../../utils/componentError.js';
import { escapeAttr } from '../../utils/escapeAttr.js';
import { attrsToString } from '../../utils/attrsToString.js';
import { box } from '../../atoms/index.js';

/**
 * CTA component - A call-to-action section for driving user engagement
 * 
 * Renders a call-to-action (CTA) section using the box atom.
 *
 * @param {Object} props - Component properties
 * @param {string | Array} props.slot - CTA content (components, text, or html())
 * @param {string | Object} [props.attrs={}] - Additional HTML attributes
 * @param {string} [props.className=''] - Additional CSS classes to apply
 * @param {string} [props.id] - CTA section ID attribute
 * @param {string} [props.ariaLabel] - Accessible label for screen readers
 * @param {string} [props.variant] - CTA style variant (e.g., 'primary', 'secondary', 'urgent')
 *
 * @returns {string} Rendered HTML CTA section
 *
 * @example
 * cta({
 *   ariaLabel: 'Sign up call to action',
 *   slot: [
 *     text({ is: 'h2', slot: 'Ready to Get Started?' }),
 *     link({ url: '/signup', slot: 'Sign Up Free', className: 'btn primary' })
 *   ]
 * })
 */
export const cta = defineComponent(({
    slot,
    attrs = '',
    className = '',
    id,
    ariaLabel,
    variant
}) => {
    // Validate required props
    validateProps(
        { slot },
        ['slot'],
        { componentName: 'cta', componentType: 'organism' }
    );
    
    // Validate prop types
    validatePropTypes(
        { className },
        { 
            className: 'string'
        },
        { componentName: 'cta', componentType: 'organism' }
    );
    
    // Validate slot is not empty
    if ((typeof slot === 'string' && slot.trim().length === 0) || 
        (Array.isArray(slot) && slot.length === 0)) {
        console.warn(
            `[b0nes Warning] CTA has empty content. ` +
            `CTAs should contain persuasive text and action buttons/links.`
        );
    }
    
    // Process slot content
    const slotContent = processSlot(slot);

    // Suggest including an action element (button or link)
    const hasAction = slotContent.includes('<button') ||
                      slotContent.includes('<a ') ||
                      slotContent.includes('<a>');

    if (!hasAction) {
        console.warn(
            `[b0nes Warning] CTA section should include an action element ` +
            `(button or link) for users to interact with.`
        );
    }

    // Suggest including a heading
    const hasHeading = slotContent.match(/<h[1-6]/);
    if (!hasHeading) {
        console.info(
            `[b0nes Info] CTA section should typically include a heading ` +
            `(h2-h4) to communicate the value proposition.`
        );
    }

    // Build classes array with variant if provided
    const classArray = ['cta'];
    if (variant) {
        classArray.push(variant);
    }
    if (className) {
        classArray.push(className);
    }

    // Normalize classes
    const classes = normalizeClasses(classArray);

    const extraAttrs = attrsToString(
        typeof attrs === 'object' && attrs !== null && !Array.isArray(attrs)
            ? { ...(id ? { id } : {}), ...(ariaLabel ? { 'aria-label': ariaLabel } : {}), ...attrs }
            : attrs
    );
    const idAttr = (typeof attrs === 'string' && id) ? ` id="${escapeAttr(id)}"` : '';
    const ariaLabelAttr = (typeof attrs === 'string' && ariaLabel) ? ` aria-label="${escapeAttr(ariaLabel)}"` : '';
    const boxAttrs = `${idAttr}${ariaLabelAttr}${extraAttrs}`.trim();

    // Use box component as the base
    return box({
        is: 'div',
        className: classes,
        attrs: boxAttrs,
        slot: html(slotContent)
    });
}, 'organism:cta');
