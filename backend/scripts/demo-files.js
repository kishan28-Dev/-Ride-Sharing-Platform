/**
 * DEMO ONLY: write sample files for a live presentation into backend/demo-files/
 *
 *   npm run demo:files -- "Arjun Mehta" MH12XY4321
 *
 * Creates (all clearly marked SAMPLE, dates relative to today):
 *   RC.pdf         registered 3 years ago                     -> passes the 15-year rule
 *   INSURANCE.pdf  1-year policy, started 2 months ago        -> valid today, period >= 1 year
 *   PUC.pdf        6-month certificate, started 1 month ago   -> valid today
 *   ID.png         a plain "ID card" image for the ID upload step
 * The name and vehicle number must match what you type in the app,
 * otherwise the AI name / number checks fail (which is also a good demo).
 */
const fs = require('fs');
const path = require('path');
const { makeDemoPdf, makeDemoPng } = require('./demoAssets');

const [name = 'Arjun Mehta', vehicleNumber = 'MH12XY4321'] = process.argv.slice(2);
const number = vehicleNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');

const today = new Date();
const shift = ({ years = 0, months = 0, days = 0 }) => new Date(today.getFullYear() + years, today.getMonth() + months, today.getDate() + days);
const fmt = (d) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;

const insuranceFrom = shift({ months: -2 });
const pucFrom = shift({ months: -1 });
const files = {
  'RC.pdf': makeDemoPdf('CERTIFICATE OF REGISTRATION', [`Registration No: ${number}`, `Owner Name: ${name}`, `Date of Registration: ${fmt(shift({ years: -3 }))}`]),
  'INSURANCE.pdf': makeDemoPdf('MOTOR INSURANCE CERTIFICATE', [
    `Registration No: ${number}`,
    `Insured Name: ${name}`,
    `Policy No: DEMO-POL-${number.slice(-4)}`,
    `Valid From: ${fmt(insuranceFrom)}`,
    `Valid Upto: ${fmt(new Date(insuranceFrom.getFullYear() + 1, insuranceFrom.getMonth(), insuranceFrom.getDate() - 1))}`,
  ]),
  'PUC.pdf': makeDemoPdf('POLLUTION UNDER CONTROL CERTIFICATE', [
    `Registration No: ${number}`,
    `Certificate No: DEMO-PUC-${number.slice(-4)}`,
    `Valid From: ${fmt(pucFrom)}`,
    `Valid Upto: ${fmt(new Date(pucFrom.getFullYear(), pucFrom.getMonth() + 6, pucFrom.getDate() - 1))}`,
  ]),
  'ID.png': makeDemoPng(),
};

const outDir = path.join(__dirname, '..', 'demo-files');
fs.mkdirSync(outDir, { recursive: true });
for (const [file, buffer] of Object.entries(files)) fs.writeFileSync(path.join(outDir, file), buffer);
console.log(`Sample files for "${name}" / ${number} written to ${outDir}:\n  ${Object.keys(files).join(', ')}`);
