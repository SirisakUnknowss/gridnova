import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it, vi } from 'vitest';

// Exercise the actual view callbacks without booting the PWA in Node.
function scope(
  file: string,
  from: string,
  until: string,
  context: Record<string, unknown>,
  result: string,
) {
  const source = readFileSync(file, 'utf8');
  const start = source.indexOf(from);
  const end = source.indexOf(until, start);
  if (start < 0 || end < 0) throw Error(from);
  const js = ts.transpile(source.slice(start, end), { target: ts.ScriptTarget.ES2022 });
  return Function(...Object.keys(context), js + '\nreturn ' + result)(...Object.values(context));
}

it('Daily transfers payment into the save and resume', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  for (const signature of ['playDaily()', 'playDailyResume(saved:']) {
    const body = main.split('async function ' + signature)[1].split('\n}')[0];
    expect(body).toContain('heartConsumed:');
    expect(body).toContain('dailyWin(');
  }
});

it.each([
  ['practice', true, false, false],
  ['daily', false, false, false],
  ['practice', false, true, false],
  ['practice', false, false, true],
] as const)('hint purchase mode=%s TA=%s book=%s', (mode, TA, BOOK, paid) => {
  const hintBtn = { disabled: false };
  const update = scope(
    'src/ui/views/game.ts',
    'function updateHintButton()',
    'function useHint()',
    {
      mode,
      TA,
      BOOK,
      hintsLeft: 0,
      paidHintsUsed: 0,
      hintBtn,
      hintCountEl: {},
      PAID_HINT_COSTS: [50],
      useStore: { getState: () => ({ coins: 500 }) },
      ic: { coin: () => '' },
    },
    'updateHintButton',
  );
  update();
  expect(hintBtn.disabled).toBe(!paid);
});
import { TIME_ATTACK_TIERS } from '../../src/engine/scoring';
import { solve } from '../../src/engine/solver';
import { isComplete } from '../../src/engine/validator';
import { chargeRun, settleRun, retryHearts, type HeartRun } from '../../src/lib/run-hearts';
import { readGuestHearts, consumeGuestHeart } from '../../src/lib/hearts';
import { supabase } from '../../src/lib/supabase';

vi.mock('../../src/lib/supabase', () => ({ supabase: { rpc: vi.fn() } }));

function storage() {
  const data = Object.create(null);
  Object.defineProperties(data, {
    getItem: { value: (k: string) => data[k] ?? null },
    setItem: {
      value: (k: string, v: string) => {
        data[k] = v;
      },
    },
    removeItem: {
      value: (k: string) => {
        delete data[k];
      },
    },
  });
  vi.stubGlobal('localStorage', data);
}

const ticket = {
  ticket_id: 'xyz',
  tier: 'rush',
  difficulty: 'medium',
  seconds: 300,
  issued_at: new Date().toISOString(),
  puzzle: '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
};

function attack(fetchTicket: () => Promise<typeof ticket>, consumed = true) {
  const charge = vi.fn();
  const settle = vi.fn(async () => {});
  const score = vi.fn();
  const mount = vi.fn((_root: unknown, props: Record<string, () => void>) => props);
  const start = scope(
    'src/main.ts',
    'let startingAttack',
    'function showBook()',
    {
      gateHeart: async (_mode: string, _retry: unknown, prepare: () => Promise<HeartRun>) => {
        charge(await prepare());
        return { allowed: true, consumed };
      },
      showLoadingOverlay: () => () => {},
      toast: vi.fn(),
      window: globalThis,
      api: { startTimeAttack: fetchTicket },
      heartOwner: () => 'member',
      TIME_ATTACK_TIERS,
      stringToBoard: (s: string) => s.match(/.{9}/g)?.map((row) => Array.from(row, Number)),
      solve,
      isComplete,
      clearView: vi.fn(),
      mountGameView: mount,
      root: {},
      currentUnmount: null,
      finishStart: vi.fn(),
      settleRun: settle,
      refreshHearts: vi.fn(),
      showTimeAttack: vi.fn(),
      handleTimeAttackWin: score,
    },
    'playTimeAttack',
  );
  return { start, charge, settle, mount, score };
}

it('failed ticket never charges', async () => {
  const run = attack(async () => {
    throw Error('offline');
  });
  await run.start('rush');
  expect(run.charge).not.toHaveBeenCalled();
});

it.each(['broken', '1'.repeat(80) + '0', ticket.puzzle.replace('530', '531')])(
  'bad puzzle %s',
  async (puzzle) => {
    const run = attack(async () => ({ ...ticket, puzzle }));
    await run.start('rush');
    expect(run.charge).not.toHaveBeenCalled();
    expect(run.mount).not.toHaveBeenCalled();
  },
);

it('timeout releases lock and ignores late ticket', async () => {
  vi.useFakeTimers();
  try {
    let release!: (t: typeof ticket) => void;
    const run = attack(
      vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              release = resolve;
            }),
        )
        .mockResolvedValue(ticket),
    );
    const pending = run.start('rush');
    await vi.advanceTimersByTimeAsync(16000);
    await pending;
    release(ticket);
    await run.start('rush');
    expect(run.charge).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

it.each([true, false])('duplicate start, win and score, consumed=%s', async (consumed) => {
  const run = attack(async () => ticket, consumed);
  await Promise.all([run.start('rush'), run.start('rush')]);
  expect(run.charge).toHaveBeenCalledTimes(1);
  const props = run.mount.mock.calls[0][1];
  props.onWin();
  props.onWin();
  expect(run.score).toHaveBeenCalledTimes(1);
  expect(run.settle).toHaveBeenCalledTimes(Number(consumed));
});

it('loss and quit spend the start, restart requests a new ticket', async () => {
  let id = 0;
  const run = attack(async () => ({ ...ticket, ticket_id: String(++id) }));
  await run.start('rush');
  run.mount.mock.calls[0][1].onLose();
  await run.start('rush');
  run.mount.mock.calls[1][1].onExit();
  expect(run.charge).toHaveBeenCalledTimes(2);
  expect(run.settle).not.toHaveBeenCalled();
  expect(run.score).not.toHaveBeenCalled();
});

it('guest refund survives serialized resume, replay and new debit', async () => {
  storage();
  const run: HeartRun = { owner: null, mode: 'daily', id: 'guest-1' };
  expect((await chargeRun(run)).hearts).toBe(4);
  await settleRun(JSON.parse(JSON.stringify(run)), 'win');
  expect(readGuestHearts().hearts).toBe(5);
  consumeGuestHeart();
  await settleRun(run, 'win');
  expect(readGuestHearts().hearts).toBe(4);
});

it('member ambiguous debit queues cancellation until reconnect', async () => {
  storage();
  const actions: string[] = [];
  let offline = true;
  vi.mocked(supabase.rpc).mockImplementation((_, args) => {
    actions.push(String(args?.p_action));
    return {
      abortSignal: async () => (offline ? { error: true } : { data: { ok: true } }),
    } as unknown as ReturnType<typeof supabase.rpc>;
  });
  await expect(chargeRun({ id: 'abc', owner: 'user', mode: 'time-attack' })).rejects.toThrow();
  offline = false;
  await retryHearts('user');
  await retryHearts('user');
  expect(actions).toEqual(['start', 'cancel', 'cancel']);
});

it('fourth keyboard hint cannot open popup or spend coins', () => {
  const querySelector = vi.fn();
  const spendCoins = vi.fn();
  const applyHint = vi.fn();
  const hint = scope(
    'src/ui/views/game.ts',
    'function useHint()',
    'function boardIsFull()',
    {
      mode: 'practice',
      TA: true,
      BOOK: false,
      gameWon: false,
      hintsLeft: 3,
      paidHintsUsed: 0,
      root: { querySelector },
      api: { spendCoins },
      applyHint,
      updateHintButton: vi.fn(),
    },
    'useHint',
  );
  for (let i = 0; i < 5; i++) hint();
  expect(applyHint).toHaveBeenCalledTimes(3);
  expect(querySelector).not.toHaveBeenCalled();
  expect(spendCoins).not.toHaveBeenCalled();
});

it.each([true, false, undefined])('Daily restore and duplicate win, debit=%s', async (consumed) => {
  const handleWin = vi.fn();
  const settle = vi.fn(async () => {});
  const mount = vi.fn((_root: unknown, props: { onWin: () => void }) => props);
  const resume = scope(
    'src/main.ts',
    'function dailyWin(',
    'function playPracticeResume(',
    {
      loadDailyPuzzle: async () => ({}),
      clearView: vi.fn(),
      root: {},
      mountGameView: mount,
      heartOwner: () => 'member',
      todayUtc: () => '2026-12-13',
      ACCOUNTS_ENABLED: true,
      settleRun: settle,
      refreshHearts: vi.fn(),
      handleWin,
      currentUnmount: null,
      showDailyDetail: vi.fn(),
    },
    'playDailyResume',
  );
  const receipt =
    consumed === undefined ? undefined : { id: 'abc', owner: 'member', mode: 'daily' };
  await resume(
    JSON.parse(
      JSON.stringify({ date: '2026-12-13', heart_consumed: consumed, heart_run: receipt }),
    ),
  );
  const props = mount.mock.calls[0][1];
  props.onWin();
  props.onWin();
  expect(handleWin).toHaveBeenCalledTimes(1);
  expect(settle).toHaveBeenCalledTimes(consumed === false ? 0 : 1);
  if (consumed) expect(settle).toHaveBeenCalledWith(receipt, 'win');
  if (consumed === undefined)
    expect(settle).toHaveBeenCalledWith(expect.objectContaining({ owner: 'member' }), 'legacy');
});

it('failed game mount cancels exactly once', async () => {
  const run = attack(async () => ticket);
  run.mount.mockImplementationOnce(() => {
    throw Error('mount failed');
  });
  await run.start('rush');
  expect(run.settle).toHaveBeenCalledTimes(1);
  expect(run.settle).toHaveBeenCalledWith(
    expect.objectContaining({ id: ticket.ticket_id }),
    'cancel',
  );
});
