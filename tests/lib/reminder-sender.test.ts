import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowedPushEndpoint, encode64, vapidAuthorization, vapidJwk } from '../../supabase/functions/_shared/web-push';
import { reminderMessage } from '../../supabase/functions/_shared/reminder-message';
import { STREAK_MILESTONE_COINS } from '../../src/lib/streak';
function handler(project = 'https://ovonfkjwhckjgqozcsso.supabase.co', tokens: object[] = []) {
  let callback: (req: Request) => Promise<Response> = async () => new Response('Not loaded');
  const rpc = vi.fn(async (name: string) => ({ error: null, data: name === 'production_automation_config' ? { scheduler_token: 'test-secret' } : name === 'staging_automation_config' ? { scheduler_token: 'test-secret', vapid_public: 'public', vapid_private: {} } : name === 'claim_daily_reminders' ? tokens : null }));
  const source = readFileSync('supabase/functions/send-push-reminders/index.ts','utf8').replace(/^import .*;\r?\n/gm,'');
  const code = ts.transpileModule(source, {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
  new Function('Deno','createClient','allowedPushEndpoint','encryptPush','vapidAuthorization','vapidJwk','reminderMessage',code)(
    {env:{get:(key:string)=>key==='SUPABASE_URL'?project:'service'},serve:(fn:typeof callback)=>{callback=fn;}},
    ()=>({rpc}),allowedPushEndpoint,async()=>new Uint8Array([1,2,3]),async()=>'vapid test',()=>({}),reminderMessage
  );
  return {callback,rpc};
}
afterEach(()=>{vi.unstubAllGlobals();});
describe('reminder sender',()=>{
  it('refuses other projects and unauthorized requests',async()=>{
    expect((await handler('https://other.supabase.co').callback(new Request('https://test',{method:'POST'}))).status).toBe(403);
    const {callback,rpc}=handler();
    expect((await callback(new Request('https://test',{method:'POST'}))).status).toBe(401);
    expect(rpc).not.toHaveBeenCalledWith('claim_daily_reminders');
  });
  it('reports no sends when the eligibility RPC returns no subscribers',async()=>{
    const {callback}=handler();
    expect(await (await callback(new Request('https://test',{method:'POST',headers:{'x-gridnova-scheduler':'test-secret'}}))).json()).toEqual({sent:0,failed:0,total:0});
  });
  it('sends encrypted binary, forbids redirects and records service acceptance',async()=>{
    const fetchMock=vi.fn(async()=>new Response(null,{status:201}));vi.stubGlobal('fetch',fetchMock);
    const {callback,rpc}=handler(undefined,[{id:'qa',token:'https://fcm.googleapis.com/test',p256dh:'key',auth:'auth',reminder_date:'2026-10-15'}]);
    expect(await (await callback(new Request('https://test',{method:'POST',headers:{'x-gridnova-scheduler':'test-secret'}}))).json()).toEqual({sent:1,failed:0,total:1});
    expect(fetchMock).toHaveBeenCalledWith('https://fcm.googleapis.com/test',expect.objectContaining({redirect:'error',body:expect.any(Uint8Array),headers:expect.objectContaining({'Content-Encoding':'aes128gcm'})}));
    expect(rpc).toHaveBeenCalledWith('finish_daily_reminder',{p_token_id:'qa',p_date:'2026-10-15',p_status:201});
  });
  it('runs on production with the production credential',async()=>{
    const {callback,rpc}=handler('https://sqjllqilozhxbzvfjhra.supabase.co');
    expect((await callback(new Request('https://test',{method:'POST',headers:{'x-gridnova-scheduler':'test-secret'}}))).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('production_automation_config');
  });
});
describe('reminder message',()=>{
  it('names a streak only when there is one to lose',()=>{
    expect(reminderMessage(0).title).not.toMatch(/streak/);
    expect(reminderMessage(4).title).toBe('Your 4-day streak ends today');
  });
  it('promises exactly the milestone coins the game pays',()=>{
    for(const [days,coins] of Object.entries(STREAK_MILESTONE_COINS)) {
      expect(reminderMessage(Number(days)-1).body).toContain(`${coins.toLocaleString('en-US')} coins`);
    }
  });
});
describe('vapidJwk',()=>{
  it('signs with a key that matches the raw public key',async()=>{
    const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
    const pub=encode64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)));
    const {d}=await crypto.subtle.exportKey('jwk',pair.privateKey);
    const header=await vapidAuthorization('https://web.push.apple.com/x',pub,vapidJwk(pub,d!));
    const [h,p,s]=header.slice('vapid t='.length).split(',')[0].split('.');
    const sig=Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    expect(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pair.publicKey,sig,new TextEncoder().encode(`${h}.${p}`))).toBe(true);
  });
  it('rejects a malformed pair',()=>{ expect(()=>vapidJwk('abc','def')).toThrow(); });
});
