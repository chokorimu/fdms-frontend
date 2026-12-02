const RECOMMENDATION_LABEL = {
    RESCHEDULE: "Reschedule",
    REFUND: "Refund tunai",
    VOUCHER: "Voucher perjalanan",
    NONE: "Tidak ada tindakan",
};

async function renderOptions(id, notice, error) {
    if (!id) return navigate("#tickets");

    const data = await Api.options(id);
    const t = data.ticket;
    const processed = t.handling !== "MENUNGGU_PILIHAN";
    const rec = data.recommendation;
    const recAction = rec ? rec.action : null;

    const nodes = [pageHeader("Opsi Tiket", `Tiket ${t.id}`)];
    if (notice) nodes.push(el("p", { class: "notice" }, notice));
    if (error) nodes.push(el("p", { class: "error" }, error));

    if (!data.disrupted) {
        nodes.push(el("p", { class: "muted" },
            "Penerbangan ini tidak terdampak. Tidak ada opsi yang perlu dipilih."));
    } else {
        nodes.push(el("div", { class: "card" },
            el("p", {}, el("strong", {}, "Penerbangan: "),
                `${t.flight.code} (${t.flight.route}), ${t.flight.airlineLabel}, berangkat ${t.flight.departure}`),
            el("p", {}, el("strong", {}, "Status: "), statusBadge(t.flight)),
            el("p", {}, el("strong", {}, "Tarif yang dibayar: "), rupiah(t.price)),
            el("p", {}, el("strong", {}, "Penanganan: "),
                HANDLING_LABEL[t.handling] + (t.escalated ? " (eskalasi ke Admin)" : ""))));

        if (rec) {
            nodes.push(el("div", { class: "card recommend" },
                el("p", {}, el("strong", {}, "Rekomendasi: "), RECOMMENDATION_LABEL[rec.action]),
                el("p", { class: "muted" }, rec.reason)));
        }

        nodes.push(el("h2", {}, "Pilihan 1: Reschedule" + (recAction === "RESCHEDULE" ? " (disarankan)" : "")));
        nodes.push(alternativesTable(data.alternatives, id, processed));

        nodes.push(el("h2", {}, "Pilihan 2: Kompensasi" +
            (recAction === "REFUND" || recAction === "VOUCHER" ? " (disarankan)" : "")));
        if (data.compensationEligible) {
            nodes.push(el("div", { class: "card" },
                el("p", {}, "Penerbangan memenuhi syarat kompensasi. Pilih bentuk kompensasi:"),
                el("div", { class: "actions" },
                    data.compensationOptions.map(opt => el("button", {
                        class: opt.type === recAction ? "btn primary" : "btn",
                        type: "button",
                        disabled: processed,
                        onclick: () => runAction(id,
                            () => Api.compensation(id, opt.type),
                            `Kompensasi dipilih: ${opt.label}.`),
                    }, `${opt.label}: ${rupiah(opt.amount)}`)))));
        } else {
            nodes.push(el("p", { class: "muted" }, "Penerbangan ini belum memenuhi syarat kompensasi."));
        }

        nodes.push(el("h2", {}, "Lainnya"));
        nodes.push(el("div", { class: "actions" },
            el("button", {
                class: "btn",
                type: "button",
                disabled: processed,
                onclick: () => runAction(id, () => Api.escalate(id), "Tiket diteruskan ke Admin."),
            }, "Tidak ada yang cocok, eskalasi ke Admin"),
            el("button", {
                class: "btn",
                type: "button",
                disabled: processed,
                onclick: () => runAction(id, () => Api.noChoice(id), "Tiket dicatat sebagai tidak memilih."),
            }, "Tidak memilih")));
    }

    nodes.push(el("p", { class: "actions" },
        el("a", { href: "#tickets", class: "link" }, "Kembali ke Tiket Saya")));

    setContent(...nodes);
}

function alternativesTable(alternatives, id, processed) {
    if (alternatives.length === 0) {
        return el("p", { class: "muted" }, "Tidak ada penerbangan alternatif dengan rute yang sama.");
    }
    return el("table", {},
        el("thead", {}, el("tr", {},
            ["Kode", "Maskapai", "Berangkat", "Kursi", "Keterangan", ""].map(h => el("th", {}, h)))),
        el("tbody", {}, alternatives.map(a => el("tr", {},
            el("td", {}, a.flight.code),
            el("td", {}, a.flight.airlineLabel),
            el("td", {}, a.flight.departure),
            el("td", {}, String(a.flight.seatsLeft)),
            el("td", {}, a.reason),
            el("td", {}, el("button", {
                class: "btn",
                type: "button",
                disabled: processed || a.flight.seatsLeft <= 0,
                onclick: () => confirmReschedule(id, a),
            }, "Pilih"))))));
}

async function confirmReschedule(id, alt) {
    const needsSurcharge = alt.surcharge > 0;
    if (needsSurcharge &&
        !confirm(`Penerbangan ${alt.flight.code} memerlukan tambahan biaya ${rupiah(alt.surcharge)}. Lanjutkan?`)) {
        return;
    }
    await runAction(id,
        () => Api.reschedule(id, alt.flight.code, needsSurcharge),
        `Tiket dijadwal ulang ke ${alt.flight.code}.`);
}

async function runAction(id, action, successText) {
    try {
        await action();
        await renderOptions(id, successText, null);
    } catch (err) {
        await renderOptions(id, null, err.message);
    }
}
