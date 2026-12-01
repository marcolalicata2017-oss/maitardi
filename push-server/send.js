// SharpMeet push sender: legge iscrizioni e piani dal topic ntfy (segreto),
// manda le web push dovute e marca quelle gia' inviate. Non stampa mai
// endpoint, topic o contenuti privati: i log Actions sono pubblici.
const webpush = require('web-push');

const TOPIC = process.env.NTFY_TOPIC;
const VAPID_PUBLIC = process.env.VAPID_PUBLIC;
const VAPID_PRIVATE = process.env.VAPID_PRIVATE;
if (!TOPIC || !VAPID_PUBLIC || !VAPID_PRIVATE) {
  console.error('Config mancante (NTFY_TOPIC / VAPID_PUBLIC / VAPID_PRIVATE)');
  process.exit(1);
}
webpush.setVapidDetails('mailto:sharpmeet@users.noreply.github.com', VAPID_PUBLIC, VAPID_PRIVATE);
const BASE = 'https://ntfy.sh/' + TOPIC;

async function pubblica(msg) {
  await fetch(BASE, {method: 'POST', body: JSON.stringify(msg)});
}

(async () => {
  const res = await fetch(BASE + '/json?poll=1&since=24h');
  const text = await res.text();
  const subs = {}, plans = {}, plansTime = {};
  const sent = new Set();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { continue; }
    if (rec.event !== 'message') continue;
    let m;
    try { m = JSON.parse(rec.message); } catch { continue; }
    if (m.type === 'sub' && m.device) subs[m.device] = m.sub;
    if (m.type === 'plans' && m.device) { plans[m.device] = m.plans || []; plansTime[m.device] = rec.time; }
    if (m.type === 'sent' && m.id) sent.add(m.id + ':' + m.kind);
  }
  const now = Date.now();
  let inviate = 0, ripubblicati = 0;
  for (const [device, plist] of Object.entries(plans)) {
    if (plansTime[device] && plansTime[device] * 1000 < now - 6 * 3600 * 1000) {
      try { await pubblica({type: 'plans', device, plans: plist}); ripubblicati++; } catch (e) {}
    }
    const sub = subs[device];
    if (!sub) continue;
    for (const p of plist) {
      const passi = [
        ['sveglia', Date.parse(p.sveglia), 'Sveglia!', 'È ora di alzarti per ' + p.titolo + '. Niente snooze.'],
        ['uscita', Date.parse(p.uscita), 'ESCI ORA', 'Se esci adesso arrivi in orario a ' + p.titolo + '.'],
      ];
      for (const [kind, at, titolo, testo] of passi) {
        if (isNaN(at) || now < at || now >= at + 15 * 60000 || sent.has(p.id + ':' + kind)) continue;
        try {
          await webpush.sendNotification(sub, JSON.stringify({titolo, testo, tag: 'sharpmeet-' + kind}));
          await pubblica({type: 'sent', id: p.id, kind});
          inviate++;
        } catch (e) {}
      }
    }
  }
  console.log('Dispositivi:', Object.keys(plans).length, '| push inviate:', inviate, '| piani ripubblicati:', ripubblicati);
})().catch(e => { console.error('Run fallita'); process.exit(1); });
