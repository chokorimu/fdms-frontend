const RECOMMENDATION_LABEL = {
    RESCHEDULE: "Reschedule",
    REFUND: "Refund tunai",
    VOUCHER: "Voucher perjalanan",
    NONE: "Tidak ada tindakan",
};

function removeRecommendBanner() {
    document.getElementById("recommend-banner")?.remove();
    document.body.classList.remove("has-banner");
}

function showRecommendBanner(id, data) {
    removeRecommendBanner();
    const rec = data.recommendation;
    if (!rec || rec.action === "NONE" || data.ticket.handling !== "MENUNGGU_PILIHAN") return;

    const applyLabel = rec.action === "RESCHEDULE" ? `Pindah ke ${rec.flightCode}`
        : rec.action === "REFUND" ? "Ajukan refund"
        : "Ambil voucher";

    const banner = el("div", { id: "recommend-banner", class: "recommend-banner", role: "status" },
        el("div", { class: "recommend-text" },
            el("p", {}, el("strong", {}, "Rekomendasi: "), RECOMMENDATION_LABEL[rec.action]),
            el("p", { class: "muted" }, rec.reason)),
        el("div", { class: "actions" },
            el("button", {
                class: "btn primary",
                type: "button",
                onclick: () => applyRecommendation(id, data),
            }, applyLabel),
            el("button", { class: "btn", type: "button", onclick: removeRecommendBanner }, "Tutup")));

    document.body.append(banner);
    document.body.classList.add("has-banner");
}

function applyRecommendation(id, data) {
    const rec = data.recommendation;
    if (rec.action === "RESCHEDULE") {
        const alt = data.alternatives.find(a => a.flight.code === rec.flightCode);
        if (alt) return confirmReschedule(id, alt);
    }
    if (rec.action === "REFUND") {
        const opt = data.compensationOptions.find(o => o.type === "REFUND");
        return runAction(id, () => Api.compensation(id, "REFUND"),
            `Refund tunai ${rupiah(opt.amount)} diajukan.`);
    }
    if (rec.action === "VOUCHER") {
        const opt = data.compensationOptions.find(o => o.type === "VOUCHER");
        return runAction(id, () => Api.compensation(id, "VOUCHER"),
            `Voucher perjalanan ${rupiah(opt.amount)} diajukan.`);
    }
}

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
    showRecommendBanner(id, data);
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
    const diff = alt.priceDifference;
    if (diff > 0 &&
        !confirm(`Penerbangan ${alt.flight.code} memerlukan tambahan biaya ${rupiah(diff)}. Lanjutkan?`)) {
        return;
    }
    await runAction(id,
        () => Api.reschedule(id, alt.flight.code, diff > 0),
        `Tiket dijadwal ulang ke ${alt.flight.code}.`);
}

async function runAction(id, action, successText) {
    try {
        const result = await action();
        await renderOptions(id, (result && result.message) || successText, null);
    } catch (err) {
        await renderOptions(id, null, err.message);
    }
}
