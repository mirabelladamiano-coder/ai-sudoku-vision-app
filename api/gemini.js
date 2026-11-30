// api/gemini.js (lato server - la chiave resta privata)
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY non configurata sul server' });
  }

  try {
    const { model, prompt, imageBase64, mimeType = 'image/jpeg' } = req.body || {};
    const allowedModels = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
    const targetModel = allowedModels.includes(model) ? model : 'gemini-3.5-flash-lite';

    const parts = [];
    if (prompt) parts.push({ text: prompt });
    if (imageBase64) {
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: imageBase64,
        },
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts }],
        }),
      }
    );
    clearTimeout(timer);

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || `Errore Gemini (${response.status})`,
      });
    }

    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '';
const responseBody = { text, modelUsed: targetModel };
    console.log('RISPOSTA_SERVER_GEMINI:', JSON.stringify(responseBody));
    return res.status(200).json(responseBody);
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return res.status(isTimeout ? 504 : 500).json({
      error: isTimeout ? 'Timeout richiesta verso Gemini' : err?.message || 'Errore server',
    });
  }
}