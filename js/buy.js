async function renderBuyTicket({ notice = null, error = null } = {}) {
    const flights = (await Api.flights()).filter(f => f.status === "NORMAL" && f.seatsLeft > 0);

    const rows = flights.map(f => el("tr", {},
        el("td", {}, f.code),
        el("td", {}, f.airlineLabel),
        el("td", {}, rupiah(f.fare)),
        el("td", {}, f.route),
        el("td", {}, f.departure),
        el("td", {}, String(f.seatsLeft)),
        el("td", {}, quantityControl(f))));

    setContent(
        pageHeader("Beli Tiket", "Pilih penerbangan dan jumlah tiket."),
        notice ? el("p", { class: "notice" }, notice) : null,
        error ? el("p", { class: "error" }, error) : null,
        flights.length
            ? el("table", {},
                el("thead", {}, el("tr", {},
                    ["Kode", "Maskapai", "Tarif", "Rute", "Berangkat", "Kursi tersisa", ""].map(h => el("th", {}, h)))),
                el("tbody", {}, rows))
            : el("p", { class: "muted" }, "Tidak ada penerbangan yang tersedia saat ini."));
}

function quantityControl(flight) {
    let qty = 1;

    const count = el("span", { class: "qty" }, "1");
    const minus = el("button", { class: "btn qty-btn", type: "button", onclick: () => { qty--; refresh(); } }, "-");
    const plus = el("button", { class: "btn qty-btn", type: "button", onclick: () => { qty++; refresh(); } }, "+");
    const buy = el("button", {
        class: "btn primary",
        type: "button",
        onclick: () => buyTickets(flight, qty),
    }, "Beli");

    const refresh = () => {
        count.textContent = String(qty);
        minus.disabled = qty <= 1;
        plus.disabled = qty >= flight.seatsLeft;
    };
    refresh();

    return el("div", { class: "row-actions" }, minus, count, plus, buy);
}

async function buyTickets(flight, qty) {
    const total = flight.fare * qty;
    if (!confirm(`Beli ${qty} tiket penerbangan ${flight.code} (${flight.airlineLabel}) ` +
        `dengan total ${rupiah(total)}?`)) {
        return;
    }

    const ids = [];
    try {
        for (let i = 0; i < qty; i++) {
            const ticket = await Api.purchaseTicket(flight.code);
            ids.push(ticket.id);
        }
        await renderBuyTicket({
            notice: `${qty} tiket berhasil dibeli untuk ${flight.code} (${flight.airlineLabel}): ` +
                `${ids.join(", ")}. Total ${rupiah(total)}.`,
        });
    } catch (err) {
        const done = ids.length ? ` ${ids.length} tiket sudah dibeli: ${ids.join(", ")}.` : "";
        await renderBuyTicket({ error: err.message + done });
    }
}
