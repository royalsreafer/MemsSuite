import {beforeEach, describe, expect, it, jest} from "@jest/globals";
import {ECUReader, ECUResponse} from "./mems-ecureader.js";
import {EventQueue, EventTopic} from "./mems-queue.js";
import * as Command from "./mems-1x/mems-commands.js";

var q = new EventQueue();
var e = new ECUReader(q);
var receivedData = new ECUResponse(Command.MEMS_Dataframe7d, 0);

beforeEach(() => {
    q = new EventQueue();
    q.subscribe(EventTopic.Dataframe, messageReceived);

    e = new ECUReader(q);
    e.setDataframeInterval(500);
})

describe('pause command queue', () => {
    it('should pause sending commands', () => {
        e.paused = true;
        expect(e.isPaused).toBe(true);
    })
})

describe('dataframe request interval', () => {
    it('rejects an interval faster than the serial rate and reports the requested value', () => {
        const error = jest.spyOn(console, "error").mockImplementation(() => {});
        const interval = e.getDataframeInterval();

        e.setDataframeInterval(100);

        expect(e.getDataframeInterval()).toBe(interval);
        expect(error).toHaveBeenCalledWith(expect.stringContaining("interval of 100ms"));
        error.mockRestore();
    })

    it('accepts an interval at or above the serial rate', () => {
        e.setDataframeInterval(500);

        expect(e.getDataframeInterval()).toBe(500);
    })
})

describe('command queue', () => {
    it('adds urgent commands to the front of the queue', () => {
        e.addCommandToSendQueue(Command.MEMS_Heartbeat);
        e.addCommandToSendQueue(Command.MEMS_ClearFaults, true);

        expect(e._commandQueue.map((command) => command.command)).toEqual([
            Command.MEMS_ClearFaults.command,
            Command.MEMS_Heartbeat.command,
        ]);
    })

    it('keeps only the newest copy of a repeated command when the backlog is cleared', () => {
        const first = new Command.ECUCommand(0, EventTopic.Dataframe, 0x80, 29);
        const second = new Command.ECUCommand(0, EventTopic.Dataframe, 0x80, 29);
        e.addCommandToSendQueue(first);
        e.addCommandToSendQueue(Command.MEMS_Heartbeat);
        e.addCommandToSendQueue(second);

        const backlog = e._clearBacklog();

        expect(backlog).toHaveLength(2);
        expect(backlog).toContain(second);
        expect(backlog).not.toContain(first);
    })
})

describe('sending commands', () => {
    class EchoReader extends ECUReader {
        constructor(queue, response) {
            super(queue);
            this.response = response;
        }

        async sendToECU() {
            return this.response;
        }
    }

    it('publishes a response that echoes the command', async () => {
        const reader = new EchoReader(q, [Command.MEMS_Dataframe80.command, 1, 2]);

        await reader._sendAndReceive(Command.MEMS_Dataframe80);

        expect(receivedData.response).toEqual([Command.MEMS_Dataframe80.command, 1, 2]);
        expect(reader.sent).toBe(1);
        expect(reader._waitingForResponse).toBe(false);
    })

    it('does not publish a response for a different command and still unlocks the queue', async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        const reader = new EchoReader(q, [Command.MEMS_Heartbeat.command, 0]);
        receivedData = undefined;

        await reader._sendAndReceive(Command.MEMS_Dataframe80);

        expect(receivedData).toBeUndefined();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("do not match"));
        expect(reader._waitingForResponse).toBe(false);
        warn.mockRestore();
    })

    it('unlocks the queue when sending fails', async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        const reader = new EchoReader(q);
        reader.sendToECU = async () => {
            throw new Error("serial failure");
        };

        await reader._sendAndReceive(Command.MEMS_Dataframe80);

        expect(reader._waitingForResponse).toBe(false);
        warn.mockRestore();
    })
})

/*
describe('send dataframe request commands at send rate', () => {
    it(`should send 2 commands at ${e.getDataframeInterval()} ms intervals`, async () => {
        let numberOfCommands = 2;
        // calculate how long is required to send n messages with the send rate, plus a margin for processing
        let timeToSend = numberOfCommands * e.getDataframeInterval();

        await e.connect();
        expect(e.isConnected).toBe(true);

        // start sending dataframe commands and sending commands from the command queue
        let startTime = Date.now();
        e.startDataframeLoop();

        await e._sleep(timeToSend + 10);

        // stop sending dataframe requests and sending command from the command queue
        e.stopDataframeLoop();

        expect(receivedData.command.id).greaterThanOrEqual(startTime + timeToSend);

        await e.disconnect();
        expect(e.isConnected).toBe(false);
    })
})
*/

function messageReceived(message) {
    console.log(`subscriber received ${JSON.stringify(message)}`);
    receivedData = message;
}
