import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { allowedPushEndpoint, encryptPush, vapidAuthorization, vapidJwk } from '../_shared/web-push.ts';
import { reminderMessage } from '../_shared/reminder-message.ts';

// Staging keeps its VAPID pair in Vault; production has always kept it in
// function secrets, and existing subscriptions are tied to that key.
const CONFIG_RPC: Record<string, string> = {
  'https://ovonfkjwhckjgqozcsso.supabase.co': 'staging_automation_config',
  'https://sqjllqilozhxbzvfjhra.supabase.co': 'production_automation_config',
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const projectUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const configRpc = CONFIG_RPC[projectUrl];
  if (!configRpc) return new Response('Unknown project', { status: 403 });

  const supabase = createClient(projectUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: config, error: configError } = await supabase.rpc(configRpc);
  if (configError || !config?.scheduler_token || req.headers.get('x-gridnova-scheduler') !== config.scheduler_token) {
    return new Response('Unauthorized', { status: 401 });
  }

  const vapidPublic: string = config.vapid_public ?? Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  let vapidPrivate: JsonWebKey;
  try {
    vapidPrivate = config.vapid_private ?? vapidJwk(vapidPublic, Deno.env.get('VAPID_PRIVATE_KEY') ?? '');
  } catch { return Response.json({ error: 'VAPID keys are not usable' }, { status: 500 }); }

  const { data: tokens, error } = await supabase.rpc('claim_daily_reminders');
  if (error) return Response.json({ error: 'Could not select reminders' }, { status: 500 });

  let sent = 0, failed = 0;
  try {
    await Promise.all((tokens ?? []).map(async (token: { id: string; token: string; p256dh: string; auth: string; reminder_date: string; streak: number }) => {
      let status = 0;
      try {
        if (!allowedPushEndpoint(token.token)) throw new Error('Unsupported push endpoint');
        const body = await encryptPush(token.p256dh, token.auth, JSON.stringify(reminderMessage(token.streak)));
        const response = await fetch(token.token, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
          headers: { Authorization: await vapidAuthorization(token.token, vapidPublic, vapidPrivate), 'Content-Type': 'application/octet-stream', 'Content-Encoding': 'aes128gcm', TTL: '7200', Urgency: 'normal' },
          body,
        });
        status = response.status;
        if (response.ok) sent++; else failed++;
        if (status === 404 || status === 410) await supabase.from('push_tokens').delete().eq('id', token.id).eq('token', token.token);
      } catch { failed++; }
      const { error: finishError } = await supabase.rpc('finish_daily_reminder', { p_token_id: token.id, p_date: token.reminder_date, p_status: status });
      if (finishError) throw new Error('Could not record delivery');
    }));
  } catch { return Response.json({ sent, failed, error: 'Could not record delivery' }, { status: 500 }); }
  return Response.json({ sent, failed, total: tokens?.length ?? 0 });
});
