// Where the Bidzy server lives. Set VITE_API_URL in client/.env.local (dev) or in Vercel's settings (deploy):
//   VITE_API_URL=https://bidzy-api.onrender.com
// Nothing set -> the local dev server.
export const API_URL=(import.meta.env.VITE_API_URL||'http://localhost:5050').replace(/\/$/,'')
