
/**
 * b0nes FSM & Router Connector
 * Re-exports pure FSM primitives from fsm-core.js alongside router/DOM bindings.
 */
import compose from './compose.js';
import { URLPattern } from '../shared/urlPattern.js';
export { createFSM, composeFSM } from './fsm-core.js';
import { createFSM } from './fsm-core.js';

/** Compile and validate route definitions once for rendering and history matching. */
const normalizeRoutes = (routes) => {
    if (!Array.isArray(routes) || !routes.length) throw new TypeError('[Router FSM] At least one route is required');
    const names = new Set();
    return routes.map(route => {
        if (!route || typeof route.name !== 'string' || !route.name || names.has(route.name.toUpperCase()) ||
            typeof route.url !== 'string' || !route.url.startsWith('/') || route.url.startsWith('//')) {
            throw new TypeError('[Router FSM] Routes need unique names and local URL paths');
        }
        names.add(route.name.toUpperCase());
        return { ...route, pattern: route.pattern || new URLPattern({ pathname: route.url }) };
    });
};

const matchRoute = (routes, pathname) => {
    for (const route of routes) {
        const match = route.pattern.exec({ pathname });
        if (!match) continue;
        const params = Object.fromEntries(Object.entries(match.pathname.groups || {}).map(([key, value]) => {
            try { return [key, decodeURIComponent(value)]; }
            catch { return [key, value]; }
        }));
        return { route, params };
    }
    return null;
};

/** Create a router FSM and return the same normalized routes used for URL matching. */
export const createRouterFSM = (routes) => {
    const routePatterns = normalizeRoutes(routes);
    const initialMatch = matchRoute(routePatterns, window.location.pathname);
    const states = Object.fromEntries(routePatterns.map(route => [route.name, {
        on: Object.fromEntries(routePatterns.map(other => [`GOTO_${other.name.toUpperCase()}`, other.name])),
        actions: {
            onEntry: (context, data) => ({ ...(data || {}), ...(route.onEnter?.(context, data) || {}) }),
            onExit: (context, data) => route.onExit?.(context, data)
        }
    }]));
    return {
        fsm: createFSM({
            initial: initialMatch?.route.name || routePatterns[0].name,
            states,
            context: { ...(initialMatch?.params || {}), routes: routePatterns }
        }),
        routes: routePatterns
    };
};

/**
 * Render compiled HTML strings or component descriptors, and synchronize navigation.
 * The returned cleanup function also exposes render() for store-driven view refreshes.
 * Whole HTML template strings follow compose's compiled-template contract; component
 * props and slots retain their escape-by-default behavior.
 */
export const connectFSMtoDOM = (fsm, rootEl, routes, options = {}) => {
    if (!rootEl) throw new TypeError('[FSM Connector] Root element not found');
    const routePatterns = normalizeRoutes(routes);
    const routeMap = new Map(routePatterns.map(route => [route.name, route]));
    let renderVersion = 0;
    let disposed = false;
    let handlingHistory = false;

    const render = async (stateName = fsm.getState(), data = fsm.getContext()) => {
        const route = routeMap.get(stateName);
        if (!route || disposed) return;
        const version = ++renderVersion;
        const context = { ...(data || {}), ...fsm.getContext() };
        try {
            const content = typeof route.template === 'function' ? await route.template(context) : route.template;
            // Passing a compiled string directly preserves it. Strings nested in a
            // descriptor array are not component descriptors and must not be promoted.
            const input = typeof content === 'string' || Array.isArray(content) ? content : [content];
            const output = await compose(input);
            if (disposed || version !== renderVersion) return;
            options.onBeforeRender?.({ stateName, data: context });
            rootEl.innerHTML = output;
            options.onRender?.({ stateName, data: context });
        } catch (error) {
            if (!disposed && version === renderVersion) console.error(`[FSM Connector] Render failed for ${stateName}:`, error);
        }
    };

    const updateURL = (stateName, data = {}) => {
        const route = routeMap.get(stateName);
        if (!route) return;
        let missingParam = false;
        const targetPath = route.url.replace(/:([A-Za-z_][\w]*)/g, (_, name) => {
            if (data[name] == null) { missingParam = true; return `:${name}`; }
            return encodeURIComponent(String(data[name]));
        });
        if (missingParam || targetPath.includes('*')) return;
        const targetURL = new URL(targetPath, window.location.href);
        if (targetURL.origin !== window.location.origin || window.location.href === targetURL.href) return;
        // Route functions in context are not structured-cloneable. History matching
        // uses the URL, so only retain cloneable transition data as supplementary state.
        let stateData;
        try { stateData = structuredClone(Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'routes'))); }
        catch { stateData = {}; }
        window.history.pushState({ fsmState: stateName, data: stateData }, '', targetURL.href);
    };

    const collectFsmData = (element) => {
        const data = {};
        if (element.dataset.fsmData) {
            try {
                const parsed = JSON.parse(element.dataset.fsmData);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) Object.assign(data, parsed);
            } catch { console.warn('[FSM Connector] Invalid data-fsm-data JSON'); }
        }
        for (const [key, value] of Object.entries(element.dataset)) {
            if (key.startsWith('param') && key.length > 5) {
                const name = key.slice(5);
                data[name.charAt(0).toLowerCase() + name.slice(1)] = value;
            } else if (key === 'param') data.param = value;
        }
        return data;
    };

    const clickHandler = (event) => {
        const target = event.target.closest?.('[data-fsm-event]');
        if (!target || !rootEl.contains(target) || event.defaultPrevented || event.button !== 0 ||
            event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
            target.hasAttribute('download') || (target.target && target.target !== '_self')) return;
        const name = target.dataset.fsmEvent;
        if (!fsm.can(name)) return;
        event.preventDefault();
        fsm.send(name, collectFsmData(target));
    };
    rootEl.addEventListener('click', clickHandler);

    const unsubscribe = fsm.subscribe(transition => {
        // Entry hooks may normalize or supply parameters. The resulting context
        // drives both the view and URL, rather than the original event payload.
        const context = { ...(transition.data || {}), ...fsm.getContext() };
        if (!handlingHistory) updateURL(transition.to, context);
        void render(transition.to, context);
    });

    const initialRoute = routeMap.get(fsm.getState());
    const initialContext = fsm.getContext();
    try {
        const contextUpdate = initialRoute?.onEnter?.(initialContext, initialContext);
        if (contextUpdate) fsm.updateContext(contextUpdate);
    } catch (error) { console.error('[FSM Connector] Initial onEnter failed:', error); }
    // Attaching to a page must not rewrite its existing URL or add a history entry.
    void render();

    const handlePopState = () => {
        const match = matchRoute(routePatterns, window.location.pathname);
        if (!match) return;
        handlingHistory = true;
        try {
            const name = `GOTO_${match.route.name.toUpperCase()}`;
            if (fsm.can(name)) fsm.send(name, match.params);
            else void render(match.route.name, match.params);
        } finally { handlingHistory = false; }
    };
    window.addEventListener('popstate', handlePopState);

    const cleanup = () => {
        disposed = true;
        renderVersion++;
        unsubscribe();
        rootEl.removeEventListener('click', clickHandler);
        window.removeEventListener('popstate', handlePopState);
    };
    cleanup.render = () => render();
    return cleanup;
};
