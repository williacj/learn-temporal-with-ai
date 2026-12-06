// Writes a made-up document manifest of about <KB> kilobytes to standard output (lesson 2.3):
//   node scripts/make-manifest.mjs 20 > manifest.txt
// Real manifests repeat a lot (the same sender, document types, and wording), and so does this one.
const kb = Number(process.argv[2] ?? 20);
if (!Number.isFinite(kb) || kb <= 0) {
  console.error('Usage: node scripts/make-manifest.mjs <size in KB>');
  process.exit(1);
}

const TYPES = ['Signed lease agreement', 'Notarized affidavit', 'Court filing (copy)', 'Deed of transfer', 'Client letter'];
const HANDLING = ['sealed envelope', 'sealed envelope, signature required', 'tamper-evident pouch'];
const lines = [];
let size = 0;
for (let n = 1; size < kb * 1024; n += 1) {
  const line =
    `${String(n).padStart(5, '0')} | Lantern & Vale | ${TYPES[n % TYPES.length]} | ` +
    `${1 + (n % 12)} pages | ${HANDLING[n % HANDLING.length]} | file LV-2026-${String(4000 + (n % 300)).padStart(5, '0')}`;
  lines.push(line);
  size += line.length + 1;
}
process.stdout.write(lines.join('\n') + '\n');
