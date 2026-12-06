import {afterEach, describe, expect, it} from "@jest/globals";
import {
    ADAPTIVE_RANGES_STORAGE_KEY,
    EngineState,
    IDLE_RPM_BY_COOLANT,
    engineState,
    gaugeExpectations,
    interpolateBand,
    isInRanges,
    readAdaptivePreference,
    resolveExpectation,
    saveAdaptivePreference,
    setAdaptiveRanges,
} from "./gauge-expectations.js";
import {getGaugeCondition} from "./dashboard.js";

// frames shaped like a MEMS 1.6 cold start: values taken from a real log
function frame(overrides = {}) {
    return {
        _80x01_EngineRPM: 900,
        _80x03_CoolantTemp: 85,
        _80x05_IntakeAirTemp: 30,
        _80x07_ManifoldAbsolutePressure: 35,
        _80x08_BatteryVoltage: 13.6,
        _80x09_ThrottlePotSensor: 0.6,
        _80x12_IACPosition: 45,
        _80x16_IgnitionAdvance: 20,
        _80x17_CoilTime: 2.9,
        _7Dx04_AirFuelRatio: 14.5,
        _7Dx06_LambdaVoltage: 780,
        _7Dx0A_ClosedLoop: true,
        _7Dx0B_LongTermFuelTrim: 0,
        _7Dx0C_ShortTermFuelTrim: -5,
        ...overrides,
    };
}

const coldIdle = frame({
    _80x01_EngineRPM: 1410,
    _80x03_CoolantTemp: 10,
    _80x07_ManifoldAbsolutePressure: 36,
    _80x09_ThrottlePotSensor: 0.76,
    _80x12_IACPosition: 113,
    _80x16_IgnitionAdvance: 19,
    _7Dx04_AirFuelRatio: 13.8,
    _7Dx06_LambdaVoltage: 435,
    _7Dx0A_ClosedLoop: false,
    _7Dx0C_ShortTermFuelTrim: 0,
});
const warmIdle = frame();
const overrun = frame({_80x01_EngineRPM: 2100, _80x07_ManifoldAbsolutePressure: 20, _80x16_IgnitionAdvance: 28});
const engineOff = frame({
    _80x01_EngineRPM: 0,
    _80x07_ManifoldAbsolutePressure: 103,
    _80x08_BatteryVoltage: 13.2,
    _80x12_IACPosition: 40,
    _80x17_CoilTime: 5.38,
    _7Dx06_LambdaVoltage: 0,
    _7Dx0A_ClosedLoop: false,
});

const expected = (id, df) => gaugeExpectations[id](df);
const accepts = (id, df, value) => {
    const {ranges} = expected(id, df);
    return ranges !== null && isInRanges(ranges, value);
};

afterEach(() => setAdaptiveRanges(true));

describe("engine state", () => {
    it("classifies the engine's condition from the frame", () => {
        expect(engineState(engineOff)).toBe(EngineState.Off);
        expect(engineState(frame({_80x01_EngineRPM: 290}))).toBe(EngineState.Starting);
        expect(engineState(coldIdle)).toBe(EngineState.Idle);
        expect(engineState(warmIdle)).toBe(EngineState.Idle);
        expect(engineState(overrun)).toBe(EngineState.Overrun);
        expect(engineState(frame({_80x01_EngineRPM: 2500, _80x09_ThrottlePotSensor: 1.4}))).toBe(EngineState.ThrottleOpen);
    });
});

describe("band interpolation", () => {
    it("returns the table points exactly", () => {
        expect(interpolateBand(IDLE_RPM_BY_COOLANT, 45)).toEqual({min: 1050, max: 1300});
    });

    it("interpolates between points", () => {
        expect(interpolateBand([{at: 0, min: 100, max: 200}, {at: 10, min: 0, max: 100}], 5)).toEqual({min: 50, max: 150});
    });

    it("clamps beyond the ends of the table", () => {
        expect(interpolateBand(IDLE_RPM_BY_COOLANT, -20)).toEqual({min: 1250, max: 1550});
        expect(interpolateBand(IDLE_RPM_BY_COOLANT, 110)).toEqual({min: 780, max: 1150});
    });

    it("has no band without a coolant reading", () => {
        expect(interpolateBand(IDLE_RPM_BY_COOLANT, NaN)).toBeUndefined();
    });
});

describe("idle speed follows coolant temperature", () => {
    it("expects a raised idle while cold", () => {
        expect(accepts("engine-rpm", coldIdle, 1410)).toBe(true);
        expect(accepts("engine-rpm", coldIdle, 900)).toBe(false);
        expect(expected("engine-rpm", coldIdle).label).toBe("idle at 10 °C");
    });

    it("expects a normal idle when warm", () => {
        expect(accepts("engine-rpm", warmIdle, 900)).toBe(true);
        expect(accepts("engine-rpm", warmIdle, 1410)).toBe(false);
    });

    it("falls steadily as the engine warms", () => {
        const mins = [0, 20, 40, 60, 80].map((coolant) =>
            expected("engine-rpm", frame({_80x03_CoolantTemp: coolant})).ranges[0].min);
        expect([...mins].sort((a, b) => b - a)).toEqual(mins);
    });

    it("has no idle expectation off idle or with the engine off", () => {
        expect(expected("engine-rpm", overrun)).toEqual({label: "overrun", ranges: null});
        expect(expected("engine-rpm", engineOff)).toEqual({label: "engine off", ranges: null});
    });
});

describe("other adaptive gauges", () => {
    it("expects the IAC valve further open while cold", () => {
        expect(accepts("iac", coldIdle, 113)).toBe(true);
        expect(accepts("iac", warmIdle, 113)).toBe(false);
    });

    it("keeps the fixed warm idle IAC range once warm", () => {
        expect(expected("iac", warmIdle).ranges).toEqual([{min: 30, max: 55}]);
        expect(expected("iac", frame({_80x03_CoolantTemp: 80})).ranges).toEqual([{min: 30, max: 55}]);
    });

    it("expects atmospheric MAP with the engine off and low MAP on overrun", () => {
        expect(accepts("map", engineOff, 103)).toBe(true);
        expect(accepts("map", overrun, 20)).toBe(true);
        expect(accepts("map", warmIdle, 35)).toBe(true);
        expect(accepts("map", warmIdle, 60)).toBe(false);
    });

    it("expects a resting battery voltage with the engine off and charging when running", () => {
        expect(accepts("battery", engineOff, 12.6)).toBe(true);
        expect(accepts("battery", warmIdle, 12.6)).toBe(false);
        expect(accepts("battery", warmIdle, 13.6)).toBe(true);
    });

    it("expects warm-up enrichment in open loop", () => {
        expect(accepts("air-fuel-ratio", coldIdle, 12)).toBe(true);
        expect(accepts("air-fuel-ratio", warmIdle, 12)).toBe(false);
        expect(expected("lambda", coldIdle).ranges).toBeNull();
    });

    it("treats a cold engine as warming up, but never an overheating one", () => {
        expect(accepts("coolant", coldIdle, 10)).toBe(true);
        expect(accepts("coolant", warmIdle, 100)).toBe(false);
    });

    it("expects more ignition advance off idle", () => {
        expect(accepts("ignition-advance", warmIdle, 20)).toBe(true);
        expect(accepts("ignition-advance", overrun, 28)).toBe(true);
        expect(accepts("ignition-advance", warmIdle, 28)).toBe(false);
    });
});

describe("turning adaptive ranges off", () => {
    const rpmGauge = {id: "engine-rpm", ranges: [{min: 800, max: 1250}]};

    it("uses the fixed ranges", () => {
        expect(resolveExpectation(rpmGauge, coldIdle, false)).toEqual({label: undefined, ranges: [{min: 800, max: 1250}]});
        expect(resolveExpectation(rpmGauge, coldIdle, true).ranges).not.toEqual([{min: 800, max: 1250}]);
    });

    it("uses the fixed ranges for gauges without an adaptive rule either way", () => {
        const gauge = {id: "coil-time", ranges: [{min: 0, max: 6}]};
        expect(resolveExpectation(gauge, coldIdle, true)).toEqual({label: undefined, ranges: [{min: 0, max: 6}]});
    });

    it("is remembered, defaulting to on", () => {
        const values = new Map();
        const storage = {getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
        expect(readAdaptivePreference(storage)).toBe(true);
        saveAdaptivePreference(storage, false);
        expect(values.get(ADAPTIVE_RANGES_STORAGE_KEY)).toBe("off");
        expect(readAdaptivePreference(storage)).toBe(false);
        expect(readAdaptivePreference({getItem: () => { throw new Error("unavailable"); }})).toBe(true);
    });
});

describe("replay condition", () => {
    it("does not warn about a healthy cold idle with adaptive ranges", () => {
        expect(getGaugeCondition(coldIdle)).toBe("normal");
    });

    it("warns about a cold idle with the fixed ranges, as before", () => {
        setAdaptiveRanges(false);
        expect(getGaugeCondition(coldIdle)).toBe("warning");
    });

    it("does not warn about a stopped engine", () => {
        expect(getGaugeCondition(engineOff)).toBe("normal");
    });

    it("still warns about a high warm idle", () => {
        expect(getGaugeCondition({...warmIdle, _80x01_EngineRPM: 1500})).toBe("warning");
    });
});
