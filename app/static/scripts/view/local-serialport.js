import {ecu} from "./init.js";
import {connectToSerialPort} from "./controls.js"
import * as Identifier from "./identifiers.js";
import * as View from "./view.js";

var selectedSerialPort = ""
//
// called when the Connect button is clicked on the Serial Port Dialog
//
export function connectLocalSerialPort() {
    if (selectedSerialPort !== "") {
        connectToSerialPort(selectedSerialPort);
    }
}

export async function showSelectSerialPortDialog() {
    let availablePorts;

    try {
        availablePorts = await getAvailableSerialPorts();
    } catch (error) {
        console.error(`unable to list serial ports ${error}`);
        View.showToast(`Unable to list serial ports: ${error}`);
        return;
    }

    if (availablePorts.length === 0) {
        View.showToast("No serial ports found. Check the diagnostic cable is connected.");
        return;
    }

    // start without a selection so an earlier choice cannot be connected by mistake
    selectedSerialPort = "";

    const portList = document.getElementById(Identifier.selectPortModalList);
    portList.replaceChildren(...availablePorts.map(createPortItem));

    const modal = new bootstrap.Modal(document.getElementById(Identifier.selectPortModalId));
    modal.show();
}

// port names come from the operating system, so they are added as text rather than markup
function createPortItem(port) {
    const item = document.createElement("a");
    item.className = "list-group-item list-group-item-action";
    item.setAttribute("role", "tab");
    item.setAttribute("href", "#");
    item.dataset.bsToggle = "list";
    item.dataset.port = port;
    item.textContent = port;
    item.addEventListener("click", (event) => {
        event.preventDefault();
        selectedSerialPort = port;
    });

    return item;
}

async function getAvailableSerialPorts() {
    const ports = await ecu._serial.getAvailablePorts();
    return ports.Ports;
}
