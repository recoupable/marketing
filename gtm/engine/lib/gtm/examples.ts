import { offerCodes, offers, type Offer } from "./offers.ts";
const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll(">", "&gt;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");

export function exampleFile(code: Offer) {
  const sample = offers[code],
    number = String(offerCodes.indexOf(code) + 1).padStart(2, "0");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(sample.service)} · Recoup</title>
<style>
@page{size:letter;margin:0}*{box-sizing:border-box}body{background:#e9ebe7;margin:0;color:#143128;font:16px/1.38 -apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
main{max-width:8.5in;margin:18px auto;background:white;min-height:11in;padding:48px 56px;display:flex;flex-direction:column}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:10px}header{padding-bottom:20px;border-bottom:1px solid #cbd6d1}
strong{font-size:30px;letter-spacing:-.065em;font-weight:750;line-height:1}small,th,h2{font:600 11px/1.3 "SFMono-Regular",Consolas,monospace;letter-spacing:.07em;text-transform:uppercase}header small{padding:8px 12px;border-radius:4px;background:#ddfa98}
h1{font-size:42px;line-height:1.04;letter-spacing:-.048em;max-width:630px;margin:10px 0 14px;text-wrap:balance}
h2{margin:25px 0 7px;color:#356555}p{margin:0;max-width:97%;text-wrap:pretty}article>p:first-of-type{font-size:18px;line-height:1.37}
table{border-collapse:collapse;width:100%;text-align:left;margin:25px 0 24px;font-size:14px}
th,td{padding:12px;vertical-align:top}th{background:#12372d;color:white}td{border-bottom:1px solid #d9e1dd}td:nth-child(1){width:28%}td:nth-child(2){width:24%;font-weight:650;font-variant-numeric:tabular-nums}
section{background:#eff5ed;padding:17px 20px;border-left:4px solid #57814e}section h2{margin:0 0 6px}
aside{padding-bottom:28px}footer{margin-top:auto;border-top:1px solid #cbd6d1;padding-top:16px;font-size:13px;color:#3d5b52}
@media screen and (max-width:680px){main{padding:24px 18px;margin:0}h1{font-size:34px}th,td{padding:8px 4px;overflow-wrap:anywhere;font-size:12px}header small{font-size:10px}body{font-size:15px}}
@media print{main{margin:0;padding:42px 52px}body{background:white}}
</style></head>
<body><main><header><strong>recoup</strong><small>Worked example &nbsp; / &nbsp; ${number}</small></header>
<article><h2>${esc(sample.service)}</h2><h1>${esc(sample.title)}</h1><p>${esc(sample.decision)}</p>
<table><thead><tr><th>Source</th><th>Finding</th><th>Review note</th></tr></thead><tbody>
${sample.rows.map((row) => "<tr>" + row.map((s) => "<td>" + esc(s) + "</td>").join("") + "</tr>").join("")}
</tbody></table><section><h2>Decision</h2><p>${esc(sample.result)}</p></section>
<aside><h2>Who follows up</h2><p>${esc(sample.owner)}</p><h2>First project</h2><p>${esc(sample.pilot)}</p></aside></article>
<footer><span>Illustration using fictional data</span><span>Recoup &nbsp; / &nbsp; Music rights</span></footer></main></body></html>`;
}
