import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../frontend/node_modules/playwright');

const OUT_PDF = path.resolve('frontend/public/E-Waste-Trace-Interactive-User-Guide.pdf');

async function imgDataUri(relPath) {
  const buf = await fs.readFile(path.resolve(relPath));
  return `data:image/png;base64,${buf.toString('base64')}`;
}

async function main() {
  const imgs = {
    hero: await imgDataUri('screenshots/phase3/landing-hero-1440.png'),
    consumer: await imgDataUri('screenshots/phase3/consumer-1440.png'),
    collector: await imgDataUri('screenshots/phase3/collector-1440.png'),
    transporter: await imgDataUri('screenshots/phase4/transporter-1440.png'),
    recycler: await imgDataUri('screenshots/phase4/recycler-1440.png'),
    authority: await imgDataUri('screenshots/phase4/authority-1440.png'),
    admin: await imgDataUri('screenshots/phase4/admin-1440.png'),
    passport: await imgDataUri('screenshots/phase2/public-passport-desktop.png'),
    cert: await imgDataUri('screenshots/phase2/certificate-desktop.png'),
  };

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>E-Waste Trace — Interactive User Guide</title>
<style>
  @page { size: A4 portrait; margin: 14mm 14mm 16mm 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #334155;
    font-size: 9.5pt;
    line-height: 1.48;
  }
  a { color: #087F8C; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .cover {
    background: #164E57;
    color: #F1F0EB;
    padding: 46mm 18mm 28mm 18mm;
    min-height: 264mm;
    page-break-after: always;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .eyebrow {
    font-family: Consolas, monospace;
    font-size: 8.5pt;
    letter-spacing: 0.16em;
    color: #89D0D7;
    text-transform: uppercase;
  }
  .cover h1 {
    font-size: 30pt;
    line-height: 1.08;
    margin: 10px 0 14px 0;
    color: #FFFFFF;
  }
  .cover p.lead { font-size: 12pt; color: #CDE2E5; max-width: 440px; margin: 0; }
  .cover-img {
    margin-top: 22px;
    border: 1px solid rgba(137,208,215,0.35);
    border-radius: 4px;
    overflow: hidden;
  }
  .cover-img img { display: block; width: 100%; height: auto; }
  .cover-footer {
    border-top: 1px solid rgba(255,255,255,0.2);
    padding-top: 12px;
    display: flex;
    justify-content: space-between;
    font-size: 8.5pt;
    color: #B8D7DB;
    font-family: Consolas, monospace;
  }
  .page-break { page-break-before: always; }
  h2 {
    font-size: 15.5pt;
    color: #164E57;
    border-bottom: 2px solid #087F8C;
    padding-bottom: 4px;
    margin: 18px 0 10px 0;
  }
  h3 { font-size: 11.5pt; color: #164E57; margin: 14px 0 6px 0; }
  p { margin: 5px 0 8px 0; }
  ul, ol { margin: 4px 0 10px 18px; padding: 0; }
  li { margin-bottom: 3px; }
  .toc a {
    display: flex;
    justify-content: space-between;
    padding: 5px 8px;
    border-bottom: 1px solid #E2E8F0;
    font-weight: 600;
    color: #164E57;
    font-size: 9.5pt;
  }
  .toc a span.num { font-family: Consolas, monospace; color: #087F8C; margin-right: 8px; }
  .panel {
    border-left: 4px solid #087F8C;
    background: #E4F1F2;
    padding: 8px 12px;
    margin: 9px 0;
    border-radius: 2px;
    font-size: 8.8pt;
    page-break-inside: avoid;
  }
  .panel strong { color: #164E57; }
  .panel-green { border-left-color: #15803D; background: #F0FDF4; }
  .panel-green strong { color: #166534; }
  .panel-amber { border-left-color: #D99A25; background: #FEF9EC; }
  .panel-amber strong { color: #8F6412; }
  .panel-red { border-left-color: #B94C45; background: #FBECEB; }
  .panel-red strong { color: #991B1B; }
  .panel-slate { border-left-color: #475569; background: #F1F5F9; }
  .panel-slate strong { color: #1E293B; }
  .shot {
    width: 100%;
    height: auto;
    border: 1px solid #CBD5E1;
    border-radius: 3px;
    margin: 6px 0 10px 0;
    display: block;
    page-break-inside: avoid;
  }
  .caption {
    font-size: 7.8pt;
    color: #64748B;
    font-family: Consolas, monospace;
    margin: -6px 0 10px 0;
  }
  table { width: 100%; border-collapse: collapse; margin: 8px 0 12px 0; font-size: 8.4pt; page-break-inside: avoid; }
  th { background: #164E57; color: #F1F0EB; text-align: left; padding: 6px 8px; font-size: 7.8pt; text-transform: uppercase; letter-spacing: 0.04em; }
  td { border: 1px solid #CBD5E1; padding: 5px 8px; vertical-align: top; }
  tr:nth-child(even) td { background: #F8FAFC; }
  code { font-family: Consolas, monospace; font-size: 8.2pt; background: #F1F5F9; padding: 1px 4px; border-radius: 2px; color: #164E57; }
  .stage-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0; }
  .stage-box { border: 1px solid #CBD5E1; background: #F8FAFC; padding: 7px 8px; border-radius: 3px; }
  .stage-box .n { font-family: Consolas, monospace; font-size: 7.5pt; color: #087F8C; font-weight: 700; }
  .stage-box .t { font-weight: 700; color: #164E57; font-size: 9pt; }
  .stage-box .a { font-size: 7.8pt; color: #64748B; }
  .placeholder-box {
    border: 1.5px dashed #D99A25;
    background: #FEF9EC;
    padding: 10px 12px;
    font-size: 8.5pt;
    color: #78540D;
    margin: 10px 0;
  }
  .back-toc { font-size: 7.5pt; font-family: Consolas, monospace; float: right; margin-top: 6px; }
</style>
</head>
<body>

<!-- COVER PAGE -->
<div class="cover">
  <div>
    <div class="eyebrow">Operational Handbook &bull; v1.0</div>
    <h1>E-Waste Trace<br/>Interactive User Guide</h1>
    <p class="lead">
      End-to-end guide to tracking retired electronic devices across six role workspaces, nine operational lifecycle stages, SHA-256 off-chain evidence, live blockchain receipt verification, and zero-PII public QR passports.
    </p>
    <div class="cover-img">
      <img src="${imgs.hero}" alt="E-Waste Trace landing hero" />
    </div>
  </div>
  <div class="cover-footer">
    <span>Local Verification Release &bull; 2026-12-31</span>
    <span>No Credentials Included</span>
  </div>
</div>

<!-- TABLE OF CONTENTS -->
<h2 id="toc">Table of Contents</h2>
<div class="toc">
  <a href="#sec-overview"><span><span class="num">01</span>Overview &amp; Staging Notice</span><span>Jump &rarr;</span></a>
  <a href="#sec-lifecycle"><span><span class="num">02</span>The Nine-Stage Custody Lifecycle</span><span>Jump &rarr;</span></a>
  <a href="#sec-consumer"><span><span class="num">03</span>Tutorial: Consumer Workspace</span><span>Jump &rarr;</span></a>
  <a href="#sec-collector"><span><span class="num">04</span>Tutorial: Collector Hub</span><span>Jump &rarr;</span></a>
  <a href="#sec-transporter"><span><span class="num">05</span>Tutorial: Transporter Fleet</span><span>Jump &rarr;</span></a>
  <a href="#sec-recycler"><span><span class="num">06</span>Tutorial: Recycler Processing Plant</span><span>Jump &rarr;</span></a>
  <a href="#sec-authority"><span><span class="num">07</span>Tutorial: Independent Oversight Desk</span><span>Jump &rarr;</span></a>
  <a href="#sec-admin"><span><span class="num">08</span>Tutorial: Administrator Console</span><span>Jump &rarr;</span></a>
  <a href="#sec-passport"><span><span class="num">09</span>Public Zero-PII Device Passport</span><span>Jump &rarr;</span></a>
  <a href="#sec-blockchain"><span><span class="num">10</span>Blockchain Proof Status Legend</span><span>Jump &rarr;</span></a>
  <a href="#sec-evidence"><span><span class="num">11</span>Evidence Upload &amp; Tamper Detection</span><span>Jump &rarr;</span></a>
  <a href="#sec-certificate"><span><span class="num">12</span>Recycling Certificates &amp; PDF Printing</span><span>Jump &rarr;</span></a>
  <a href="#sec-troubleshooting"><span><span class="num">13</span>Troubleshooting, Security &amp; Demo Limitations</span><span>Jump &rarr;</span></a>
</div>

<div class="placeholder-box">
  <strong>Staging URL Placeholder (No QR Generated Yet):</strong> Public staging deployment has not yet been authorized or provisioned. Once a verified staging URL exists, replace this placeholder with the live link and generate a matching QR code. Local development runs at <code>http://127.0.0.1:5188</code>.
</div>

<div class="panel panel-amber">
  <strong>Important Disclaimer:</strong> E-Waste Trace is a software platform for recording operational custody events. Platform records and certificates are <strong>not</strong> government, CPCB, or regulatory certifications. No demo passwords, private keys, or secrets appear anywhere in this handbook.
</div>

<h2 id="sec-overview">01. Overview &amp; Quick Start <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<p>E-Waste Trace connects six distinct stakeholder roles around a single authoritative PostgreSQL operational record, paired with SHA-256 off-chain evidence storage and asynchronous blockchain event-digest anchoring through a durable outbox worker.</p>
<div class="panel">
  <strong>Normal Action — Entering Demo Mode:</strong> When a server runs with <code>ENABLE_DEMO_MODE=true</code>, visit <code>/demo</code> and pick any of the six roles. Short-lived 30-minute sessions require no password and display a persistent amber <strong>DEMO MODE</strong> banner with a role switcher.
</div>
<div class="panel panel-red">
  <strong>Restriction:</strong> Normal public self-registration (<code>/register</code>) creates <strong>Consumer</strong> accounts only. Attempting to supply an elevated role returns <code>HTTP 403 Forbidden</code>.
</div>

<h2 id="sec-lifecycle">02. The Nine-Stage Custody Lifecycle <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<p>All views — Landing Page, Public Passport, Authenticated Device Passport, and backend state machine — share the exact same nine stages:</p>
<div class="stage-grid">
  <div class="stage-box"><div class="n">STAGE 01</div><div class="t">Registration</div><div class="a">Consumer logs specs &amp; condition</div></div>
  <div class="stage-box"><div class="n">STAGE 02</div><div class="t">Pickup Request</div><div class="a">Consumer schedules doorstep slot</div></div>
  <div class="stage-box"><div class="n">STAGE 03</div><div class="t">Collection</div><div class="a">Collector confirms handover &amp; hub</div></div>
  <div class="stage-box"><div class="n">STAGE 04</div><div class="t">Transportation</div><div class="a">Transporter dispatches &amp; delivers</div></div>
  <div class="stage-box"><div class="n">STAGE 05</div><div class="t">Intake</div><div class="a">Recycler confirms gate arrival</div></div>
  <div class="stage-box"><div class="n">STAGE 06</div><div class="t">Inspect</div><div class="a">QA verifies category &amp; weight</div></div>
  <div class="stage-box"><div class="n">STAGE 07</div><div class="t">Dismantle</div><div class="a">Separates parts &amp; isolates hazards</div></div>
  <div class="stage-box"><div class="n">STAGE 08</div><div class="t">Recover</div><div class="a">Mass-balanced fraction weights</div></div>
  <div class="stage-box"><div class="n">STAGE 09</div><div class="t">Complete</div><div class="a">Issues platform cert &amp; QR proof</div></div>
</div>
<div class="panel panel-slate">
  <strong>Technical Note:</strong> Exception paths (cancellation, failed collection, rejected delivery, disputes) are supported in <code>backend/src/domain/lifecycle.js</code> and row-level locking (<code>FOR UPDATE</code>) blocks duplicate concurrent transitions.
</div>

<div class="page-break"></div>

<h2 id="sec-consumer">03. Tutorial: Consumer Workspace <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.consumer}" alt="Consumer Workspace" />
<p class="caption">Figure 1: Consumer Workspace (1440px) — compact metrics strip, registered devices above the fold, and custody activity rail.</p>
<ol>
  <li>Click <strong>Register Device</strong> to submit category (laptop/mobile phone), brand, model, condition, and approximate weight.</li>
  <li>From <strong>My Registered Devices</strong>, click <strong>Passport &rarr;</strong> to open the 9-stage timeline, QR code, and <code>EvidencePanel</code>.</li>
  <li>Click <strong>Request Pickup</strong> on any device in <code>registered</code> status to schedule doorstep collection.</li>
  <li>Once recycling completes, open the certificate banner to print or save a vector PDF.</li>
</ol>
<div class="panel panel-green">
  <strong>Success Outcome:</strong> Each device receives a collision-resistant code (<code>EW-YYYY-LAP-XXXX</code>) and an unguessable 128-bit public token (<code>trk_...</code>).
</div>

<h2 id="sec-collector">04. Tutorial: Collector Hub <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.collector}" alt="Collector Hub" />
<p class="caption">Figure 2: Collection &amp; Logistics Hub — 6-column dispatch table and operational strip.</p>
<ol>
  <li>Filter jobs using status tabs (<code>All Jobs</code>, <code>Requested</code>, <code>Assigned</code>, <code>Scheduled</code>, <code>Collected</code>, <code>At Hub</code>) or the search bar.</li>
  <li>Click <strong>Schedule</strong> to confirm a window, then <strong>Confirm</strong> after verifying physical device handover.</li>
  <li>Click <strong>Hub Intake</strong> once the device arrives at the collection center.</li>
</ol>
<div class="panel panel-red">
  <strong>Restriction:</strong> Duplicate collection confirmations are rejected with <code>HTTP 409 Conflict</code>.
</div>

<div class="page-break"></div>

<h2 id="sec-transporter">05. Tutorial: Transporter Fleet <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.transporter}" alt="Transporter Fleet" />
<p class="caption">Figure 3: Transportation &amp; Transit Fleet — origin hub, destination plant, vehicle reference, and status.</p>
<ol>
  <li>Review prepared manifests showing cargo device, origin hub, destination facility, and vehicle number.</li>
  <li>Click <strong>Dispatch</strong> when departing the origin hub.</li>
  <li>Click <strong>Mark Delivered</strong> upon arrival at the receiving facility gate.</li>
</ol>

<h2 id="sec-recycler">06. Tutorial: Recycler Processing Plant <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.recycler}" alt="Recycler Processing Plant" />
<p class="caption">Figure 4: Recycler Processing Plant — 8-column queue strip and inline mass-balanced yields.</p>
<ol>
  <li>Confirm <strong>Gate Intake</strong> on delivered shipments before processing.</li>
  <li>Record <strong>Inspection</strong> (condition, category, measured weight) followed by <strong>Dismantle</strong> with mandatory hazardous-materials isolation confirmation.</li>
  <li>Log <strong>Material Recovery</strong> fractions (aluminum, copper, plastics, etc.). Total weight cannot exceed input weight.</li>
  <li>Complete recycling to generate a platform certificate reference (<code>CERT-YYYY-REC-XXXXX</code>).</li>
</ol>
<div class="panel panel-amber">
  <strong>Caution:</strong> Out-of-order steps (e.g., dismantling before inspection) or recovered weights exceeding measured input weight return <code>HTTP 400 Bad Request</code>.
</div>

<div class="page-break"></div>

<h2 id="sec-authority">07. Tutorial: Independent Oversight Desk <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.authority}" alt="Authority Desk" />
<p class="caption">Figure 5: Independent Platform Dispute &amp; Integrity Review desk.</p>
<ol>
  <li>Review docketed consumer complaints in the prominent investigation table.</li>
  <li>Click <strong>Inspect Dossier</strong> to review statement, request facility evidence, and document findings.</li>
  <li>Transition complaints cleanly through investigation to <strong>RESOLVED</strong> so consumers can see the outcome.</li>
</ol>

<h2 id="sec-admin">08. Tutorial: Administrator Console <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.admin}" alt="Admin Console" />
<p class="caption">Figure 6: Admin Governance — live receipt verification, Users &amp; Access, and Organizations tabs.</p>
<ul>
  <li><strong>Blockchain Proofs:</strong> Compares stored hashes directly against live active-chain receipts.</li>
  <li><strong>Users &amp; Access:</strong> Search, filter, provision accounts, and toggle active status. Never displays password hashes.</li>
  <li><strong>Organizations:</strong> List and onboard collection centers and recycling facilities.</li>
</ul>
<div class="panel panel-red">
  <strong>Protection:</strong> Deactivating the last active administrator returns <code>HTTP 409 Conflict</code>. In <strong>DEMO MODE</strong>, all admin mutations return <code>HTTP 403</code> to protect shared demo data.
</div>

<div class="page-break"></div>

<h2 id="sec-passport">09. Public Zero-PII Device Passport <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.passport}" alt="Public Zero-PII Device Passport" style="max-height:155mm; width:auto; margin:6px auto 10px auto;" />
<p class="caption">Figure 7: Public passport at <code>/track/:publicToken</code> — zero personal data, redacted doorstep address, 9-stage rail, live proof badges.</p>
<p>Anyone with a valid QR code or tracking token can inspect device category, brand, model, approximate weight, 9-stage progress, recorded custody events, material recovery fractions, and certificate details. Owner emails, phone numbers, residential pickup addresses, hardware serial numbers, and private evidence files are <strong>excluded server-side</strong>.</p>

<h2 id="sec-blockchain">10. Blockchain Proof Status Legend <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<table>
  <thead><tr><th>Badge / Status</th><th>Meaning</th></tr></thead>
  <tbody>
    <tr><td><strong>VERIFIED ON-CHAIN</strong></td><td>Live transaction receipt (<code>status = 1</code>) confirmed directly on the currently active RPC chain.</td></tr>
    <tr><td><strong>HISTORICAL (MISSING ON CHAIN)</strong></td><td>Database holds a prior hash, but no receipt exists on the active chain (e.g., after local Hardhat restart).</td></tr>
    <tr><td><strong>FAILED ON-CHAIN</strong></td><td>Transaction reverted on-chain (<code>status = 0</code>); requires operator review.</td></tr>
    <tr><td><strong>PENDING ANCHOR</strong></td><td>Event queued in PostgreSQL <code>blockchain_outbox</code> awaiting confirmation.</td></tr>
    <tr><td><strong>RPC UNAVAILABLE</strong></td><td>Blockchain node could not be reached during verification; temporary state, not data corruption.</td></tr>
    <tr><td><strong>DATABASE RECORD ONLY</strong></td><td>Persisted operational event without an anchored on-chain transaction.</td></tr>
  </tbody>
</table>
<div class="panel panel-slate">
  <strong>Trust Boundary:</strong> A confirmed receipt verifies that a SHA-256 digest of recorded event data existed on-chain at anchoring time. It <strong>cannot</strong> independently prove that a physical pickup, transport, or recycling action occurred.
</div>

<div class="page-break"></div>

<h2 id="sec-evidence">11. Evidence Upload &amp; Tamper Detection <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<p>Authorized users attach supporting evidence inside <code>EvidencePanel</code> on any Device Passport:</p>
<ul>
  <li><strong>Allowed formats:</strong> JPEG, PNG, WebP, and PDF (validated by real magic bytes, not file extension alone).</li>
  <li><strong>Size limit:</strong> 10 MB per file.</li>
  <li><strong>Integrity:</strong> SHA-256 digest computed on upload and re-verified on every authorized download. Modified files return <code>HTTP 409 Conflict</code> with an explicit tamper warning.</li>
</ul>

<h2 id="sec-certificate">12. Recycling Certificates &amp; PDF Printing <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<img class="shot" src="${imgs.cert}" alt="Recycling Completion Certificate" style="max-height:110mm; width:auto; margin:6px auto 10px auto;" />
<p class="caption">Figure 8: Print-to-PDF certificate modal featuring real embedded QR code, SHA-256 digest, and honest CO&#8322; notice.</p>
<p>Clicking <strong>Print / Save as PDF</strong> triggers semantic <code>@media print</code> CSS so browsers generate a clean vector A4 PDF containing only the certificate sheet — never a renamed HTML file.</p>
<div class="panel panel-slate">
  <strong>CO&#8322; Estimate Note:</strong> Displays <em>&ldquo;Not currently calculated&rdquo;</em> because no unverified emission factor is applied.
</div>

<h2 id="sec-troubleshooting">13. Troubleshooting, Security &amp; Demo Limitations <a class="back-toc" href="#toc">&uarr; TOC</a></h2>
<table>
  <thead><tr><th>Symptom</th><th>Cause &amp; Resolution</th></tr></thead>
  <tbody>
    <tr><td><code>HTTP 503 PostgreSQL unavailable</code></td><td>On Windows/WSL, run <code>START-BLOCKCHAIN-CP.bat</code> so the WSL keepalive and port <code>5432</code> stay running.</td></tr>
    <tr><td>Historical Missing on Chain badges</td><td>Expected after restarting ephemeral local Hardhat. New devices created in the active session verify live.</td></tr>
    <tr><td>Demo button disabled on <code>/demo</code></td><td>Backend defaults <code>ENABLE_DEMO_MODE</code> off. Set <code>ENABLE_DEMO_MODE=true</code> only on isolated synthetic demo environments.</td></tr>
    <tr><td><code>HTTP 429 Too Many Requests</code></td><td>Express rate limiter protecting login/demo/public endpoints; wait up to 15 minutes before retrying.</td></tr>
    <tr><td><code>HTTP 403</code> in Demo Admin</td><td>Intentional guardrail blocking user/organization mutations in shared demo sessions.</td></tr>
  </tbody>
</table>
<div class="panel panel-amber">
  <strong>Pre-Cloud Limitations:</strong> Evidence storage currently uses local disk (planned Cloudflare R2 adapter), PostgreSQL RLS bypasses table owner (planned least-privilege runtime role), and Ethereum Sepolia testnet deployment is not yet configured.
</div>
</body>
</html>`;

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({
    path: OUT_PDF,
    format: 'A4',
    printBackground: true,
    tagged: true,
    outline: true,
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate: '<div style="font-size:7pt;color:#64748B;width:100%;padding:0 14mm;display:flex;justify-content:space-between;font-family:Consolas,monospace;"><span>E-Waste Trace &mdash; Interactive User Guide</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>',
  });
  await browser.close();

  const stat = await fs.stat(OUT_PDF);
  const header = (await fs.readFile(OUT_PDF)).subarray(0, 5).toString('utf8');
  console.log(`PDF_SAVED: ${OUT_PDF} (header=${header}, bytes=${stat.size})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
