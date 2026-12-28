"use client";

/**
 * Executive CSV/JSON Export & Clean A4 Print Engine
 * Used across Customer Orders tabs, Admin Customers / B2B / Support tabs,
 * and Printable Customer Profile Dossiers.
 */

export function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

/** Downloads an Excel-safe UTF-8 BOM CSV (preserves Bangla, Arabic, and ৳ currency symbols). */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
) {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  const csv = "\uFEFF" + [headerLine, ...bodyLines].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Downloads formatted JSON data. */
export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".json") ? filename : `${filename}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function openPrintDocument(title: string, bodyHtml: string, landscape = false): boolean {
  if (typeof window === "undefined") return false;
  const win = window.open("", "_blank", "width=1024,height=780");
  if (!win) {
    // Fallback if popup blocked: print via hidden iframe
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return false;
    }
    doc.open();
    doc.write(buildFullHtml(title, bodyHtml, landscape));
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 1500);
    }, 250);
    return true;
  }

  win.document.open();
  win.document.write(buildFullHtml(title, bodyHtml, landscape));
  win.document.close();
  win.focus();
  setTimeout(() => {
    try {
      win.print();
    } catch {
      // ignore
    }
  }, 280);
  return true;
}

function buildFullHtml(title: string, bodyHtml: string, landscape: boolean): string {
  const nowStr = new Date().toLocaleString();
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #111827;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.48;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-wrap { max-width: 980px; margin: 0 auto; }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 14px;
      border-bottom: 2px solid #111827;
      margin-bottom: 18px;
    }
    .doc-brand {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #6b7280;
    }
    .doc-title {
      margin: 4px 0 2px;
      font-size: 22px;
      font-weight: 900;
      letter-spacing: -0.02em;
      color: #111827;
    }
    .doc-sub { margin: 0; font-size: 12px; color: #4b5563; }
    .doc-meta { text-align: right; font-size: 11px; color: #4b5563; }
    .doc-meta strong { color: #111827; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 18px;
    }
    .kpi-card {
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 10px 12px;
      background: #f9fafb;
    }
    .kpi-label {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #6b7280;
    }
    .kpi-val {
      margin-top: 4px;
      font-size: 17px;
      font-weight: 900;
      color: #111827;
      font-variant-numeric: tabular-nums;
    }
    .kpi-sub { margin-top: 2px; font-size: 10px; color: #6b7280; }
    .section { margin-bottom: 18px; page-break-inside: avoid; }
    .section-title {
      font-size: 11px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #374151;
      border-bottom: 1px solid #e5e7eb;
      padding-bottom: 6px;
      margin: 0 0 10px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 16px;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 12px 14px;
      background: #fafafa;
    }
    .info-item { font-size: 11.5px; }
    .info-label { font-size: 10px; font-weight: 700; color: #6b7280; text-transform: uppercase; }
    .info-val { font-weight: 700; color: #111827; margin-top: 1px; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      margin-top: 4px;
    }
    thead th {
      text-align: left;
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #4b5563;
      background: #f3f4f6;
      border-top: 1px solid #d1d5db;
      border-bottom: 1px solid #d1d5db;
      padding: 8px 9px;
    }
    tbody td {
      padding: 7.5px 9px;
      border-bottom: 1px solid #e5e7eb;
      vertical-align: top;
      font-variant-numeric: tabular-nums;
    }
    tbody tr:nth-child(even) { background: #fafafa; }
    .pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      border: 1px solid #d1d5db;
      background: #f3f4f6;
      color: #111827;
      text-transform: uppercase;
    }
    .pill-ok { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
    .pill-warn { background: #fffbeb; border-color: #fde68a; color: #92400e; }
    .pill-bad { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
    .addr-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .addr-card {
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 10px 12px;
      background: #fff;
      font-size: 11px;
    }
    .doc-footer {
      margin-top: 22px;
      padding-top: 10px;
      border-top: 1px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #6b7280;
    }
    .print-bar {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 16px;
    }
    .print-btn {
      border: 1px solid #111827;
      background: #111827;
      color: #fff;
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .close-btn {
      border: 1px solid #d1d5db;
      background: #fff;
      color: #111827;
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    @media print {
      body { padding: 0; }
      .print-bar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="doc-wrap">
    <div class="print-bar">
      <button class="close-btn" onclick="window.close()">Close</button>
      <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
    </div>
    ${bodyHtml}
    <div class="doc-footer">
      <span>Generated on ${escapeHtml(nowStr)}</span>
      <span>Confidential · Storefront Operations Document</span>
    </div>
  </div>
</body>
</html>`;
}

export interface PrintableKpi {
  label: string;
  value: string | number;
  sub?: string;
}

export function printTableReport(opts: {
  title: string;
  subtitle?: string;
  meta?: Array<{ label: string; value: string }>;
  kpis?: PrintableKpi[];
  headers: string[];
  rows: Array<Array<string | number | null | undefined>>;
  landscape?: boolean;
}): boolean {
  const kpiHtml =
    opts.kpis && opts.kpis.length > 0
      ? `<div class="kpi-grid" style="grid-template-columns: repeat(${Math.min(4, opts.kpis.length)}, minmax(0, 1fr));">
          ${opts.kpis
            .map(
              (k) => `<div class="kpi-card">
                <div class="kpi-label">${escapeHtml(k.label)}</div>
                <div class="kpi-val">${escapeHtml(k.value)}</div>
                ${k.sub ? `<div class="kpi-sub">${escapeHtml(k.sub)}</div>` : ""}
              </div>`
            )
            .join("")}
        </div>`
      : "";

  const metaHtml =
    opts.meta && opts.meta.length > 0
      ? opts.meta
          .map((m) => `<div><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.value)}</div>`)
          .join("")
      : `<div><strong>Records:</strong> ${opts.rows.length}</div>`;

  const tableHtml = `
    <table>
      <thead>
        <tr>${opts.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>
      </thead>
      <tbody>
        ${
          opts.rows.length === 0
            ? `<tr><td colspan="${opts.headers.length}" style="text-align:center;padding:24px;color:#6b7280;">No records found</td></tr>`
            : opts.rows
                .map(
                  (row) =>
                    `<tr>${row.map((cell) => `<td>${escapeHtml(cell ?? "—")}</td>`).join("")}</tr>`
                )
                .join("")
        }
      </tbody>
    </table>
  `;

  const body = `
    <div class="doc-header">
      <div>
        <div class="doc-brand">ECOMERCENEXT REPORT</div>
        <h1 class="doc-title">${escapeHtml(opts.title)}</h1>
        ${opts.subtitle ? `<p class="doc-sub">${escapeHtml(opts.subtitle)}</p>` : ""}
      </div>
      <div class="doc-meta">${metaHtml}</div>
    </div>
    ${kpiHtml}
    ${tableHtml}
  `;

  return openPrintDocument(opts.title, body, Boolean(opts.landscape));
}

export interface PrintableCustomerProfile {
  id?: number | string;
  name: string;
  email: string;
  phone?: string | null;
  account_type?: string | null;
  status_label?: string;
  banned?: boolean;
  verified?: boolean;
  joined?: string | null;
  company_name?: string | null;
  commercial_registration_no?: string | null;
  vat_number?: string | null;
  b2b_status?: string | null;
  customer_group?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  total_spent_formatted?: string;
  avg_order_value_formatted?: string;
  orders_count?: number;
  paid_orders_count?: number;
  pending_orders_count?: number;
  delivered_orders_count?: number;
  club_points_balance?: number;
  wishlist_count?: number;
  lifecycle_stage?: string;
  fraud_risk?: string;
  fraud_score?: number;
  addresses?: Array<{
    address: string;
    city?: string | number | null;
    state?: string | null;
    country?: string | null;
    postal_code?: string | null;
    phone?: string | null;
    set_default?: boolean;
  }>;
  orders?: Array<{
    code: string;
    date: string;
    items_count?: number;
    grand_total_formatted: string;
    payment_status: string;
    delivery_status: string;
  }>;
  reviews?: Array<{ product_name: string; rating: number; comment: string; created_at: string }>;
  tickets?: Array<{ code: string; subject: string; status: string; created_at: string }>;
  rfqs?: Array<{
    reference_code: string;
    company_name?: string;
    status: string;
    quoted_total_formatted?: string | null;
    created_at: string;
  }>;
}

/** Prints a clean A4 Executive Customer Profile Dossier (Admin 360°, Admin Modal, or Customer Portal). */
export function printCustomerProfileDocument(p: PrintableCustomerProfile): boolean {
  const statusPill = p.banned
    ? `<span class="pill pill-bad">Blocked</span>`
    : `<span class="pill pill-ok">${escapeHtml(p.status_label || "Active")}</span>`;
  const typePill = `<span class="pill">${escapeHtml(
    p.account_type === "business" ? "B2B Wholesale" : "Retail Customer"
  )}</span>`;

  const kpisHtml =
    p.total_spent_formatted || typeof p.orders_count === "number"
      ? `<div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Lifetime Spend</div>
            <div class="kpi-val">${escapeHtml(p.total_spent_formatted || "—")}</div>
            ${p.avg_order_value_formatted ? `<div class="kpi-sub">Avg Order: ${escapeHtml(p.avg_order_value_formatted)}</div>` : ""}
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Orders</div>
            <div class="kpi-val">${escapeHtml(p.orders_count ?? 0)}</div>
            <div class="kpi-sub">${escapeHtml(p.delivered_orders_count ?? 0)} delivered · ${escapeHtml(p.pending_orders_count ?? 0)} pending</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Club Points</div>
            <div class="kpi-val">${escapeHtml(p.club_points_balance ?? 0)} pts</div>
            <div class="kpi-sub">Available loyalty balance</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Engagement</div>
            <div class="kpi-val">${escapeHtml(p.wishlist_count ?? 0)} saved</div>
            <div class="kpi-sub">${escapeHtml(p.reviews?.length ?? 0)} reviews · ${escapeHtml(p.tickets?.length ?? 0)} tickets</div>
          </div>
        </div>`
      : "";

  const addressesHtml =
    p.addresses && p.addresses.length > 0
      ? `<div class="section">
          <h2 class="section-title">Saved Shipping Addresses (${p.addresses.length})</h2>
          <div class="addr-grid">
            ${p.addresses
              .map(
                (a) => `<div class="addr-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                    <strong>Delivery Destination</strong>
                    ${a.set_default ? `<span class="pill pill-ok">Default</span>` : ""}
                  </div>
                  <div>${escapeHtml(a.address)}</div>
                  <div style="color:#6b7280;margin-top:2px;">${escapeHtml(
                    [a.city, a.state, a.country, a.postal_code].filter(Boolean).join(", ") || "—"
                  )}</div>
                  ${a.phone ? `<div style="margin-top:3px;font-family:monospace;">${escapeHtml(a.phone)}</div>` : ""}
                </div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

  const ordersHtml =
    p.orders && p.orders.length > 0
      ? `<div class="section">
          <h2 class="section-title">Order History (${p.orders.length})</h2>
          <table>
            <thead>
              <tr>
                <th>Order Code</th>
                <th>Date</th>
                <th>Items</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Delivery</th>
              </tr>
            </thead>
            <tbody>
              ${p.orders
                .map(
                  (o) => `<tr>
                    <td style="font-family:monospace;font-weight:700;">#${escapeHtml(o.code)}</td>
                    <td>${escapeHtml(o.date)}</td>
                    <td>${escapeHtml(o.items_count ?? "—")}</td>
                    <td style="font-weight:800;">${escapeHtml(o.grand_total_formatted)}</td>
                    <td>${escapeHtml(o.payment_status)}</td>
                    <td>${escapeHtml(o.delivery_status)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
      : "";

  const rfqsHtml =
    p.rfqs && p.rfqs.length > 0
      ? `<div class="section">
          <h2 class="section-title">B2B Quote Requests (${p.rfqs.length})</h2>
          <table>
            <thead><tr><th>Ref Code</th><th>Company</th><th>Status</th><th>Quoted Total</th><th>Date</th></tr></thead>
            <tbody>
              ${p.rfqs
                .map(
                  (r) => `<tr>
                    <td style="font-family:monospace;font-weight:700;">${escapeHtml(r.reference_code)}</td>
                    <td>${escapeHtml(r.company_name || "—")}</td>
                    <td>${escapeHtml(r.status)}</td>
                    <td>${escapeHtml(r.quoted_total_formatted || "Pending")}</td>
                    <td>${escapeHtml(r.created_at)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
      : "";

  const ticketsHtml =
    p.tickets && p.tickets.length > 0
      ? `<div class="section">
          <h2 class="section-title">Support Tickets (${p.tickets.length})</h2>
          <table>
            <thead><tr><th>Ticket #</th><th>Subject</th><th>Status</th><th>Opened</th></tr></thead>
            <tbody>
              ${p.tickets
                .map(
                  (t) => `<tr>
                    <td style="font-family:monospace;font-weight:700;">#${escapeHtml(t.code)}</td>
                    <td>${escapeHtml(t.subject)}</td>
                    <td>${escapeHtml(t.status)}</td>
                    <td>${escapeHtml(t.created_at)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
      : "";

  const body = `
    <div class="doc-header">
      <div>
        <div class="doc-brand">CUSTOMER PROFILE DOSSIER</div>
        <h1 class="doc-title">${escapeHtml(p.name)}</h1>
        <p class="doc-sub">${escapeHtml(p.email)}${p.phone ? ` · ${escapeHtml(p.phone)}` : ""}</p>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
          ${statusPill} ${typePill}
          ${p.verified ? `<span class="pill pill-ok">Verified Email</span>` : ""}
          ${p.lifecycle_stage ? `<span class="pill">${escapeHtml(p.lifecycle_stage)}</span>` : ""}
          ${p.fraud_risk ? `<span class="pill ${p.fraud_risk === "high" ? "pill-bad" : p.fraud_risk === "medium" ? "pill-warn" : "pill-ok"}">Risk: ${escapeHtml(p.fraud_risk)}${typeof p.fraud_score === "number" ? ` (${p.fraud_score})` : ""}</span>` : ""}
        </div>
      </div>
      <div class="doc-meta">
        ${p.id ? `<div><strong>Customer ID:</strong> #${escapeHtml(p.id)}</div>` : ""}
        ${p.joined ? `<div><strong>Joined:</strong> ${escapeHtml(p.joined)}</div>` : ""}
        ${p.customer_group ? `<div><strong>Pricing Tier:</strong> ${escapeHtml(p.customer_group)}</div>` : ""}
      </div>
    </div>

    ${kpisHtml}

    <div class="section">
      <h2 class="section-title">Identity, Contact & Business Details</h2>
      <div class="info-grid">
        <div class="info-item"><div class="info-label">Full Name</div><div class="info-val">${escapeHtml(p.name)}</div></div>
        <div class="info-item"><div class="info-label">Email Address</div><div class="info-val">${escapeHtml(p.email)}</div></div>
        <div class="info-item"><div class="info-label">Phone Number</div><div class="info-val">${escapeHtml(p.phone || "—")}</div></div>
        <div class="info-item"><div class="info-label">Location</div><div class="info-val">${escapeHtml([p.address, p.city, p.country].filter(Boolean).join(", ") || "—")}</div></div>
        <div class="info-item"><div class="info-label">Company Name</div><div class="info-val">${escapeHtml(p.company_name || "Retail Shopper")}</div></div>
        <div class="info-item"><div class="info-label">Tax / VAT & Trade Reg</div><div class="info-val">${escapeHtml([p.vat_number, p.commercial_registration_no].filter(Boolean).join(" · ") || "—")}</div></div>
      </div>
    </div>

    ${addressesHtml}
    ${ordersHtml}
    ${rfqsHtml}
    ${ticketsHtml}
  `;

  return openPrintDocument(`Customer Profile — ${p.name}`, body, false);
}

/** Utility: parse formatted currency text (e.g. "৳ 4,250.00" or "$120.50") to a numeric value for filtering/sorting. */
export function parseAmountNumber(formatted: string | number | null | undefined): number {
  if (typeof formatted === "number") return Number.isFinite(formatted) ? formatted : 0;
  if (!formatted) return 0;
  const cleaned = String(formatted).replace(/[^0-9.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** Utility: parse date strings reliably for date-range filtering. */
export function parseRowDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) return d;
  // Handle DD-MM-YYYY or DD/MM/YYYY
  const m = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) {
    const parsed = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

export function isWithinDateRange(
  raw: string | null | undefined,
  dateFrom: string,
  dateTo: string
): boolean {
  if (!dateFrom && !dateTo) return true;
  const d = parseRowDate(raw);
  if (!d) return false;
  if (dateFrom) {
    const from = new Date(`${dateFrom}T00:00:00`);
    if (d < from) return false;
  }
  if (dateTo) {
    const to = new Date(`${dateTo}T23:59:59.999`);
    if (d > to) return false;
  }
  return true;
}
