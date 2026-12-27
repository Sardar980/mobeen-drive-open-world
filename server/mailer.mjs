/**
 * Real Email Provider Integration (Resend HTTPS API).
 * Requires RESEND_API_KEY and EMAIL_FROM environment variables in production.
 * Never fabricates delivery when credentials are absent.
 */
export async function sendTransactionalEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'Mobeen Drive <noreply@mobeendrive.com>';

  if (!apiKey) {
    return {
      delivered: false,
      provider: 'unconfigured',
      reason: 'RESEND_API_KEY not configured (EXTERNAL SETUP REQUIRED for real email delivery).',
    };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to, subject, html, text }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { delivered: false, provider: 'resend', reason: data.message || `HTTP ${res.status}` };
    }
    return { delivered: true, provider: 'resend', messageId: data.id };
  } catch (err) {
    return { delivered: false, provider: 'resend', reason: err instanceof Error ? err.message : String(err) };
  }
}
