export interface Wallet {
  gold: number;
}

export function createWallet(): Wallet {
  return { gold: 0 };
}

/** Adds gold, ignoring invalid or negative values. */
export function addGold(wallet: Wallet, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  wallet.gold = Math.floor(wallet.gold + amount);
}

/** Spends gold if possible. Returns whether the transaction happened. */
export function spendGold(wallet: Wallet, amount: number): boolean {
  if (!Number.isFinite(amount) || amount < 0 || wallet.gold < amount) return false;
  wallet.gold -= amount;
  return true;
}
