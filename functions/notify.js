export async function onRequestPost({ request, env }) {
  const o = await request.json();

  // had panjang supaya tak kena spam
  const name = String(o.name || "").slice(0, 60);
  const phone = String(o.phone || "").slice(0, 20);
  const items = String(o.items || "").slice(0, 500);
  const total = String(o.total || "").slice(0, 10);

  const id = "ORD" + Date.now().toString().slice(-6);

  const text =
    `🛒 Order ${id}\n` +
    `Nama: ${name}\n` +
    `Phone: ${phone}\n` +
    `Item: ${items}\n` +
    `Jumlah: RM${total}\n\n` +
    `⏳ Tunggu bayaran`;

  await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: env.CHAT_ID, text }),
  });

  return Response.json({ id });
}
