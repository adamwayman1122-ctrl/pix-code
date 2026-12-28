/** First local dev-server address printed in terminal output. */
export const findLocalUrl = (text: string): string | null => { const m = /https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d{2,5}[^\s"'\x1b]*/.exec(text.replace(/\x1b\[[0-9;]*m/g, '')); return m ? m[0].replace('0.0.0.0', 'localhost') : null }
