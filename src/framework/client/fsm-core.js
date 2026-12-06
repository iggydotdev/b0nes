/**
 * b0nes FSM (Finite State Machine) Core
 * Functional approach using closures for state management with zero dependencies.
 */

/**
 * Creates a finite state machine
 * @param {Object} config - FSM configuration
 * @param {string} config.initial - Initial state name
 * @param {Object} config.states - State definitions
 * @param {Object} [config.context={}] - Initial context data
 * @returns {Object} FSM instance with methods
 */
export const createFSM = ({ initial, states, context = {} }) => {
    if (!initial || !states || !states[initial]) {
        throw new Error('[FSM] Invalid configuration: initial state must exist in states');
    }

    let currentState = initial;
    let currentContext = { ...context };
    const listeners = new Set();
    const history = [];
    const maxHistory = 50;

    const getState = () => currentState;
    const getContext = () => ({ ...currentContext });
    const getHistory = () => [...history];
    const is = (stateName) => currentState === stateName;

    const can = (event) => {
        const stateConfig = states[currentState];
        return stateConfig?.on?.[event] !== undefined;
    };

    const subscribe = (listener) => {
        if (typeof listener !== 'function') {
            throw new Error('[FSM] Listener must be a function');
        }
        listeners.add(listener);
        return () => listeners.delete(listener);
    };

    const notify = (transition) => {
        listeners.forEach(listener => {
            try {
                listener(transition);
            } catch (error) {
                console.error('[FSM] Listener error:', error);
            }
        });
    };

    const executeActions = (actions, eventData) => {
        if (!actions) return;
        if (actions.onEntry && typeof actions.onEntry === 'function') {
            try {
                const result = actions.onEntry(currentContext, eventData);
                if (result !== undefined) {
                    currentContext = { ...currentContext, ...result };
                }
            } catch (error) {
                console.error('[FSM] onEntry error:', error);
            }
        }
    };

    const send = (event, data) => {
        const stateConfig = states[currentState];
        const nextState = stateConfig?.on?.[event];

        if (!nextState) {
            console.warn(`[FSM] No transition for event "${event}" in state "${currentState}"`);
            return {
                success: false,
                from: currentState,
                to: currentState,
                event,
                data
            };
        }

        let targetState = nextState;
        if (typeof nextState === 'function') {
            targetState = nextState(currentContext, data);
            if (!states[targetState]) {
                console.error(`[FSM] Invalid target state: "${targetState}"`);
                return { success: false, from: currentState, to: currentState, event, data };
            }
        }

        if (stateConfig.actions?.onExit) {
            try {
                const result = stateConfig.actions.onExit(currentContext, data);
                if (result !== undefined) {
                    currentContext = { ...currentContext, ...result };
                }
            } catch (error) {
                console.error('[FSM] onExit error:', error);
            }
        }

        const transition = {
            success: true,
            from: currentState,
            to: targetState,
            event,
            data,
            timestamp: Date.now()
        };

        currentState = targetState;
        const nextStateConfig = states[targetState];
        executeActions(nextStateConfig.actions, data);

        history.push(transition);
        if (history.length > maxHistory) {
            history.shift();
        }

        notify(transition);
        return transition;
    };

    const reset = (newContext) => {
        const previousState = currentState;
        currentState = initial;
        currentContext = newContext ? { ...newContext } : { ...context };
        history.length = 0;

        notify({
            success: true,
            from: previousState,
            to: initial,
            event: 'RESET',
            timestamp: Date.now()
        });
    };

    const updateContext = (updater) => {
        if (typeof updater === 'function') {
            currentContext = { ...currentContext, ...updater(currentContext) };
        } else {
            currentContext = { ...currentContext, ...updater };
        }
    };

    const getAvailableEvents = () => {
        const stateConfig = states[currentState];
        return Object.keys(stateConfig?.on || {});
    };

    const toMermaid = () => {
        let diagram = 'stateDiagram-v2\n';
        diagram += `    [*] --> ${initial}\n`;

        Object.entries(states).forEach(([stateName, stateConfig]) => {
            if (stateConfig.on) {
                Object.entries(stateConfig.on).forEach(([event, target]) => {
                    const targetState = typeof target === 'function' ? 'conditional' : target;
                    diagram += `    ${stateName} --> ${targetState}: ${event}\n`;
                });
            }
        });

        return diagram;
    };

    return {
        getState,
        getContext,
        getHistory,
        is,
        can,
        getAvailableEvents,
        send,
        reset,
        updateContext,
        subscribe,
        toMermaid
    };
};

/**
 * Compose multiple FSMs
 * @param {Object} machines - Named FSM instances
 * @returns {Object} Composed FSM
 */
export const composeFSM = (machines) => {
    const getAllStates = () => {
        const result = {};
        Object.entries(machines).forEach(([name, fsm]) => {
            result[name] = fsm.getState();
        });
        return result;
    };

    const getAllContexts = () => {
        const result = {};
        Object.entries(machines).forEach(([name, fsm]) => {
            result[name] = fsm.getContext();
        });
        return result;
    };

    const subscribe = (listener) => {
        if (typeof listener !== 'function') throw new TypeError('[ComposedFSM] Listener must be a function');
        const subscriptions = [];
        Object.entries(machines).forEach(([name, fsm]) => {
            const unsub = fsm.subscribe((transition) => {
                listener({ machine: name, ...transition });
            });
            subscriptions.push(unsub);
        });

        return () => {
            subscriptions.forEach(unsub => unsub());
            subscriptions.length = 0;
        };
    };

    const send = (machineName, event, data) => {
        const fsm = machines[machineName];
        if (!fsm) {
            console.error(`[ComposedFSM] Machine "${machineName}" not found`);
            return { success: false };
        }
        return fsm.send(event, data);
    };

    const broadcast = (event, data) => {
        const results = {};
        Object.entries(machines).forEach(([name, fsm]) => {
            if (fsm.can(event)) {
                results[name] = fsm.send(event, data);
            }
        });
        return results;
    };

    return {
        getAllStates,
        getAllContexts,
        subscribe,
        send,
        broadcast,
        machines
    };
};

