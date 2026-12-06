import * as Constant from "../analysis/analysis-constants.js";

//
// Expected gauge ranges that adapt to the engine's condition.
//
// Each adaptive gauge resolves an expectation from the current dataframe:
//   {label, ranges: [{min, max}]}  the value is expected inside one of the ranges
//   {label, ranges: null}          there is no meaningful expectation in this condition (e.g. RPM with the engine off)
//
// The idle tables below were derived from a MEMS 1.6 cold-start log (coolant 5 → 89 °C over 17 minutes):
// each band is roughly the median idle reading at that temperature with a margin either side.
// Adjust the points here as more logs and ECU variants are checked.
//

export const ADAPTIVE_RANGES_STORAGE_KEY = "memssuite-adaptive-gauge-ranges";
export const GAUGE_RANGES_CHANGE_EVENT = "gaugerangeschange";

// adaptive ranges are on unless the user turns them off
let adaptiveRanges = true;

export function isAdaptiveRanges() {
    return adaptiveRanges;
}

export function setAdaptiveRanges(enabled) {
    adaptiveRanges = enabled !== false;
}

export function readAdaptivePreference(storage) {
    try {
        return storage.getItem(ADAPTIVE_RANGES_STORAGE_KEY) !== "off";
    } catch {
        return true;
    }
}

export function saveAdaptivePreference(storage, enabled) {
    try {
        storage.setItem(ADAPTIVE_RANGES_STORAGE_KEY, enabled ? "on" : "off");
    } catch {
        // storage can be unavailable (private mode); the setting still applies for this session
    }
}

// below this the engine is cranking or stalling, not running steadily
export const STARTING_MAX_RPM = 400;
// with the throttle closed, a manifold pressure below this means the engine is being driven by the car (overrun), not idling
export const OVERRUN_MAX_MAP_KPA = 28;

export const EngineState = Object.freeze({
    Off: "off",
    Starting: "starting",
    Idle: "idle",
    Overrun: "overrun",
    ThrottleOpen: "throttle-open",
});

// idle speed (RPM) by coolant temperature: cold-start enrichment raises the idle, which falls as the engine warms
export const IDLE_RPM_BY_COOLANT = [
    {at: 0, min: 1250, max: 1550},
    {at: 15, min: 1250, max: 1550},
    {at: 30, min: 1100, max: 1450},
    {at: 45, min: 1050, max: 1300},
    {at: 60, min: 950, max: 1250},
    {at: 75, min: 800, max: 1150},
    {at: 85, min: 780, max: 1150},
];

// IAC stepper position at idle by coolant temperature: the valve is held further open while the engine is cold.
// From operating temperature it is the same warm idle range the analysis uses for the IAC fault.
export const IDLE_IAC_BY_COOLANT = [
    {at: 0, min: 105, max: 128},
    {at: 20, min: 95, max: 115},
    {at: 40, min: 78, max: 98},
    {at: 60, min: 60, max: 82},
    {at: 70, min: 45, max: 68},
    {at: Constant.ECU_ENGINE_OPERATING_TEMPERATURE, min: Constant.MIN_IAC_STEPS, max: Constant.MAX_IAC_STEPS},
];

export function engineState(df) {
    const rpm = df._80x01_EngineRPM;
    if (!(rpm > 0)) {
        return EngineState.Off;
    }
    if (rpm < STARTING_MAX_RPM) {
        return EngineState.Starting;
    }
    if (df._80x09_ThrottlePotSensor > Constant.DEFAULT_IDLE_THROTTLE_POT_VOLTAGE) {
        return EngineState.ThrottleOpen;
    }
    if (df._80x07_ManifoldAbsolutePressure < OVERRUN_MAX_MAP_KPA) {
        return EngineState.Overrun;
    }
    return EngineState.Idle;
}

// linear interpolation between table points, clamped to the first and last point
export function interpolateBand(points, x) {
    if (!Number.isFinite(x)) {
        return undefined;
    }
    if (x <= points[0].at) {
        return {min: points[0].min, max: points[0].max};
    }
    const last = points[points.length - 1];
    if (x >= last.at) {
        return {min: last.min, max: last.max};
    }
    const upper = points.findIndex((point) => point.at >= x);
    const a = points[upper - 1];
    const b = points[upper];
    const t = (x - a.at) / (b.at - a.at);
    return {min: a.min + (b.min - a.min) * t, max: a.max + (b.max - a.max) * t};
}

function rounded(band, step) {
    return {min: Math.round(band.min / step) * step, max: Math.round(band.max / step) * step};
}

function coolantLabel(df) {
    const coolant = df._80x03_CoolantTemp;
    return Number.isFinite(coolant) ? `idle at ${Math.round(coolant)} °C` : "idle";
}

const NOT_RUNNING = {
    [EngineState.Off]: {label: "engine off", ranges: null},
    [EngineState.Starting]: {label: "starting", ranges: null},
};

function idleBand(points, step) {
    return (df) => {
        const state = engineState(df);
        if (NOT_RUNNING[state]) {
            return NOT_RUNNING[state];
        }
        if (state === EngineState.Overrun) {
            return {label: "overrun", ranges: null};
        }
        if (state === EngineState.ThrottleOpen) {
            return {label: "throttle open", ranges: null};
        }
        const band = interpolateBand(points, df._80x03_CoolantTemp);
        return band === undefined
            ? {label: "idle", ranges: null}
            : {label: coolantLabel(df), ranges: [rounded(band, step)]};
    };
}

// keyed by gauge id
export const gaugeExpectations = {
    "engine-rpm": idleBand(IDLE_RPM_BY_COOLANT, 10),

    "iac": idleBand(IDLE_IAC_BY_COOLANT, 1),

    "map": (df) => {
        const state = engineState(df);
        switch (state) {
            case EngineState.Off:
                // atmospheric pressure; varies with weather and altitude
                return {label: "engine off", ranges: [{min: 90, max: 106}]};
            case EngineState.Starting:
                return NOT_RUNNING[state];
            case EngineState.Overrun:
                return {label: "overrun", ranges: [{min: 12, max: 30}]};
            case EngineState.ThrottleOpen:
                return {label: "throttle open", ranges: null};
            default:
                return {label: "idle", ranges: [{min: 30, max: 45}]};
        }
    },

    "battery": (df) => {
        const state = engineState(df);
        if (state === EngineState.Off) {
            // resting voltage; just after the engine stops a surface charge can read slightly higher
            return {label: "engine off", ranges: [{min: 12.4, max: 13.4}]};
        }
        if (state === EngineState.Starting) {
            return NOT_RUNNING[state];
        }
        return {label: "charging", ranges: [{min: Constant.MIN_BATTERY_CHARGING_VOLTAGE, max: 14.7}]};
    },

    "coolant": (df) => {
        const state = engineState(df);
        if (NOT_RUNNING[state]) {
            return NOT_RUNNING[state];
        }
        // still warming up is expected; above the operating range never is
        return df._80x03_CoolantTemp < Constant.MIN_ENGINE_OPERATING_TEMPERATURE
            ? {label: "warming up", ranges: [{min: -40, max: 95}]}
            : {label: "at operating temperature", ranges: [{min: 80, max: 95}]};
    },

    "lambda": (df) => {
        const state = engineState(df);
        if (NOT_RUNNING[state]) {
            return NOT_RUNNING[state];
        }
        // in open loop the ECU ignores the sensor, which reads a fixed bias voltage until it is hot
        return df._7Dx0A_ClosedLoop === true
            ? {label: "closed loop", ranges: [{min: Constant.MIN_LAMBDA_VOLTAGE, max: Constant.MAX_LAMBDA_VOLTAGE}]}
            : {label: "open loop", ranges: null};
    },

    "air-fuel-ratio": (df) => {
        const state = engineState(df);
        if (NOT_RUNNING[state]) {
            return NOT_RUNNING[state];
        }
        // open loop while cold: the ECU enriches the mixture
        return df._7Dx0A_ClosedLoop === true
            ? {label: "closed loop", ranges: [{min: 13.5, max: 16.5}]}
            : {label: "open loop (warm-up enrichment)", ranges: [{min: 11.5, max: 14.8}]};
    },

    "ignition-advance": (df) => {
        const state = engineState(df);
        if (NOT_RUNNING[state]) {
            return NOT_RUNNING[state];
        }
        return state === EngineState.Idle
            ? {label: "idle", ranges: [{min: 15, max: 22}]}
            : {label: state === EngineState.Overrun ? "overrun" : "throttle open", ranges: [{min: 10, max: 32}]};
    },

    "short-term-fuel-trim": runningOnly({min: -10, max: 10}),
    "long-term-fuel-trim": runningOnly({min: -10, max: 10}),
};

function runningOnly(range) {
    return (df) => {
        const state = engineState(df);
        return NOT_RUNNING[state] || {label: "running", ranges: [range]};
    };
}

// the expectation for a gauge definition: adaptive if enabled and the gauge has one, otherwise its fixed ranges
export function resolveExpectation(definition, df, adaptive = adaptiveRanges) {
    const expectation = adaptive ? gaugeExpectations[definition.id] : undefined;
    if (expectation !== undefined) {
        return expectation(df);
    }
    return {label: undefined, ranges: definition.ranges};
}

export function isInRanges(ranges, value) {
    return ranges.some((range) => value >= range.min && value <= range.max);
}
