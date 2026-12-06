import { dispatchAuthenticatedSurvivalRpc } from '@/lib/anvil-live-sync';
import {
  isLegacyOrWalletUsername,
  sanitizePlayerUsername,
} from '@/lib/sync/player-username';

export async function renamePlayerAccountRpc(displayName: string): Promise<{
  readonly ok: boolean;
  readonly displayName?: string;
  readonly error?: string;
}> {
  if (isLegacyOrWalletUsername(displayName)) {
    return {
      ok: false,
      error: "Please choose a character name (not 'Founder' or a wallet address).",
    };
  }

  const clean = sanitizePlayerUsername(displayName);

  try {
    const env = await dispatchAuthenticatedSurvivalRpc((reqId) =>
      JSON.stringify({
        type: 'RENAME_PLAYER',
        reqId,
        displayName: clean,
      })
    );

    return {
      ok: env.ok === true,
      displayName: clean,
      error: env.error,
    };
  } catch {
    return {
      ok: false,
      error: 'Could not sync player name with server.',
    };
  }
}
