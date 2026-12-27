const BASE_STYLES = `
  body { color: #111827; font-family: Arial, sans-serif; font-size: 13px; line-height: 1.5; margin: 40px; }
  h1 { font-size: 28px; margin: 0 0 24px; }
  h2 { border-bottom: 1px solid #e5e7eb; font-size: 15px; margin: 26px 0 10px; padding-bottom: 6px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border-bottom: 1px solid #e5e7eb; padding: 10px 0; text-align: left; vertical-align: top; }
  th { color: #6b7280; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .grid { display: grid; gap: 24px; grid-template-columns: 1fr 1fr; }
  .muted { color: #6b7280; }
  .total { font-size: 18px; font-weight: 700; }
  .signature { border-top: 1px solid #111827; margin-top: 56px; padding-top: 8px; width: 280px; }
`.trim();

export interface DocumentTemplateSource {
  htmlSource: string;
  cssSource: string;
}

export const DEFAULT_INVOICE_TEMPLATE: DocumentTemplateSource = {
  htmlSource: `<h1>Invoice {{invoiceNumber}}</h1>

<div class="grid">
  <section>
    <div class="muted">Bill To</div>
    <strong>{{brand.name}}</strong><br>
    {{brand.contactName}}
  </section>
  <section>
    <div class="muted">Invoice Details</div>
    <div>Issued: {{today}}</div>
    <div>Due: {{deal.invoiceDueDate}}</div>
    <div>Terms: {{deal.paymentTerms}}</div>
  </section>
</div>

<h2>Campaign</h2>
<table>
  <tr><th>Campaign</th><td>{{campaign.title}}</td></tr>
  <tr><th>Deal</th><td>{{deal.name}}</td></tr>
  <tr><th>Creator</th><td>{{creator.displayName}}</td></tr>
</table>

<h2>Charges</h2>
<table>
  <thead><tr><th>Description</th><th>Amount</th></tr></thead>
  <tbody>
    <tr>
      <td>Influencer marketing campaign fee</td>
      <td>{{totals.brandPrice}}</td>
    </tr>
    <tr>
      <td class="total">Total</td>
      <td class="total">{{totals.brandPrice}}</td>
    </tr>
  </tbody>
</table>`,
  cssSource: BASE_STYLES,
};

export const DEFAULT_CREATOR_CONTRACT_TEMPLATE: DocumentTemplateSource = {
  htmlSource: `<h1>{{contract.title}}</h1>
<p class="muted">Version {{contract.version}}</p>

<h2>Parties</h2>
<table>
  <tr><th>Brand</th><td>{{brand.name}}</td></tr>
  <tr><th>Creator</th><td>{{creator.legalName}}</td></tr>
  <tr><th>Campaign</th><td>{{campaign.title}}</td></tr>
</table>

<h2>Commercial Terms</h2>
<table>
  <tr><th>Creator Payout</th><td>{{totals.creatorPayout}}</td></tr>
  <tr><th>Payment Terms</th><td>{{deal.paymentTerms}}</td></tr>
</table>

<h2>Deliverables</h2>
<p>{{text.deliverables}}</p>

<h2>Usage Rights</h2>
<p>{{text.usageRights}}</p>

<h2>Exclusivity</h2>
<p>{{text.exclusivity}}</p>

<h2>Revision Policy</h2>
<p>{{text.revisionPolicy}}</p>

<div class="signature">Creator signature</div>`,
  cssSource: BASE_STYLES,
};

export const DEFAULT_BRAND_CONTRACT_TEMPLATE: DocumentTemplateSource = {
  htmlSource: `<h1>{{contract.title}}</h1>
<p class="muted">Version {{contract.version}}</p>

<h2>Parties</h2>
<table>
  <tr><th>Brand</th><td>{{brand.name}}</td></tr>
  <tr><th>Creator</th><td>{{creator.legalName}}</td></tr>
  <tr><th>Campaign</th><td>{{campaign.title}}</td></tr>
</table>

<h2>Commercial Terms</h2>
<table>
  <tr><th>Brand Price</th><td>{{totals.brandPrice}}</td></tr>
  <tr><th>Payment Terms</th><td>{{deal.paymentTerms}}</td></tr>
</table>

<h2>Deliverables</h2>
<p>{{text.deliverables}}</p>

<h2>Usage Rights</h2>
<p>{{text.usageRights}}</p>

<h2>Exclusivity</h2>
<p>{{text.exclusivity}}</p>

<h2>Revision Policy</h2>
<p>{{text.revisionPolicy}}</p>

<div class="signature">Brand signature</div>`,
  cssSource: BASE_STYLES,
};

export function getDefaultContractTemplate(
  signerType?: "creator" | "brand",
): DocumentTemplateSource {
  if (signerType === "creator") {
    return DEFAULT_CREATOR_CONTRACT_TEMPLATE;
  }
  if (signerType === "brand") {
    return DEFAULT_BRAND_CONTRACT_TEMPLATE;
  }
  return DEFAULT_CONTRACT_TEMPLATE;
}

export const DEFAULT_CONTRACT_TEMPLATE: DocumentTemplateSource = {
  htmlSource: `<h1>{{contract.title}}</h1>
<p class="muted">Version {{contract.version}}</p>

<h2>Parties</h2>
<table>
  <tr><th>Brand</th><td>{{brand.name}}</td></tr>
  <tr><th>Creator</th><td>{{creator.legalName}}</td></tr>
  <tr><th>Campaign</th><td>{{campaign.title}}</td></tr>
</table>

<h2>Commercial Terms</h2>
<table>
  <tr><th>Brand Price</th><td>{{totals.brandPrice}}</td></tr>
  <tr><th>Creator Payout</th><td>{{totals.creatorPayout}}</td></tr>
  <tr><th>Payment Terms</th><td>{{deal.paymentTerms}}</td></tr>
</table>

<h2>Deliverables</h2>
<p>{{text.deliverables}}</p>

<h2>Usage Rights</h2>
<p>{{text.usageRights}}</p>

<h2>Exclusivity</h2>
<p>{{text.exclusivity}}</p>

<h2>Revision Policy</h2>
<p>{{text.revisionPolicy}}</p>

<div class="signature">Signer signature</div>`,
  cssSource: BASE_STYLES,
};

export const ALLOWED_INVOICE_VARIABLES = [
  "today",
  "invoiceNumber",
  "currency",
  "brand.name",
  "brand.contactName",
  "brand.contactEmail",
  "campaign.title",
  "creator.displayName",
  "creator.legalName",
  "deal.name",
  "deal.invoiceDueDate",
  "deal.paymentTerms",
  "totals.brandPrice",
  "totals.creatorPayout",
  "totals.agencyMargin",
] as const;

export const ALLOWED_CONTRACT_VARIABLES = [
  "today",
  "currency",
  "contract.title",
  "contract.version",
  "contract.signerName",
  "contract.signerEmail",
  "brand.name",
  "brand.contactName",
  "campaign.title",
  "creator.displayName",
  "creator.legalName",
  "deal.name",
  "deal.paymentTerms",
  "totals.brandPrice",
  "totals.creatorPayout",
  "totals.agencyMargin",
  "text.deliverables",
  "text.usageRights",
  "text.exclusivity",
  "text.revisionPolicy",
] as const;

export type TemplateVariableMap = Record<string, unknown>;

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatCurrencyAmount(
  amount: number | undefined,
  currencyCode: string,
): string {
  if (amount === undefined) {
    return `${currencyCode} 0.00`;
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

export function extractTemplateVariables(template: string): string[] {
  const matches = template.matchAll(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g);
  return Array.from(matches, (match) => match[1]);
}

function readPath(source: TemplateVariableMap, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    if (!Object.hasOwn(current, segment)) {
      return undefined;
    }
    return (current as Record<string, unknown>)[segment];
  }, source);
}

function hasPath(source: TemplateVariableMap, path: string): boolean {
  const segments = path.split(".");
  let current: unknown = source;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== "object") {
      return false;
    }
    if (!Object.hasOwn(current, segment)) {
      return false;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return true;
}

export function findUnknownTemplateVariables(
  template: string,
  variables: TemplateVariableMap,
): string[] {
  const unknown = extractTemplateVariables(template).filter(
    (key) => !hasPath(variables, key),
  );
  return Array.from(new Set(unknown));
}

export function validateTemplateVariables(
  template: string,
  variables: TemplateVariableMap,
): void {
  const unknown = findUnknownTemplateVariables(template, variables);
  if (unknown.length > 0) {
    throw new Error(`Unknown template variables: ${unknown.join(", ")}`);
  }
}

export const MAX_TEMPLATE_SOURCE_LENGTH = 100_000;

const FORBIDDEN_HTML_PATTERN =
  /<\s*\/?\s*(script|style|iframe|object|embed|link|meta|base|form|svg|math)\b/i;
const FORBIDDEN_EVENT_HANDLER_PATTERN = /[\s"'/]on[a-z]+\s*=/i;
const FORBIDDEN_URL_PATTERN = /javascript\s*:|data\s*:\s*text\/html/i;
const FORBIDDEN_CSS_PATTERN =
  /@import|url\s*\(|expression\s*\(|<\s*\/?\s*(style|script)|\{\{/i;

/**
 * Templates are authored by workspace users and rendered into standalone HTML.
 * Only static markup, inline attributes, and plain CSS are allowed. Returns a
 * list of human-readable problems (empty when the template is safe).
 */
export function findForbiddenTemplateContent(
  htmlSource: string,
  cssSource: string,
): string[] {
  const problems: string[] = [];
  if (htmlSource.length > MAX_TEMPLATE_SOURCE_LENGTH) {
    problems.push("HTML source is too long");
  }
  if (cssSource.length > MAX_TEMPLATE_SOURCE_LENGTH) {
    problems.push("CSS source is too long");
  }
  if (FORBIDDEN_HTML_PATTERN.test(htmlSource)) {
    problems.push(
      "HTML cannot contain script, style, iframe, object, embed, link, meta, base, form, svg, or math tags (put styles in the CSS field)",
    );
  }
  if (FORBIDDEN_EVENT_HANDLER_PATTERN.test(htmlSource)) {
    problems.push("HTML cannot contain inline event handler attributes");
  }
  if (FORBIDDEN_URL_PATTERN.test(htmlSource)) {
    problems.push("HTML cannot contain javascript: or data:text/html URLs");
  }
  if (FORBIDDEN_CSS_PATTERN.test(cssSource)) {
    problems.push(
      "CSS cannot contain @import, url(), expression(), style or script tags, or placeholders",
    );
  }
  return problems;
}

export function renderDocumentTemplate(
  htmlBody: string,
  variables: TemplateVariableMap,
  css = "",
): string {
  const forbidden = findForbiddenTemplateContent(htmlBody, css);
  if (forbidden.length > 0) {
    throw new Error(forbidden.join("; "));
  }
  validateTemplateVariables(htmlBody, variables);

  const renderedBody = htmlBody.replace(
    /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g,
    (_match, key: string) => escapeHtml(readPath(variables, key)),
  );

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<style>${css}</style>
</head>
<body>${renderedBody}</body>
</html>`;
}

export interface InvoiceRenderContext {
  deal: {
    id: string;
    name: string;
    brandPrice?: number;
    creatorPayout?: number;
    agencyMargin?: number;
    invoiceNumber?: string;
    invoiceDueDate?: string;
    paymentTerms?: string;
  };
  campaign?: {
    title?: string;
    currencyCode?: string;
  } | null;
  brand?: {
    name?: string;
    contactName?: string;
    contactEmail?: string;
  } | null;
  creator?: {
    displayName?: string;
    legalName?: string;
  } | null;
  fallbackCurrency?: string;
}

export interface ContractRenderContext {
  contract: {
    title: string;
    version?: string;
    signerName?: string;
    signerEmail?: string;
    signerType?: "creator" | "brand";
  };
  deal?: {
    name?: string;
    brandPrice?: number;
    creatorPayout?: number;
    agencyMargin?: number;
    paymentTerms?: string;
    deliverablesSummary?: string;
    usageRights?: string;
    exclusivity?: string;
    revisionPolicy?: string;
  } | null;
  campaign?: {
    title?: string;
    currencyCode?: string;
  } | null;
  brand?: {
    name?: string;
    contactName?: string;
  } | null;
  creator?: {
    displayName?: string;
    legalName?: string;
  } | null;
  fallbackCurrency?: string;
}

export function buildInvoiceVariables(
  context: InvoiceRenderContext,
): TemplateVariableMap {
  const currency =
    context.campaign?.currencyCode ?? context.fallbackCurrency ?? "EUR";
  const invoiceNumber =
    context.deal.invoiceNumber?.trim() ||
    `INV-${context.deal.id.slice(-8).toUpperCase()}`;

  return {
    today: new Date().toISOString().slice(0, 10),
    invoiceNumber,
    currency,
    deal: {
      name: context.deal.name,
      invoiceDueDate: context.deal.invoiceDueDate ?? "",
      paymentTerms: context.deal.paymentTerms ?? "",
    },
    campaign: {
      title: context.campaign?.title ?? "",
    },
    brand: {
      name: context.brand?.name ?? "",
      contactName: context.brand?.contactName ?? "",
      contactEmail: context.brand?.contactEmail ?? "",
    },
    creator: {
      displayName: context.creator?.displayName ?? "",
      legalName:
        context.creator?.legalName ?? context.creator?.displayName ?? "",
    },
    totals: {
      brandPrice: formatCurrencyAmount(context.deal.brandPrice, currency),
      creatorPayout: formatCurrencyAmount(context.deal.creatorPayout, currency),
      agencyMargin: formatCurrencyAmount(context.deal.agencyMargin, currency),
    },
  };
}

export function buildContractVariables(
  context: ContractRenderContext,
): TemplateVariableMap {
  const currency =
    context.campaign?.currencyCode ?? context.fallbackCurrency ?? "EUR";

  return {
    today: new Date().toISOString().slice(0, 10),
    currency,
    contract: {
      title: context.contract.title,
      version: context.contract.version ?? "1.0",
      signerName: context.contract.signerName ?? "",
      signerEmail: context.contract.signerEmail ?? "",
    },
    deal: {
      name: context.deal?.name ?? "",
      paymentTerms: context.deal?.paymentTerms ?? "",
    },
    campaign: {
      title: context.campaign?.title ?? "",
    },
    brand: {
      name: context.brand?.name ?? "",
      contactName: context.brand?.contactName ?? "",
    },
    creator: {
      displayName: context.creator?.displayName ?? "",
      legalName:
        context.creator?.legalName ?? context.creator?.displayName ?? "",
    },
    totals: {
      brandPrice: formatCurrencyAmount(context.deal?.brandPrice, currency),
      creatorPayout: formatCurrencyAmount(context.deal?.creatorPayout, currency),
      agencyMargin: formatCurrencyAmount(context.deal?.agencyMargin, currency),
    },
    text: {
      deliverables: context.deal?.deliverablesSummary ?? "",
      usageRights: context.deal?.usageRights ?? "",
      exclusivity: context.deal?.exclusivity ?? "",
      revisionPolicy: context.deal?.revisionPolicy ?? "",
    },
  };
}

export function renderInvoiceHtml(
  context: InvoiceRenderContext,
  template?: DocumentTemplateSource | null,
): string {
  const active = template?.htmlSource.trim()
    ? template
    : DEFAULT_INVOICE_TEMPLATE;
  return renderDocumentTemplate(
    active.htmlSource,
    buildInvoiceVariables(context),
    active.cssSource,
  );
}

export function renderContractHtml(
  context: ContractRenderContext,
  template?: DocumentTemplateSource | null,
): string {
  const active = template?.htmlSource.trim()
    ? template
    : getDefaultContractTemplate(context.contract.signerType);
  return renderDocumentTemplate(
    active.htmlSource,
    buildContractVariables(context),
    active.cssSource,
  );
}

export const SAMPLE_INVOICE_CONTEXT: InvoiceRenderContext = {
  deal: {
    id: "sample-deal-01",
    name: "Autumn Launch Reel Package",
    brandPrice: 6500,
    creatorPayout: 4200,
    agencyMargin: 2300,
    invoiceNumber: "INV-2026-001",
    invoiceDueDate: "2027-01-15",
    paymentTerms: "Net 30",
  },
  campaign: {
    title: "Autumn Product Launch",
    currencyCode: "EUR",
  },
  brand: {
    name: "Example Skincare Co.",
    contactName: "Partnerships Team",
    contactEmail: "partnerships@example.com",
  },
  creator: {
    displayName: "Sample Creator",
    legalName: "Sample Creator Studio LLC",
  },
};

export const SAMPLE_CONTRACT_CONTEXT: ContractRenderContext = {
  contract: {
    title: "Creator Campaign Agreement",
    version: "1.0",
    signerName: "Sample Creator",
    signerEmail: "creator@example.com",
  },
  deal: {
    name: "Autumn Launch Reel Package",
    brandPrice: 6500,
    creatorPayout: 4200,
    agencyMargin: 2300,
    paymentTerms: "Net 30 after deliverable approval",
    deliverablesSummary: "1x Instagram Reel (60s) and 3x Story frames with link sticker.",
    usageRights: "90 days paid social whitelisting across EU/UK.",
    exclusivity: "30 days category exclusivity in skincare.",
    revisionPolicy: "Up to 2 rounds of creative revisions included.",
  },
  campaign: {
    title: "Autumn Product Launch",
    currencyCode: "EUR",
  },
  brand: {
    name: "Example Skincare Co.",
    contactName: "Partnerships Team",
  },
  creator: {
    displayName: "Sample Creator",
    legalName: "Sample Creator Studio LLC",
  },
};
