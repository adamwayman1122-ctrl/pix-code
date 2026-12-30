// Turns raw TikTok webcast messages into the small event objects the app uses.

const COMBO_TIMEOUT_MS = 15_000;

const httpsUrl = (list) => (list || []).find((u) => /^https:\/\//.test(u)) || '';

export function toUser(u) {
  return {
    id: u?.id && u.id !== '0' ? String(u.id) : u?.displayId || '',
    name: u?.nickname || u?.displayId || 'צופה',
    avatar: httpsUrl(u?.avatarThumb?.urlList),
  };
}

/**
 * While a viewer keeps tapping a combo gift, TikTok sends one message per tap with a
 * running total, then a last one with repeatEnd=1. Only the finished combo is reported,
 * so 50 roses are one alert and are counted once.
 */
export class GiftCombiner {
  constructor(onGift, timeoutMs = COMBO_TIMEOUT_MS) {
    this.onGift = onGift;
    this.timeoutMs = timeoutMs;
    this.combos = new Map();
  }

  push(msg) {
    const gift = {
      type: 'gift',
      user: toUser(msg.user),
      gift: msg.gift?.name || 'מתנה',
      image: httpsUrl(msg.gift?.image?.urlList),
      price: msg.gift?.diamondCount || 0,
    };
    const count = Math.max(1, msg.repeatCount || 1);
    if (msg.gift?.type !== 1) return this.emit(gift, count);

    const key = `${gift.user.id}:${msg.giftId}:${msg.groupId}`;
    const combo = this.combos.get(key) || { count: 0, reported: 0 };
    clearTimeout(combo.timer);
    combo.gift = gift;
    combo.count = Math.max(combo.count, count);
    this.combos.set(key, combo);
    if (msg.repeatEnd) {
      this.report(combo);
      this.combos.delete(key);
    } else {
      // The closing message can get lost. Keep the entry, so a late one adds only the difference.
      combo.timer = setTimeout(() => this.report(combo), this.timeoutMs);
    }
  }

  report(combo) {
    const extra = combo.count - combo.reported;
    combo.reported = combo.count;
    if (extra > 0) this.emit(combo.gift, extra);
  }

  emit(gift, count) {
    this.onGift({ ...gift, count, coins: gift.price * count });
  }

  flush() {
    for (const combo of this.combos.values()) {
      clearTimeout(combo.timer);
      this.report(combo);
    }
    this.combos.clear();
  }
}
