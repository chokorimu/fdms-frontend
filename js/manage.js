async function renderManageFlights({ editing = null, notice = null, error = null } = {}) {
    const flights = await Api.flights();

    const codeInput = el("input", { id: "f-code", value: editing ? editing.code : "", disabled: !!editing, required: true });
    const routeInput = el("input", { id: "f-route", value: editing ? editing.route : "", required: true });
    const departureInput = el("input", { id: "f-departure", value: editing ? editing.departure : "", placeholder: "HH:MM", required: true });
    const capacityInput = el("input", { id: "f-capacity", type: "number", min: "1", value: editing ? String(editing.capacity) : "", required: true });

    const submit = el("button", { class: "btn primary", type: "submit" },
        editing ? "Simpan perubahan" : "Tambah penerbangan");

    const form = el("form", {
        onsubmit: async (e) => {
            e.preventDefault();
            submit.disabled = true;
            const payload = {
                route: routeInput.value.trim(),
                departure: departureInput.value.trim(),
                capacity: Number(capacityInput.value),
            };
            try {
                if (editing) {
                    await Api.updateFlight(editing.code, payload);
                    await renderManageFlights({ notice: `Penerbangan ${editing.code} diperbarui.` });
                } else {
                    const code = codeInput.value.trim().toUpperCase();
                    await Api.createFlight({ code, ...payload });
                    await renderManageFlights({ notice: `Penerbangan ${code} ditambahkan.` });
                }
            } catch (err) {
                await renderManageFlights({ editing, error: err.message });
            }
        },
    },
        el("div", { class: "form-grid" },
            el("div", {}, el("label", { for: "f-code" }, "Kode"), codeInput),
            el("div", {}, el("label", { for: "f-route" }, "Rute"), routeInput),
            el("div", {}, el("label", { for: "f-departure" }, "Berangkat (HH:MM)"), departureInput),
            el("div", {}, el("label", { for: "f-capacity" }, "Kapasitas"), capacityInput)),
        el("div", { class: "actions" },
            submit,
            editing ? el("button", { class: "btn", type: "button", onclick: () => renderManageFlights() }, "Batal") : null));

    const rows = flights.map(f => el("tr", {},
        el("td", {}, f.code),
        el("td", {}, f.route),
        el("td", {}, f.departure),
        el("td", {}, String(f.capacity)),
        el("td", {}, String(f.seatsTaken)),
        el("td", {}, statusBadge(f)),
        el("td", {}, el("div", { class: "row-actions" },
            el("button", { class: "btn", type: "button", onclick: () => renderManageFlights({ editing: f }) }, "Ubah"),
            el("button", { class: "btn", type: "button", onclick: () => removeFlight(f) }, "Hapus")))));

    const table = el("table", {},
        el("thead", {}, el("tr", {},
            ["Kode", "Rute", "Berangkat", "Kapasitas", "Terisi", "Status", ""].map(h => el("th", {}, h)))),
        el("tbody", {}, rows));

    setContent(
        pageHeader("Kelola Penerbangan", "Tambah, ubah, dan hapus data penerbangan."),
        notice ? el("p", { class: "notice" }, notice) : null,
        error ? el("p", { class: "error" }, error) : null,
        el("h2", {}, editing ? `Ubah penerbangan ${editing.code}` : "Tambah penerbangan"),
        form,
        el("h2", {}, "Daftar penerbangan"),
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
