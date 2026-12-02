function openDialog(title, buildBody) {
    const dialog = el("dialog", { class: "modal" });
    dialog.append(el("h2", {}, title), buildBody(() => dialog.close()));
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
}

function flightForm(editing, airlines, close) {
    const codeInput = el("input", { id: "f-code", value: editing ? editing.code : "", disabled: !!editing, required: true });
    const airlineSelect = el("select", { id: "f-airline" },
        airlines.map(a => el("option", {
            value: a.code,
            selected: editing ? editing.airline === a.code : false,
        }, `${a.label} (${rupiah(a.fare)})`)));
    const routeInput = el("input", { id: "f-route", value: editing ? editing.route : "", required: true });
    const departureInput = el("input", { id: "f-departure", value: editing ? editing.departure : "", placeholder: "HH:MM", required: true });
    const capacityInput = el("input", { id: "f-capacity", type: "number", min: "1", value: editing ? String(editing.capacity) : "", required: true });
    const errorText = el("p", { class: "error", hidden: true });
    const submit = el("button", { class: "btn primary", type: "submit" },
        editing ? "Simpan perubahan" : "Tambah penerbangan");

    return el("form", {
        onsubmit: async (e) => {
            e.preventDefault();
            submit.disabled = true;
            errorText.hidden = true;
            const payload = {
                airline: airlineSelect.value,
                route: routeInput.value.trim(),
                departure: departureInput.value.trim(),
                capacity: Number(capacityInput.value),
            };
            try {
                if (editing) {
                    await Api.updateFlight(editing.code, payload);
                    close();
                    await renderManageFlights({ notice: `Penerbangan ${editing.code} diperbarui.` });
                } else {
                    const code = codeInput.value.trim().toUpperCase();
                    await Api.createFlight({ code, ...payload });
                    close();
                    await renderManageFlights({ notice: `Penerbangan ${code} ditambahkan.` });
                }
            } catch (err) {
                errorText.textContent = err.message;
                errorText.hidden = false;
                submit.disabled = false;
            }
        },
    },
        el("div", { class: "form-grid" },
            el("div", {}, el("label", { for: "f-code" }, "Kode"), codeInput),
            el("div", {}, el("label", { for: "f-airline" }, "Maskapai"), airlineSelect),
            el("div", {}, el("label", { for: "f-route" }, "Rute"), routeInput),
            el("div", {}, el("label", { for: "f-departure" }, "Berangkat (HH:MM)"), departureInput),
            el("div", {}, el("label", { for: "f-capacity" }, "Kapasitas"), capacityInput)),
        errorText,
        el("div", { class: "actions" },
            submit,
            el("button", { class: "btn", type: "button", onclick: close }, "Batal")));
}

function statusForm(flights, statusFor, close) {
    const current = statusFor ? statusFor.status : "NORMAL";
    const codeSelect = el("select", { id: "s-code" },
        flights.map(f => el("option", { value: f.code, selected: statusFor ? f.code === statusFor.code : false },
            `${f.code} (${f.route})`)));
    const statusSelect = el("select", { id: "s-status" },
        Object.keys(STATUS_LABEL).map(s => el("option", { value: s, selected: s === current }, STATUS_LABEL[s])));
    const delayInput = el("input", {
        id: "s-delay",
        type: "number",
        min: "1",
        value: statusFor && statusFor.status === "DELAYED" ? String(statusFor.delayMinutes) : "",
        placeholder: "Hanya untuk Tertunda",
    });
    const errorText = el("p", { class: "error", hidden: true });
    const submit = el("button", { class: "btn primary", type: "submit" }, "Terapkan status");

    return el("form", {
        onsubmit: async (e) => {
            e.preventDefault();
            submit.disabled = true;
            errorText.hidden = true;
            const status = statusSelect.value;
            const delay = status === "DELAYED" && delayInput.value ? Number(delayInput.value) : null;
            try {
                const res = await Api.updateStatus(codeSelect.value, status, delay);
                close();
                await renderManageFlights({
                    notice: `Status ${res.flight.code} menjadi ${STATUS_LABEL[res.flight.status]}. Penumpang terdampak: ${res.affectedPassengers}.`,
                });
            } catch (err) {
                errorText.textContent = err.message;
                errorText.hidden = false;
                submit.disabled = false;
            }
        },
    },
        el("div", { class: "form-grid" },
            el("div", {}, el("label", { for: "s-code" }, "Penerbangan"), codeSelect),
            el("div", {}, el("label", { for: "s-status" }, "Status"), statusSelect),
            el("div", {}, el("label", { for: "s-delay" }, "Durasi delay (menit)"), delayInput)),
        errorText,
        el("div", { class: "actions" },
            submit,
            el("button", { class: "btn", type: "button", onclick: close }, "Batal")));
}

async function openFlightDialog(editing) {
    try {
        const airlines = await Api.airlines();
        openDialog(editing ? `Ubah penerbangan ${editing.code}` : "Tambah penerbangan",
            close => flightForm(editing, airlines, close));
    } catch (err) {
        await renderManageFlights({ error: err.message });
    }
}

async function openStatusDialog(statusFor = null) {
    try {
        const flights = await Api.flights();
        openDialog("Ubah status penerbangan", close => statusForm(flights, statusFor, close));
    } catch (err) {
        await renderManageFlights({ error: err.message });
    }
}

async function renderManageFlights({ notice = null, error = null } = {}) {
    const flights = await Api.flights();

    const rows = flights.map(f => el("tr", {},
        el("td", {}, f.code),
        el("td", {}, f.airlineLabel),
        el("td", {}, rupiah(f.fare)),
        el("td", {}, f.route),
        el("td", {}, f.departure),
        el("td", {}, String(f.capacity)),
        el("td", {}, String(f.seatsTaken)),
        el("td", {}, statusBadge(f)),
        el("td", {}, el("div", { class: "row-actions" },
            el("button", { class: "btn", type: "button", onclick: () => openFlightDialog(f) }, "Ubah"),
            el("button", { class: "btn", type: "button", onclick: () => openStatusDialog(f) }, "Status"),
            el("button", { class: "btn", type: "button", onclick: () => removeFlight(f) }, "Hapus")))));

    const table = el("table", {},
        el("thead", {}, el("tr", {},
            ["Kode", "Maskapai", "Tarif", "Rute", "Berangkat", "Kapasitas", "Terisi", "Status", ""].map(h => el("th", {}, h)))),
        el("tbody", {}, rows));

    setContent(
        pageHeader("Kelola Penerbangan", "Tambah, ubah, hapus, dan atur status penerbangan."),
        notice ? el("p", { class: "notice" }, notice) : null,
        error ? el("p", { class: "error" }, error) : null,
        el("div", { class: "actions" },
            el("button", { class: "btn primary", type: "button", onclick: () => openFlightDialog(null) }, "Tambah penerbangan")),
        flights.length ? table : el("p", { class: "muted" }, "Belum ada penerbangan."));
}

async function removeFlight(flight) {
    if (!confirm(`Hapus penerbangan ${flight.code}?`)) return;
    try {
        await Api.deleteFlight(flight.code);
        await renderManageFlights({ notice: `Penerbangan ${flight.code} dihapus.` });
    } catch (err) {
        await renderManageFlights({ error: err.message });
    }
}
