// Every external fact the site relies on, one record each.
// state: 'stated' | 'absent' | 'unconfirmed'. Only 'stated' records become live controls.
//
// To wire the contract address:  ca:     { state: 'stated', value: '<mint address>' }
// To wire a social link:         x:      { state: 'stated', url: 'https://x.com/<handle>' }
//                                github: { state: 'stated', url: 'https://github.com/<owner>/<repo>' }
// Then run: npm run build
export const register = {
  ca: { state: 'absent', value: '' },
  x: { state: 'absent', url: '' },
  github: { state: 'absent', url: '' },
  site: { state: 'stated', url: 'https://neurapedia.social/' },
  chain: { state: 'stated', value: 'Solana mainnet' },
  rpc: { state: 'stated', url: 'https://solana-rpc.publicnode.com' },
  market: { state: 'stated', url: 'https://api.dexscreener.com' },
  pump: { state: 'stated', url: 'https://frontend-api.pump.fun' },
};
