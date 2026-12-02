const API_BASE = "http://localhost:8080/api";

const Session = {
    get token() {
        return sessionStorage.getItem("fdms_token");
    },
    get user() {
        const raw = sessionStorage.getItem("fdms_user");
        return raw ? JSON.parse(raw) : null;
    },
    save(data) {
        sessionStorage.setItem("fdms_token", data.token);
        sessionStorage.setItem("fdms_user", JSON.stringify({
            username: data.username,
            name: data.name,
            role: data.role,
        }));
    },
    clear() {
        sessionStorage.removeItem("fdms_token");
        sessionStorage.removeItem("fdms_user");
    },
};

async function apiRequest(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (Session.token) {
        headers["Authorization"] = "Bearer " + Session.token;
    }

    const res = await fetch(API_BASE + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (res.status === 204) return null;

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const err = new Error(data.message || "Terjadi kesalahan pada server");
        err.status = res.status;
        throw err;
    }
    return data;
}

const Api = {
    login: (username, password) => apiRequest("POST", "/auth/login", { username, password }),
    logout: () => apiRequest("POST", "/auth/logout"),
    flights: () => apiRequest("GET", "/flights"),
    airlines: () => apiRequest("GET", "/flights/airlines"),
    myTickets: () => apiRequest("GET", "/tickets/my"),
    purchaseTicket: (flightCode) => apiRequest("POST", "/tickets", { flightCode }),
    allTickets: () => apiRequest("GET", "/admin/tickets"),
    options: (id) => apiRequest("GET", `/tickets/${encodeURIComponent(id)}/options`),
    reschedule: (id, flightCode, acceptSurcharge) =>
        apiRequest("POST", `/tickets/${encodeURIComponent(id)}/reschedule`, { flightCode, acceptSurcharge }),
    compensation: (id, type) => apiRequest("POST", `/tickets/${encodeURIComponent(id)}/compensation`, { type }),
    noChoice: (id) => apiRequest("POST", `/tickets/${encodeURIComponent(id)}/no-choice`),
    escalate: (id) => apiRequest("POST", `/tickets/${encodeURIComponent(id)}/escalate`),
    createFlight: (flight) => apiRequest("POST", "/admin/flights", flight),
    updateFlight: (code, flight) => apiRequest("PUT", `/admin/flights/${encodeURIComponent(code)}`, flight),
    updateStatus: (code, status, delayMinutes) =>
        apiRequest("PUT", `/admin/flights/${encodeURIComponent(code)}/status`, { status, delayMinutes }),
    deleteFlight: (code) => apiRequest("DELETE", `/admin/flights/${encodeURIComponent(code)}`),
};
