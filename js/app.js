// ===== Konstanta =====
const STATUS_LABEL = { NORMAL: "Normal", DELAYED: "Tertunda", CANCELLED: "Dibatalkan" };

const HANDLING_LABEL = {
    MENUNGGU_PILIHAN: "Menunggu pilihan",
    RESCHEDULED: "Dijadwal ulang",
    KOMPENSASI: "Kompensasi",
    TIDAK_MEMILIH: "Tidak memilih",
};

const NAV = [
    { page: "dashboard", label: "Ringkasan", roles: ["ADMIN", "PENUMPANG"] },
    { page: "flights", label: "Penerbangan", roles: ["ADMIN", "PENUMPANG"] },
    { page: "tickets", label: "Tiket Saya", roles: ["PENUMPANG"] },
    { page: "monitor", label: "Pantau Penanganan", roles: ["ADMIN"] },
];

// Halaman yang bisa diakses beserta role-nya
const PAGE_ROLES = {
    dashboard: ["ADMIN", "PENUMPANG"],
    flights: ["ADMIN", "PENUMPANG"],
    tickets: ["PENUMPANG"],
    options: ["PENUMPANG"],
    monitor: ["ADMIN"],
};

const content = document.getElementById("content");
const nav = document.getElementById("nav");
const userBox = document.getElementById("user-box");

// ===== Helper DOM (aman, tanpa innerHTML) =====
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === "class") node.className = value;
        else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children.flat()) {
        if (child === null || child === undefined || child === false) continue;
        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
}

function setContent(...nodes) {
    content.replaceChildren(...nodes);
}

function pageHeader(title, subtitle) {
    return el("div", {}, el("h1", {}, title), el("p", { class: "subtitle" }, subtitle || ""));
}

function rupiah(value) {
    return "Rp " + Number(value).toLocaleString("id-ID");
}

function statusBadge(flight) {
    let text = STATUS_LABEL[flight.status];
    if (flight.status === "DELAYED") text += ` (${flight.delayMinutes} menit)`;
    return el("span", { class: "badge " + flight.status.toLowerCase() }, text);
}

function statCard(label, value) {
    return el("div", { class: "stat" },
        el("span", { class: "stat-label" }, label),
        el("strong", { class: "stat-value" }, String(value)));
}

function flightTable(flights) {
    return el("table", {},
        el("thead", {}, el("tr", {},
            ["Kode", "Rute", "Berangkat", "Kursi tersisa", "Status"].map(h => el("th", {}, h)))),
        el("tbody", {}, flights.map(f => el("tr", {},
            el("td", {}, f.code),
            el("td", {}, f.route),
            el("td", {}, f.departure),
            el("td", {}, String(f.seatsLeft)),
            el("td", {}, statusBadge(f))))));
}

function ticketTable(tickets, { showPassenger = false, showAction = false } = {}) {
    const heads = ["Tiket"];
    if (showPassenger) heads.push("Penumpang");
    heads.push("Penerbangan", "Status penerbangan", "Penanganan");
    if (showAction) heads.push("");

    return el("table", {},
        el("thead", {}, el("tr", {}, heads.map(h => el("th", {}, h)))),
        el("tbody", {}, tickets.map(t => {
            const cells = [el("td", {}, t.id)];
            if (showPassenger) cells.push(el("td", {}, t.passengerName));
            cells.push(
                el("td", {}, `${t.flight.code} (${t.flight.route})`),
                el("td", {}, statusBadge(t.flight)),
                el("td", {}, HANDLING_LABEL[t.handling] + (t.escalated ? " (eskalasi)" : "")));
            if (showAction) {
                cells.push(el("td", {},
                    el("a", { href: `#options/${encodeURIComponent(t.id)}`, class: "link" }, "Lihat opsi")));
            }
            return el("tr", {}, cells);
        })));
}

// ===== Routing =====
function currentRoute() {
    const raw = location.hash.replace(/^#\/?/, "");
    const [page, ...rest] = raw.split("/");
    return {
        page: page || "dashboard",
        param: rest.length ? decodeURIComponent(rest.join("/")) : null,
    };
}

function navigate(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
}

function renderChrome(user) {
    nav.replaceChildren();
    userBox.replaceChildren();
    if (!user) return;

    NAV.filter(item => item.roles.includes(user.role)).forEach(item => {
        nav.append(el("a", { href: `#${item.page}`, "data-page": item.page }, item.label));
    });

    userBox.append(
        el("span", {}, user.name),
        el("button", { class: "btn", type: "button", onclick: logout }, "Keluar"));
}

function highlightNav(page) {
    nav.querySelectorAll("a").forEach(a => a.classList.toggle("active", a.dataset.page === page));
}

async function logout() {
    try {
        await Api.logout();
    } catch (_) {
        // sesi di server mungkin sudah tidak ada; tetap keluar di sisi klien
    }
    Session.clear();
    navigate("#login");
}

async function route() {
    const { page, param } = currentRoute();
    const user = Session.user;

    if (!user) {
        if (page !== "login") return navigate("#login");
        renderChrome(null);
        return renderLogin();
    }

    if (page === "login") return navigate("#dashboard");
    if (!PAGE_ROLES[page] || !PAGE_ROLES[page].includes(user.role)) return navigate("#dashboard");

    renderChrome(user);
    highlightNav(page);
    setContent(el("p", { class: "muted" }, "Memuat..."));

    try {
        switch (page) {
            case "dashboard": return await renderDashboard(user);
            case "flights": return await renderFlights();
            case "tickets": return await renderTickets();
            case "options": return await renderOptions(param);
            case "monitor": return await renderMonitor();
        }
    } catch (err) {
        if (err.status === 401) {
            Session.clear();
            renderChrome(null);
            return navigate("#login");
        }
        setContent(
            pageHeader("Terjadi kesalahan", ""),
            el("p", { class: "error" }, err.message));
    }
}

// ===== Halaman: Login =====
function renderLogin() {
    const username = el("input", { id: "username", name: "username", autocomplete: "username", required: true });
    const password = el("input", { id: "password", name: "password", type: "password", autocomplete: "current-password", required: true });
    const error = el("p", { class: "error", hidden: true });
    const submit = el("button", { class: "btn primary", type: "submit" }, "Masuk");

    const form = el("form", {
        onsubmit: async (e) => {
            e.preventDefault();
            submit.disabled = true;
            error.hidden = true;
            try {
                const data = await Api.login(username.value.trim(), password.value);
                Session.save(data);
                navigate("#dashboard");
            } catch (err) {
                error.textContent = err.message;
                error.hidden = false;
            } finally {
                submit.disabled = false;
            }
        },
    },
        el("label", { for: "username" }, "Username"), username,
        el("label", { for: "password" }, "Password"), password,
        error,
        el("div", { class: "actions" }, submit));

    setContent(el("div", { class: "login-wrap" },
        el("div", { class: "card" },
            el("h1", {}, "Masuk"),
            el("p", { class: "subtitle" }, "Flight Disruption Management System"),
            form)));
}

// ===== Halaman: Ringkasan =====
async function renderDashboard(user) {
    const flights = await Api.flights();
    const disrupted = flights.filter(f => f.status !== "NORMAL").length;
    const seats = flights.reduce((sum, f) => sum + f.seatsLeft, 0);

    setContent(
        pageHeader("Ringkasan", `Selamat datang, ${user.name}.`),
        el("div", { class: "stats" },
            statCard("Total penerbangan", flights.length),
            statCard("Penerbangan terdampak", disrupted),
            statCard("Total kursi tersedia", seats)),
        el("h2", {}, "Status penerbangan"),
        flightTable(flights));
}

// ===== Halaman: Penerbangan =====
async function renderFlights() {
    const flights = await Api.flights();
    setContent(
        pageHeader("Penerbangan", "Daftar penerbangan dan status terkini."),
        flightTable(flights));
}

// ===== Halaman: Tiket Saya (penumpang) =====
async function renderTickets() {
    const tickets = await Api.myTickets();
    setContent(
        pageHeader("Tiket Saya", "Tiket Anda beserta status penerbangan dan penanganannya."),
        tickets.length
            ? ticketTable(tickets, { showAction: true })
            : el("p", { class: "muted" }, "Belum ada tiket."));
}

// ===== Halaman: Opsi Tiket (penumpang) =====
async function renderOptions(id, notice, error) {
    if (!id) return navigate("#tickets");

    const data = await Api.options(id);
    const t = data.ticket;
    const processed = t.handling !== "MENUNGGU_PILIHAN";

    const nodes = [pageHeader("Opsi Tiket", `Tiket ${t.id}`)];
    if (notice) nodes.push(el("p", { class: "notice" }, notice));
    if (error) nodes.push(el("p", { class: "error" }, error));

    if (!data.disrupted) {
        nodes.push(el("p", { class: "muted" },
            "Penerbangan ini tidak terdampak. Tidak ada opsi yang perlu dipilih."));
    } else {
        nodes.push(el("div", { class: "card" },
            el("p", {}, el("strong", {}, "Penerbangan: "),
                `${t.flight.code} (${t.flight.route}), berangkat ${t.flight.departure}`),
            el("p", {}, el("strong", {}, "Status: "), statusBadge(t.flight)),
            el("p", {}, el("strong", {}, "Penanganan: "),
                HANDLING_LABEL[t.handling] + (t.escalated ? " (eskalasi ke Admin)" : ""))));

        // Pilihan 1: reschedule
        nodes.push(el("h2", {}, "Pilihan 1: Reschedule"));
        if (data.alternatives.length === 0) {
            nodes.push(el("p", { class: "muted" },
                "Tidak ada penerbangan alternatif dengan rute yang sama."));
        } else {
            nodes.push(el("table", {},
                el("thead", {}, el("tr", {},
                    ["Kode", "Rute", "Berangkat", "Kursi tersisa", ""].map(h => el("th", {}, h)))),
                el("tbody", {}, data.alternatives.map(f => el("tr", {},
                    el("td", {}, f.code),
                    el("td", {}, f.route),
                    el("td", {}, f.departure),
                    el("td", {}, String(f.seatsLeft)),
                    el("td", {}, el("button", {
                        class: "btn",
                        type: "button",
                        disabled: processed || f.seatsLeft <= 0,
                        onclick: () => runAction(id,
                            () => Api.reschedule(id, f.code),
                            `Tiket dijadwal ulang ke ${f.code}.`),
                    }, "Pilih")))))));
        }

        // Pilihan 2: kompensasi
        nodes.push(el("h2", {}, "Pilihan 2: Kompensasi"));
        if (data.compensationEligible) {
            nodes.push(el("div", { class: "card" },
                el("p", {}, `Penerbangan memenuhi syarat kompensasi sebesar ${rupiah(data.compensationAmount)}.`),
                el("div", { class: "actions" },
                    el("button", {
                        class: "btn primary",
                        type: "button",
                        disabled: processed,
                        onclick: () => runAction(id,
                            () => Api.compensation(id, true),
                            "Kompensasi disetujui dan sedang diproses."),
                    }, "Setujui kompensasi"))));
        } else {
            nodes.push(el("p", { class: "muted" }, "Penerbangan ini belum memenuhi syarat kompensasi."));
        }

        // Pilihan lain
        nodes.push(el("h2", {}, "Lainnya"));
        nodes.push(el("div", { class: "actions" },
            el("button", {
                class: "btn",
                type: "button",
                disabled: processed,
                onclick: () => runAction(id,
                    () => Api.escalate(id),
                    "Tiket diteruskan ke Admin."),
            }, "Tidak ada yang cocok, eskalasi ke Admin"),
            el("button", {
                class: "btn",
                type: "button",
                disabled: processed,
                onclick: () => runAction(id,
                    () => Api.noChoice(id),
                    "Tiket dicatat sebagai tidak memilih."),
            }, "Tidak memilih")));
    }

    nodes.push(el("p", { class: "actions" },
        el("a", { href: "#tickets", class: "link" }, "Kembali ke Tiket Saya")));

    setContent(...nodes);
}

// Jalankan aksi lalu tampilkan ulang halaman opsi dengan pesan hasilnya
async function runAction(id, action, successText) {
    try {
        await action();
        await renderOptions(id, successText, null);
    } catch (err) {
        await renderOptions(id, null, err.message);
    }
}

// ===== Halaman: Pantau Penanganan (admin) =====
async function renderMonitor() {
    const tickets = await Api.allTickets();
    setContent(
        pageHeader("Pantau Penanganan", "Status penanganan seluruh tiket."),
        tickets.length
            ? ticketTable(tickets, { showPassenger: true })
            : el("p", { class: "muted" }, "Belum ada tiket."));
}

// ===== Start =====
window.addEventListener("hashchange", route);
route();
