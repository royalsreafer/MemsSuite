// Progressive enhancement for the MemsSuite website. Without this script the page
// still works: every screenshot is shown and the download links open the latest
// GitHub release.

const repo = "royalsreafer/MemsSuite";

// which release asset each download link points at
const assetPatterns = {
    "windows": /^memssuite-windows-.*\.zip$/i,
    "mac-arm": /_aarch64\.dmg$/i,
    "mac-intel": /_x64\.dmg$/i,
    "deb": /\.deb$/i,
    "appimage": /\.AppImage$/i,
};

const osNames = {windows: "Windows", mac: "macOS", linux: "Linux"};

// the desktop build that suits this device, or null when there is none (phones,
// tablets, ARM Linux) or it can't be told
function detectOs() {
    const userAgent = navigator.userAgent.toLowerCase();
    const platform = (navigator.userAgentData?.platform || navigator.platform || userAgent).toLowerCase();
    if (/android|iphone|ipad/.test(userAgent)) {
        return null;
    }
    if (platform.includes("win")) {
        return "windows";
    }
    if (platform.includes("mac")) {
        // an iPad reports itself as a Mac; no Mac has a touch screen
        return navigator.maxTouchPoints > 1 ? null : "mac";
    }
    if (platform.includes("linux")) {
        // the Linux packages are x86-64 only; navigator.platform keeps the architecture, e.g. "Linux aarch64"
        const architecture = `${navigator.platform || ""} ${userAgent}`.toLowerCase();
        return /aarch64|arm/.test(architecture) ? null : "linux";
    }
    return null;
}

function formatSize(bytes) {
    return `${Math.round(bytes / 1024 / 1024)} MB`;
}

function setupTour() {
    const tour = document.querySelector("[data-tour]");
    if (!tour) {
        return;
    }
    const tabList = tour.querySelector("[role=tablist]");
    const tabs = [...tabList.querySelectorAll("[role=tab]")];

    function select(tab, focus) {
        for (const other of tabs) {
            const selected = other === tab;
            other.setAttribute("aria-selected", String(selected));
            other.tabIndex = selected ? 0 : -1;
            document.getElementById(other.getAttribute("aria-controls")).hidden = !selected;
        }
        if (focus) {
            tab.focus();
        }
    }

    for (const [index, tab] of tabs.entries()) {
        tab.addEventListener("click", () => select(tab, false));
        tab.addEventListener("keydown", (event) => {
            const moves = {ArrowRight: 1, ArrowLeft: -1, Home: -index, End: tabs.length - 1 - index};
            if (event.key in moves) {
                event.preventDefault();
                select(tabs[(index + moves[event.key] + tabs.length) % tabs.length], true);
            }
        });
    }
    tabList.hidden = false;
    select(tabs[0], false);
}

function setupSerialWarning() {
    if (!("serial" in navigator)) {
        document.getElementById("serial-warning").hidden = false;
    }
}

function highlightOs(os) {
    if (!os) {
        return;
    }
    document.querySelector(`.downloads li[data-os="${os}"]`)?.classList.add("is-yours");
    const heroDownload = document.getElementById("hero-download");
    heroDownload.textContent = `Download for ${osNames[os]}`;
}

async function loadLatestRelease() {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: {Accept: "application/vnd.github+json"},
    });
    if (!response.ok) {
        throw new Error(`GitHub API responded ${response.status}`);
    }
    const release = await response.json();

    const version = String(release.tag_name || "");
    if (version) {
        document.getElementById("release-version").textContent = version;
        const published = release.published_at ? new Date(release.published_at) : null;
        const date = published && !Number.isNaN(published.valueOf())
            ? ` · ${published.toLocaleDateString(undefined, {day: "numeric", month: "long", year: "numeric"})}`
            : "";
        document.getElementById("hero-version").textContent = `Latest: ${version}${date}`;
    }

    for (const link of document.querySelectorAll("a[data-asset]")) {
        const pattern = assetPatterns[link.dataset.asset];
        const asset = (release.assets || []).find((candidate) => pattern.test(String(candidate.name)));
        if (!asset || !String(asset.browser_download_url).startsWith(`https://github.com/${repo}/releases/download/`)) {
            continue;
        }
        link.href = asset.browser_download_url;
        if (asset.size) {
            const size = document.createElement("span");
            size.className = "size";
            size.textContent = formatSize(asset.size);
            link.append(" ", size);
        }
    }
}

setupTour();
setupSerialWarning();
highlightOs(detectOs());
// leave the links pointing at the releases page if GitHub can't be reached
loadLatestRelease().catch((error) => console.warn("Could not load the latest release:", error));
