export function getStore(env:{DB?:D1Database}) { if(!env.DB) throw new Error('DATABASE_UNAVAILABLE'); return env.DB; }
