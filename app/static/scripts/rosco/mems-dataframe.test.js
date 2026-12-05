import {describe, it, expect} from "@jest/globals";
import {Dataframe, Dataframe7d, Dataframe80} from "./mems-dataframe";

describe('MEMS Dataframes', () => {
    it('should create a dataframe', () => {
        let df = new Dataframe();
        expect(df.CoolantTempSensorFault).toBe(false);
        expect(df._7Dx0A_ClosedLoop).toBe(false);
    })

    it('should update a dataframe', () => {
        let df = new Dataframe();
        let df80 = new Dataframe80();
        df80.CoolantTempSensorFault = true;

        df.update(df80);
        expect(df.CoolantTempSensorFault).toBe(true);
    })

    it('should merge a dataframe', () => {
        let df = new Dataframe();
        let df80 = new Dataframe80();
        let df7d = new Dataframe7d();

        df80.CoolantTempSensorFault = true;
        df7d._7Dx0A_ClosedLoop = true;

        df.merge(df80, df7d);

        expect(df.CoolantTempSensorFault).toBe(true);
        expect(df._7Dx0A_ClosedLoop).toBe(true);
    })
})

// a 0x80 response: the echoed command, then the frame size and data bytes, indexed by frame offset
function response80(bytesAtOffset = {}) {
    const frame = new Array(0x1c).fill(0);
    frame[0] = 0x1c;
    Object.entries(bytesAtOffset).forEach(([offset, value]) => {
        frame[Number(offset)] = value;
    });
    return {response: [0x80, ...frame]};
}

function decode80(bytesAtOffset) {
    const df80 = new Dataframe80();
    df80.updateValuesFromEcuResponse(response80(bytesAtOffset));
    return df80;
}

describe('0x80 dataframe decoding', () => {
    it('reads the idle switch from bit 4 of byte 0x0A', () => {
        expect(decode80({0x0a: 0x10})._80x0A_IdleSwitch).toBe(1);
        expect(decode80({0x0a: 0xff})._80x0A_IdleSwitch).toBe(1);
    })

    it('reports the idle switch off when bit 4 of byte 0x0A is clear', () => {
        expect(decode80({0x0a: 0x00})._80x0A_IdleSwitch).toBe(0);
        expect(decode80({0x0a: 0xef})._80x0A_IdleSwitch).toBe(0);
    })

    it('reads the idle speed deviation from bytes 0x13 and 0x14', () => {
        expect(decode80({0x13: 0x01, 0x14: 0x2c})._80x13_IdleSpeedDeviation).toBe(300);
    })

    it('does not mix the fault byte 0x0E into the idle speed deviation', () => {
        const df80 = decode80({0x0e: 0x82, 0x13: 0x00, 0x14: 0x05});

        expect(df80._80x13_IdleSpeedDeviation).toBe(5);
        expect(df80.FuelPumpCircuitFault).toBe(true);
        expect(df80.ThrottlePotCircuitFault).toBe(true);
    })

    it('keeps the neighbouring fields at their documented offsets', () => {
        const df80 = decode80({0x01: 0x03, 0x02: 0x20, 0x03: 0x87, 0x08: 0x8c, 0x12: 0x28});

        expect(df80._80x01_EngineRPM).toBe(800);
        expect(df80._80x03_CoolantTemp).toBe(80);
        expect(df80._80x08_BatteryVoltage).toBe(14);
        expect(df80._80x12_IACPosition).toBe(40);
    })
})
